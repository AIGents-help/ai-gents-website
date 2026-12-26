import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

// Student accounts for the free Online Business Mastery course (aigents.help/mastery).
//   { action: 'signup', email, password, first_name, ... } -> creates an UNCONFIRMED auth user marked
//       app_metadata.account_type = 'student', saves/updates the CRM subscriber and emails a confirm link
//       (Resend). If the email already has an account, it emails a sign-in reminder instead; the reply to
//       the browser is the same either way, so the form never reveals who has an account.
//   { action: 'reset', email }  -> emails a set-a-new-password link (same reply whether or not the account exists).
//   { action: 'link' } + Authorization: Bearer <user JWT> -> for a signed-in user with a CONFIRMED email,
//       links the subscriber record to the account and returns the private course progress token.
// Students get no Office access: they are never added to ag_staff, ag_team_members or ag_client_users,
// and an account is only linked to anything after its email is confirmed.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const KIT_API_KEY = Deno.env.get('KIT_API_KEY') ?? ''
const KIT_TAG_COURSE_SIGNUP = 27862806 // "AI Gents: Course signup"
const FROM_EMAIL = 'AI Gents <noreply@aigents.help>'
const REPLY_TO = 'contact@aigents.help'
const COURSE = 'Online Business Mastery'
const SITE = 'https://aigents.help'
const PREVIEW_RE = /^https:\/\/ai-gents-website-[a-z0-9-]+-aigentsprojects\.vercel\.app$/
// Reserved test domains (RFC 2606/6761): accounts can be made for tests, but no email is ever sent.
const RESERVED_RE = /@([a-z0-9-]+\.)*(example\.(com|net|org)|test|invalid|example|localhost)$/i

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const clip = (v: unknown, max: number) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// Per-instance guard against hammering the reset form.
const resetHits = new Map<string, number[]>()
const tooMany = (key: string, max: number, ms: number) => {
  const now = Date.now(), hits = (resetHits.get(key) ?? []).filter((t) => now - t < ms)
  hits.push(now); resetHits.set(key, hits)
  return hits.length > max
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const body = await req.json().catch(() => ({}))
    const action = String(body?.action ?? '')
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    const reqOrigin = req.headers.get('origin') ?? ''
    const origin = reqOrigin === SITE || reqOrigin === 'https://www.aigents.help' || PREVIEW_RE.test(reqOrigin) ? reqOrigin : SITE
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || null

    if (action === 'signup') return await signup(supabase, body, origin, ip, req)
    if (action === 'reset') {
      const email = clip(body.email, 200).toLowerCase()
      if (!EMAIL_RE.test(email)) return json({ error: 'Please enter a valid email address.' }, 400)
      if (!tooMany('ip:' + ip, 5, 3600_000) && !tooMany('em:' + email, 2, 600_000)) {
        const { data, error } = await supabase.auth.admin.generateLink({ type: 'recovery', email })
        if (!error && data?.properties?.hashed_token) {
          const link = `${origin}/mastery/account?token_hash=${data.properties.hashed_token}&type=recovery`
          await send(email, 'Set a new password for your AI Gents course account', resetEmail(link))
        }
      }
      return json({ success: true })
    }
    if (action === 'link') {
      const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
      const { data: u, error } = await supabase.auth.getUser(jwt)
      const user = u?.user
      if (error || !user) return json({ error: 'Please sign in again.' }, 401)
      if (!user.email_confirmed_at) return json({ error: 'Please confirm your email first. Check your inbox for the link.' }, 403)
      const email = String(user.email ?? '').toLowerCase()
      let { data: sub } = await supabase.from('subscribers').select('id, user_id, access_token, first_name').eq('user_id', user.id).maybeSingle()
      if (!sub) {
        const { data: byEmail } = await supabase.from('subscribers').select('id, user_id, access_token, first_name').eq('email', email).maybeSingle()
        if (byEmail && !byEmail.user_id) {
          const { data: upd } = await supabase.from('subscribers').update({ user_id: user.id, account_created_at: new Date().toISOString() })
            .eq('id', byEmail.id).is('user_id', null).select('id, user_id, access_token, first_name').single()
          sub = upd
        } else if (!byEmail) {
          const { data: ins } = await supabase.from('subscribers').insert({
            email, first_name: clip(user.user_metadata?.first_name, 80) || null, source: 'website', lead_magnet: COURSE, status: 'active',
            consent_marketing: false, tags: ['course:online-business-mastery', 'account'], user_id: user.id, account_created_at: new Date().toISOString(),
          }).select('id, user_id, access_token, first_name').single()
          sub = ins
        }
      }
      if (!sub?.access_token) return json({ error: 'We could not open your course record. Please email contact@aigents.help.' }, 500)
      return json({ success: true, token: sub.access_token, first_name: sub.first_name ?? null, email })
    }
    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    console.error('Unhandled error:', err)
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
})

// deno-lint-ignore no-explicit-any
async function signup(supabase: any, body: any, origin: string, ip: string | null, req: Request) {
  if (String(body?.website ?? '').trim() !== '') return json({ success: true }) // honeypot
  const email = clip(body.email, 200).toLowerCase()
  const password = String(body.password ?? '')
  const first_name = clip(body.first_name, 80) || null
  const company = clip(body.company, 160) || null
  const trade = clip(body.trade, 80) || null
  const consent = body.consent_marketing === true
  const consent_text = consent ? clip(body.consent_text, 300) : null
  if (!EMAIL_RE.test(email)) return json({ error: 'Please enter a valid email address.' }, 400)
  if (password.length < 10 || password.length > 72) return json({ error: 'Please choose a password of at least 10 characters.' }, 400)

  if (ip) {
    const since = new Date(Date.now() - 3600_000).toISOString()
    const { count } = await supabase.from('subscribers').select('id', { count: 'exact', head: true }).eq('ip_address', ip).gte('created_at', since)
    if ((count ?? 0) >= 8) return json({ error: 'Too many sign-ups from this connection. Please try again in an hour.' }, 429)
  }

  const now = new Date().toISOString()
  const attribution = {
    utm_source: clip(body.utm_source, 80) || null, utm_medium: clip(body.utm_medium, 80) || null,
    utm_campaign: clip(body.utm_campaign, 120) || null, referrer: clip(body.referrer, 300) || null,
  }
  const { data: existing } = await supabase.from('subscribers').select('id, status, signup_count, consent_marketing, access_token').eq('email', email).maybeSingle()
  let token: string | null = null
  if (existing) {
    const patch: Record<string, unknown> = {
      last_signup_at: now, signup_count: (existing.signup_count ?? 1) + 1,
      ...(first_name ? { first_name } : {}), ...(company ? { company } : {}), ...(trade ? { trade } : {}),
    }
    if (consent && !existing.consent_marketing) Object.assign(patch, { consent_marketing: true, consent_text, consented_at: now })
    if (consent && existing.status === 'unsubscribed') Object.assign(patch, { status: 'active', unsubscribed_at: null })
    const { error } = await supabase.from('subscribers').update(patch).eq('id', existing.id)
    if (error) { console.error('DB update error:', error); return json({ error: 'Could not save your sign-up. Please try again.' }, 500) }
  } else {
    const { data: inserted, error } = await supabase.from('subscribers').insert({
      email, first_name, company, trade, source: 'website', lead_magnet: COURSE, status: 'active',
      consent_marketing: consent, consent_text, consented_at: consent ? now : null, ...attribution,
      ip_address: ip, user_agent: clip(req.headers.get('user-agent'), 300) || null, tags: ['course:online-business-mastery', 'account'],
    }).select('access_token').single()
    if (error) { console.error('DB insert error:', error); return json({ error: 'Could not save your sign-up. Please try again.' }, 500) }
    token = inserted?.access_token ?? null // a brand-new sign-up may start on this device right away
  }

  const { data, error } = await supabase.auth.admin.generateLink({ type: 'signup', email, password, options: { data: { first_name } } })
  if (error) {
    const taken = /already|exists|registered/i.test(String(error.message)) || ['email_exists', 'user_already_exists'].includes(String((error as { code?: string }).code))
    if (!taken) { console.error('generateLink error:', error); return json({ error: 'Could not create your account. Please try again.' }, 500) }
    await send(email, `You already have an AI Gents course account`, existsEmail(first_name, `${origin}/mastery/account`))
  } else {
    const uid = data.user?.id
    if (uid) await supabase.auth.admin.updateUserById(uid, { app_metadata: { account_type: 'student', course: 'online-business-mastery' } })
    const link = `${origin}/mastery/account?token_hash=${data.properties.hashed_token}&type=signup`
    await send(email, `Confirm your email: ${COURSE}`, confirmEmail(first_name, link))
  }
  if (KIT_API_KEY && consent && !RESERVED_RE.test(email)) {
    const courseToken = token ?? existing?.access_token ?? null // goes only into that person's own emails
    await syncToKit({
      email, first_name,
      fields: { ...(trade ? { trade } : {}), ...(courseToken ? { course_link: `${SITE}/mastery/course?t=${courseToken}` } : {}) },
    }, [KIT_TAG_COURSE_SIGNUP])
  }
  return json({ success: true, ...(token ? { token } : {}) })
}

async function send(to: string, subject: string, html: string) {
  if (!RESEND_API_KEY || RESERVED_RE.test(to)) return
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM_EMAIL, to, reply_to: REPLY_TO, subject, html }),
    })
    if (!res.ok) console.error('Resend error:', res.status, await res.text())
  } catch (e) { console.error('Resend failed:', e) }
}

const P = 'font-size:17px;line-height:1.7;color:#1a1a1a;'
const shell = (inner: string) => `
<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#1a1a1a;">
  <div style="border-bottom:1px solid #e5e0d8;padding-bottom:20px;margin-bottom:28px;"><img src="https://aigents.help/images/logo-dark.png" alt="AI Gents" style="width:48px;height:48px;"></div>
  ${inner}
  <p style="${P}margin-top:36px;">&mdash; Tony &amp; Soni<br><span style="color:#888;font-size:14px;">AI Gents &nbsp;&bull;&nbsp; <a href="https://aigents.help" style="color:#C8A96E;">aigents.help</a></span></p>
  <div style="border-top:1px solid #e5e0d8;padding-top:18px;margin-top:36px;"><p style="font-size:12px;color:#999;line-height:1.6;">You're receiving this because this address was used for the ${COURSE} course at aigents.help. If that wasn't you, ignore this email and nothing happens. AI Gents LLC &bull; contact@aigents.help.</p></div>
</div>`
const btn = (href: string, label: string) =>
  `<p style="margin:30px 0;"><a href="${href}" style="background:#C8A96E;color:#0c0c0c;padding:14px 24px;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;font-size:15px;">${label}</a></p>`
const hello = (n: string | null) => `<p style="${P}">${n ? esc(n) + ',' : 'Hello,'}</p>`

function confirmEmail(first_name: string | null, link: string) {
  return shell(`${hello(first_name)}
  <p style="${P}">Welcome to <strong>${COURSE}</strong>, a free 30-day plan to get your business found, chosen and called. Confirm your email to finish creating your account:</p>
  ${btn(link, 'Confirm and open the course')}
  <p style="${P}">After that, sign in any time at <a href="https://aigents.help/mastery/account" style="color:#C8A96E;">aigents.help/mastery/account</a> with this email and the password you chose. Your ticks save to your account, so you can switch between phone and computer, and finishing all 7 modules earns you a certificate.</p>
  <p style="${P}">If you get stuck, just reply. A real person reads every message.</p>`)
}
function existsEmail(first_name: string | null, link: string) {
  return shell(`${hello(first_name)}
  <p style="${P}">Someone, probably you, just tried to create a ${COURSE} account with this email. You already have an account, so just sign in:</p>
  ${btn(link, 'Sign in to the course')}
  <p style="${P}">Forgot your password? Choose "Forgot password" on that page and we'll email you a link to set a new one.</p>`)
}
function resetEmail(link: string) {
  return shell(`${hello(null)}
  <p style="${P}">Use this link to set a new password for your ${COURSE} account. It works once and expires soon.</p>
  ${btn(link, 'Set a new password')}
  <p style="${P}">If you didn't ask for this, ignore this email. Your password stays the same.</p>`)
}

// Kit (marketing emails). Saves the contact and its fields first, then adds the tags, because Kit
// automations start the moment a tag is added and the emails read those fields.
async function syncToKit(contact: { email: string; first_name: string | null; fields?: Record<string, string> }, tagIds: number[]) {
  const call = async (path: string, body: unknown) => {
    const res = await fetch('https://api.kit.com/v4' + path, {
      method: 'POST', headers: { 'X-Kit-Api-Key': KIT_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`${path} ${res.status} ${await res.text()}`)
  }
  try {
    await call('/subscribers', {
      email_address: contact.email,
      ...(contact.first_name ? { first_name: contact.first_name } : {}),
      ...(contact.fields ? { fields: contact.fields } : {}),
    })
    for (const id of tagIds) await call(`/tags/${id}/subscribers`, { email_address: contact.email })
  } catch (e) { console.error('Kit sync failed:', e) }
}
