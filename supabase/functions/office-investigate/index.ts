// Staff only (The Office → CRM profile → Investigation toolkit): a deep check of a client's website.
// Goes further than the free public AI Check, which looks at the homepage only. Results are saved to
// ag_crm_investigations (staff-only RLS) and are never shown on the public report or to clients.
// Only public pages are fetched, the same way a browser or search engine would, plus Google's official
// PageSpeed Insights API. No third-party SEO tool is scraped.
import { createClient } from 'npm:@supabase/supabase-js@2.80.0'

const url = Deno.env.get('SUPABASE_URL') || '', anon = Deno.env.get('SUPABASE_ANON_KEY') || '', service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const PSI_KEY = Deno.env.get('PAGESPEED_API_KEY') || ''
const UA = 'Mozilla/5.0 (compatible; AIGentsCheck/1.0; +https://aigents.help/ai-check)'
const allowedOrigin = (o: string) => /^https:\/\/(www\.)?aigents\.help$/.test(o) || /^https:\/\/ai-gents-website[a-z0-9-]*-aigentsprojects\.vercel\.app$/.test(o)
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'Googlebot']
type Obj = Record<string, unknown>

function result(code: number, value: object, origin: string) {
  return new Response(JSON.stringify(value), { status: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization,apikey,content-type,x-client-info', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Vary': 'Origin' } })
}

// Public web addresses only: no IP literals, localhost or internal names (no reaching private networks).
function safeUrl(raw: string): URL | null {
  let s = String(raw || '').trim()
  if (!s) return null
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s
  try {
    const u = new URL(s)
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))) return null
    const host = u.hostname.toLowerCase()
    if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[') || /(^|\.)(localhost|local|internal|lan|home|corp|intranet|supabase\.co|supabase\.in)$/.test(host)) return null
    return u
  } catch { return null }
}

async function get(target: string, { ms = 12000, method = 'GET', max = 1_500_000 } = {}) {
  const hops: { url: string; status: number }[] = []
  let current = target
  const started = Date.now()
  for (let i = 0; i < 6; i++) {
    const u = safeUrl(current)
    if (!u) return { ok: false, status: 0, url: current, hops, error: 'Address not allowed', headers: new Headers(), text: '', ms: Date.now() - started }
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), ms)
    try {
      const res = await fetch(u.href, { method, redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,text/plain,application/xml,*/*' } })
      hops.push({ url: u.href, status: res.status })
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { current = new URL(res.headers.get('location')!, u.href).href; await res.body?.cancel(); continue }
      let text = ''
      if (method === 'GET' && res.body) {
        const reader = res.body.getReader(); const chunks: Uint8Array[] = []; let size = 0
        while (true) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); size += value.length; if (size > max) { await reader.cancel(); break } }
        const all = new Uint8Array(size > max ? max : size); let off = 0
        for (const c of chunks) { const part = c.subarray(0, Math.max(0, Math.min(c.length, all.length - off))); all.set(part, off); off += part.length; if (off >= all.length) break }
        text = new TextDecoder().decode(all)
      }
      return { ok: res.ok, status: res.status, url: u.href, hops, headers: res.headers, text, bytes: text.length, ms: Date.now() - started, type: res.headers.get('content-type') || '' }
    } catch (e) {
      return { ok: false, status: 0, url: u.href, hops, error: (e as Error).name === 'AbortError' ? 'Timed out' : 'Could not connect', headers: new Headers(), text: '', ms: Date.now() - started }
    } finally { clearTimeout(t) }
  }
  return { ok: false, status: 0, url: current, hops, error: 'Too many redirects', headers: new Headers(), text: '', ms: Date.now() - started }
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
const attr = (tag: string, name: string) => decode(tag.match(new RegExp('\\b' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'))?.slice(2).find((x) => x !== undefined) ?? '')
const metaTags = (html: string) => [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0])
const meta = (tags: string[], key: string) => { const t = tags.find((x) => attr(x, 'name').toLowerCase() === key || attr(x, 'property').toLowerCase() === key); return t ? attr(t, 'content') : '' }

function robotsRules(txt: string) {
  // Which listed crawlers may not fetch "/" (Disallow: / in their group, or in * when they have no group).
  const groups: { agents: string[]; dis: string[]; allow: string[] }[] = []
  let cur: { agents: string[]; dis: string[]; allow: string[] } | null = null, lastWasAgent = false
  const sitemaps: string[] = []
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim(); if (!line) continue
    const [k, ...rest] = line.split(':'); const v = rest.join(':').trim(); const key = k.trim().toLowerCase()
    if (key === 'user-agent') { if (!cur || !lastWasAgent) { cur = { agents: [], dis: [], allow: [] }; groups.push(cur) } cur.agents.push(v.toLowerCase()); lastWasAgent = true; continue }
    lastWasAgent = false
    if (key === 'sitemap') sitemaps.push(v)
    if (!cur) continue
    if (key === 'disallow') cur.dis.push(v)
    if (key === 'allow') cur.allow.push(v)
  }
  const blockedFor = (bot: string) => {
    const g = groups.find((x) => x.agents.includes(bot.toLowerCase())) ?? groups.find((x) => x.agents.includes('*'))
    return Boolean(g && g.dis.includes('/') && !g.allow.includes('/'))
  }
  return { blocked: AI_BOTS.filter(blockedFor), sitemaps }
}

function platform(html: string, headers: Headers) {
  const h = html.slice(0, 400000), gen = (h.match(/<meta[^>]+name=["']generator["'][^>]*content=["']([^"']+)/i)?.[1] || '')
  if (/wp-content|wp-includes/i.test(h) || /wordpress/i.test(gen)) return 'WordPress'
  if (/static\.wixstatic|wix\.com/i.test(h) || /wix/i.test(gen)) return 'Wix'
  if (/squarespace/i.test(h)) return 'Squarespace'
  if (/cdn\.shopify|shopify/i.test(h)) return 'Shopify'
  if (/godaddy|websites\.godaddy|img1\.wsimg/i.test(h)) return 'GoDaddy Website Builder'
  if (/weebly/i.test(h)) return 'Weebly'
  if (/webflow/i.test(h)) return 'Webflow'
  if (/duda|dudaone|multiscreensite/i.test(h)) return 'Duda'
  if (/__next|_next\/static/i.test(h)) return 'Next.js'
  if (headers.get('x-vercel-id')) return 'Custom (Vercel)'
  return gen || 'Unknown'
}

function analyze(html: string, pageUrl: string, headers: Headers, opts: { city: string; phone: string; name: string }) {
  const tags = metaTags(html)
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')
  const description = meta(tags, 'description')
  const robotsMeta = [meta(tags, 'robots'), meta(tags, 'googlebot')].filter(Boolean).join(', ').toLowerCase()
  const xRobots = (headers.get('x-robots-tag') || '').toLowerCase()
  const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).find((t) => attr(t, 'rel').toLowerCase().split(/\s+/).includes('canonical'))
  const canonical = canonicalTag ? attr(canonicalTag, 'href') : ''
  const lang = attr(html.match(/<html\b[^>]*>/i)?.[0] || '', 'lang')
  const favicon = [...html.matchAll(/<link\b[^>]*>/gi)].some((m) => /icon/i.test(attr(m[0], 'rel')))
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, ' '))).filter(Boolean)
  const h2 = (html.match(/<h2\b/gi) || []).length, h3 = (html.match(/<h3\b/gi) || []).length
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0])
  const noAlt = imgs.filter((t) => !/\balt\s*=/i.test(t)).length
  const emptyAlt = imgs.filter((t) => /\balt\s*=\s*(""|'')/i.test(t)).length
  const base = new URL(pageUrl)
  const hrefs = [...html.matchAll(/<a\b[^>]*href\s*=\s*("([^"]*)"|'([^']*)')/gi)].map((m) => decode(m[2] ?? m[3] ?? ''))
  const internal = new Set<string>(), external = new Set<string>()
  let tel = 0, mailto = 0
  for (const hrf of hrefs) {
    if (/^tel:/i.test(hrf)) { tel++; continue }
    if (/^mailto:/i.test(hrf)) { mailto++; continue }
    if (!hrf || hrf.startsWith('#') || /^javascript:/i.test(hrf)) continue
    try { const u = new URL(hrf, base); u.hash = ''; if (!/^https?:$/.test(u.protocol)) continue; (u.hostname.replace(/^www\./, '') === base.hostname.replace(/^www\./, '') ? internal : external).add(u.href) } catch { /* skip */ }
  }
  const social = [...external].filter((u) => /facebook\.com|instagram\.com|linkedin\.com|youtube\.com|tiktok\.com|x\.com|twitter\.com|yelp\.com|google\.com\/maps|g\.page|maps\.app\.goo\.gl|nextdoor\.com/i.test(u)).map((u) => new URL(u).hostname.replace(/^www\./, ''))
  // Structured data
  const ld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1])
  const types = new Set<string>(); let ldErrors = 0
  const business: Obj = {}
  const walk = (node: unknown) => {
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (!node || typeof node !== 'object') return
    const o = node as Obj
    const t = ([] as unknown[]).concat(o['@type'] ?? []).map(String)
    t.forEach((x) => types.add(x))
    if (t.some((x) => /LocalBusiness|Organization|Attorney|LegalService|Store|Restaurant|Service|Contractor|Plumber|Dentist|Physician|Gym|ExerciseGym|SportsActivityLocation|AutoRepair|HomeAndConstructionBusiness|ProfessionalService|MedicalBusiness|Electrician|RoofingContractor|HVACBusiness/i.test(x))) {
      for (const k of ['name', 'address', 'telephone', 'openingHours', 'openingHoursSpecification', 'geo', 'url', 'sameAs', 'aggregateRating', 'review', 'priceRange', 'areaServed', 'logo', 'image']) if (o[k] !== undefined && business[k] === undefined) business[k] = true
    }
    Object.values(o).forEach((v) => { if (v && typeof v === 'object') walk(v) })
  }
  for (const block of ld) { try { walk(JSON.parse(block.trim())) } catch { ldErrors++ } }
  const microdata = /itemtype=["']https?:\/\/schema\.org\//i.test(html)
  // Text
  const visible = decode(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/<[^>]+>/g, ' '))
  const words = visible ? visible.split(' ').length : 0
  const phones = [...new Set((visible.match(/\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g) || []).map((p) => p.replace(/\D/g, '')))].slice(0, 6)
  const wantPhone = opts.phone.replace(/\D/g, '').slice(-10)
  const mixed = base.protocol === 'https:' ? (html.match(/<(img|script|iframe|link|source|video|audio)\b[^>]*(src|href)\s*=\s*["']http:\/\//gi) || []).length : 0
  const trackers = [
    /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]+/.test(html) && 'Google Tag Manager',
    /gtag\(|google-analytics\.com|googletagmanager\.com\/gtag/.test(html) && 'Google Analytics',
    /connect\.facebook\.net|fbq\(/.test(html) && 'Meta Pixel',
    /clarity\.ms/.test(html) && 'Microsoft Clarity',
    /hotjar/.test(html) && 'Hotjar',
    /bat\.bing\.com/.test(html) && 'Microsoft Ads',
  ].filter(Boolean)
  const chat = [/tawk\.to/i.test(html) && 'Tawk.to', /intercom/i.test(html) && 'Intercom', /livechatinc|livechat/i.test(html) && 'LiveChat', /drift\.com/i.test(html) && 'Drift', /tidio/i.test(html) && 'Tidio', /hubspot/i.test(html) && 'HubSpot'].filter(Boolean)
  const booking = /calendly|acuityscheduling|squareup\.com\/appointments|booksy|vagaro|mindbody|setmore|schedulicity|housecallpro|jobber|servicetitan/i.test(html)
  const forms = (html.match(/<form\b/gi) || []).length
  return {
    title, title_length: title.length, description, description_length: description.length,
    noindex: /noindex/.test(robotsMeta) || /noindex/.test(xRobots), nofollow: /nofollow/.test(robotsMeta) || /nofollow/.test(xRobots), robots_meta: robotsMeta, x_robots_tag: xRobots,
    canonical, canonical_other: Boolean(canonical && (() => { try { const c = new URL(canonical, base); return c.hostname.replace(/^www\./, '') !== base.hostname.replace(/^www\./, '') } catch { return false } })()),
    lang, viewport: Boolean(meta(tags, 'viewport')), favicon,
    og: { title: Boolean(meta(tags, 'og:title')), description: Boolean(meta(tags, 'og:description')), image: Boolean(meta(tags, 'og:image')) }, twitter_card: Boolean(meta(tags, 'twitter:card')),
    h1: h1s.slice(0, 5), h1_count: h1s.length, h2_count: h2, h3_count: h3,
    images: imgs.length, images_no_alt: noAlt, images_empty_alt: emptyAlt,
    internal_links: internal.size, external_links: external.size, tel_links: tel, mailto_links: mailto, social: [...new Set(social)],
    schema_types: [...types].slice(0, 20), schema_blocks: ld.length, schema_errors: ldErrors, microdata, business_schema_fields: Object.keys(business),
    words, phones, phone_matches: wantPhone.length === 10 ? phones.some((p) => p.endsWith(wantPhone)) : null,
    city_on_page: opts.city ? visible.toLowerCase().includes(opts.city.toLowerCase()) : null,
    name_on_page: opts.name ? visible.toLowerCase().includes(opts.name.toLowerCase().split(/\s+/).slice(0, 2).join(' ')) : null,
    mixed_content: mixed, trackers, chat, booking, forms,
    _internal: [...internal],
  }
}

async function pageSpeed(target: string) {
  const out: Obj = {}
  for (const strategy of ['mobile', 'desktop']) {
    const q = new URLSearchParams({ url: target, strategy })
    for (const c of ['performance', 'accessibility', 'best-practices', 'seo']) q.append('category', c)
    if (PSI_KEY) q.set('key', PSI_KEY)
    try {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 55000)
      const res = await fetch('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?' + q, { signal: ctrl.signal })
      clearTimeout(t)
      if (!res.ok) { out[strategy] = { error: res.status === 429 ? 'Google limit reached (add a free PAGESPEED_API_KEY)' : 'Google returned ' + res.status }; continue }
      const j = await res.json(), lr = j.lighthouseResult || {}, a = lr.audits || {}, cats = lr.categories || {}
      const score = (k: string) => cats[k]?.score == null ? null : Math.round(cats[k].score * 100)
      const field = j.loadingExperience?.metrics || {}
      out[strategy] = {
        performance: score('performance'), accessibility: score('accessibility'), best_practices: score('best-practices'), seo: score('seo'),
        lcp: a['largest-contentful-paint']?.displayValue || null, cls: a['cumulative-layout-shift']?.displayValue || null, tbt: a['total-blocking-time']?.displayValue || null, fcp: a['first-contentful-paint']?.displayValue || null, speed_index: a['speed-index']?.displayValue || null,
        field: field.LARGEST_CONTENTFUL_PAINT_MS ? { lcp_ms: field.LARGEST_CONTENTFUL_PAINT_MS.percentile, inp_ms: field.INTERACTION_TO_NEXT_PAINT?.percentile ?? null, cls: field.CUMULATIVE_LAYOUT_SHIFT_SCORE ? field.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100 : null, overall: j.loadingExperience?.overall_category || null } : null,
        top_issues: Object.values(a as Record<string, Obj>).filter((x) => typeof x.score === 'number' && (x.score as number) < 0.5 && x.details && (x.details as Obj).type === 'opportunity').sort((x, y) => Number((y.details as Obj).overallSavingsMs || 0) - Number((x.details as Obj).overallSavingsMs || 0)).slice(0, 4).map((x) => x.title),
      }
    } catch { out[strategy] = { error: 'Google did not answer in time' } }
  }
  return out
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || ''
  if (!allowedOrigin(origin)) return new Response('Forbidden', { status: 403 })
  if (req.method === 'OPTIONS') return result(200, {}, origin)
  if (req.method !== 'POST') return result(405, { error: 'Method not allowed' }, origin)
  const bearer = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if (!bearer) return result(401, { error: 'Sign in required' }, origin)
  const { data: identity, error: authError } = await createClient(url, anon, { auth: { persistSession: false } }).auth.getUser(bearer)
  if (authError || !identity.user) return result(401, { error: 'Invalid session' }, origin)
  const admin = createClient(url, service, { auth: { persistSession: false } })
  const { data: staff } = await admin.from('ag_staff').select('role').eq('user_id', identity.user.id).maybeSingle()
  if (!staff) return result(403, { error: 'Staff only' }, origin)

  let body: Obj
  try { body = await req.json() } catch { return result(400, { error: 'Invalid request' }, origin) }
  const profileKey = String(body.profile_key || '').slice(0, 200)
  const start = safeUrl(String(body.url || ''))
  if (!start || profileKey.length < 3) return result(400, { error: 'Enter a public website address.' }, origin)
  const opts = { city: String(body.city || '').slice(0, 120), phone: String(body.phone || '').slice(0, 40), name: String(body.name || '').slice(0, 200) }

  // Last run for the same profile within 2 minutes: return it instead of hammering the site.
  const { data: recent } = await admin.from('ag_crm_investigations').select('*').eq('profile_key', profileKey).eq('url', start.href).gte('created_at', new Date(Date.now() - 120000).toISOString()).order('created_at', { ascending: false }).limit(1)
  if (recent?.length) return result(200, { investigation: recent[0], cached: true }, origin)

  const psiPromise = body.speed === false ? Promise.resolve(null) : pageSpeed(start.href)
  const home = await get(start.href, { ms: 15000 })
  const finalUrl = home.url
  const originUrl = new URL(finalUrl).origin
  const [robots, sitemap, llms, other] = await Promise.all([
    get(originUrl + '/robots.txt', { ms: 8000, max: 200000 }),
    get(originUrl + '/sitemap.xml', { ms: 8000, max: 1500000 }),
    get(originUrl + '/llms.txt', { ms: 8000, max: 100000 }),
    // The other host (www vs bare) should redirect to the same site.
    get(new URL(finalUrl).protocol + '//' + (new URL(finalUrl).hostname.startsWith('www.') ? new URL(finalUrl).hostname.slice(4) : 'www.' + new URL(finalUrl).hostname) + '/', { ms: 8000, max: 5000 }),
  ])
  const page = home.ok && /html/i.test(home.type || '') ? analyze(home.text, finalUrl, home.headers, opts) : null
  const robotsText = robots.ok && !/html/i.test(robots.type || '') ? robots.text : ''
  const rr = robotsRules(robotsText)
  let sitemapUrl = sitemap.ok && /<(urlset|sitemapindex)/i.test(sitemap.text) ? sitemap.url : ''
  let sitemapText = sitemapUrl ? sitemap.text : ''
  if (!sitemapUrl && rr.sitemaps[0] && safeUrl(rr.sitemaps[0])) { const s2 = await get(rr.sitemaps[0], { ms: 8000 }); if (s2.ok && /<(urlset|sitemapindex)/i.test(s2.text)) { sitemapUrl = s2.url; sitemapText = s2.text } }
  const sitemapCount = (sitemapText.match(/<loc>/gi) || []).length
  const sitemapIndex = /<sitemapindex/i.test(sitemapText)

  // Broken link sample: up to 25 internal links on the homepage.
  const links = (page?._internal || []).filter((u) => !/\.(jpg|jpeg|png|gif|webp|svg|pdf|zip|mp4|mp3)(\?|$)/i.test(u) && u !== finalUrl).slice(0, 25)
  const broken: { url: string; status: number | string }[] = []
  for (let i = 0; i < links.length; i += 5) {
    const batch = await Promise.all(links.slice(i, i + 5).map(async (l) => { let r = await get(l, { ms: 7000, method: 'HEAD' }); if (r.status === 405 || r.status === 403 || r.status === 0) r = await get(l, { ms: 8000, max: 2000 }); return { url: l, status: r.status || r.error || 'error' } }))
    for (const b of batch) if (typeof b.status !== 'number' || b.status >= 400) broken.push(b)
  }

  const otherHost = new URL(finalUrl).hostname.replace(/^www\./, '')
  const result_: Obj = {
    checked_at: new Date().toISOString(),
    input_url: start.href, final_url: finalUrl, status: home.status, error: home.error || null, response_ms: home.ms, bytes: home.bytes || 0,
    redirects: home.hops.slice(0, -1).map((h) => h.url + ' (' + h.status + ')'),
    https: finalUrl.startsWith('https://'), hsts: Boolean(home.headers.get('strict-transport-security')),
    server: home.headers.get('server') || '', platform: page ? platform(home.text, home.headers) : null,
    other_host_ok: Boolean(other.ok && new URL(other.url).hostname.replace(/^www\./, '') === otherHost), other_host_status: other.status || other.error,
    robots_found: Boolean(robotsText), blocked_bots: rr.blocked, robots_sitemaps: rr.sitemaps.slice(0, 5),
    sitemap_url: sitemapUrl, sitemap_urls: sitemapCount, sitemap_index: sitemapIndex,
    llms_txt: Boolean(llms.ok && !/html/i.test(llms.type || '') && llms.text.trim().length > 20),
    page: page ? { ...page, _internal: undefined } : null,
    links_checked: links.length, broken_links: broken.slice(0, 15),
  }
  result_.speed = await psiPromise

  const { data: saved, error } = await admin.from('ag_crm_investigations').insert({ profile_key: profileKey, url: start.href, kind: 'site_check', result: result_, created_by: identity.user.id }).select().single()
  if (error) { console.error('save failed', error.message); return result(200, { investigation: { profile_key: profileKey, url: start.href, result: result_, created_at: result_.checked_at }, saved: false }, origin) }
  return result(200, { investigation: saved, saved: true }, origin)
})
