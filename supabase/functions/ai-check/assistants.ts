// Live checks against assistants other than Claude. Each one runs only when its key is set as a
// Supabase secret, so the grader works with any mix of them:
//   OPENAI_API_KEY      ChatGPT (Responses API + web_search)        OPENAI_MODEL, default gpt-5-mini
//   GEMINI_API_KEY      Gemini (generateContent + Google Search)    GEMINI_MODEL, default gemini-2.5-flash
//   PERPLEXITY_API_KEY  Perplexity (Sonar)                          PERPLEXITY_MODEL, default sonar
//   GOOGLE_MAPS_API_KEY Google Maps ranking (Places API Text Search, real data, not an AI answer)
// Costs below are estimates per call, used for the daily budget cap.

export type Input = { business_name: string; city: string; state: string; category: string; website: string }
export type Usage = { cost: number; searches: number }
export type Pick = { name: string; rating: number | null; review_count: number | null; why?: string; address?: string }
export type LiveAnswer = { queries: { query: string; businesses: Pick[] }[] }
export type MapsAnswer = { query: string; results: Pick[]; target: Pick | null }

const env = (k: string) => Deno.env.get(k) ?? ''
const OPENAI_KEY = env('OPENAI_API_KEY')
const GEMINI_KEY = env('GEMINI_API_KEY')
const PPLX_KEY = env('PERPLEXITY_API_KEY')
const MAPS_KEY = env('GOOGLE_MAPS_API_KEY')

const COST = { openai: 0.02, gemini: 0.02, perplexity: 0.008, maps: 0.035 }

export const enabled = { chatgpt: Boolean(OPENAI_KEY), gemini: Boolean(GEMINI_KEY), perplexity: Boolean(PPLX_KEY), maps: Boolean(MAPS_KEY) }

const where = (i: Input) => [i.city, i.state].filter(Boolean).join(', ')
const clip = (v: unknown, max: number) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : null)

// The same two customer questions go to every live assistant, so answers can be compared side by side.
export function sharedQuestions(i: Input) {
  return [
    `What's the best ${i.category} near ${where(i)}?`,
    `Who do locals recommend for ${i.category} in ${where(i)}?`,
  ]
}

const prompt = (q: string) => `${q}

Answer the way you normally would for a customer, recommending specific local businesses by name, best first (up to 5).
After your answer, add a \`\`\`json block listing exactly the businesses you named, in order:
{"businesses":[{"name":"...","rating":4.8,"review_count":120,"why":"one short reason"}]}
Use null for rating or review_count unless your sources show them.`

async function post(url: string, headers: Record<string, string>, body: unknown, ms = 70_000) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal })
    const text = await res.text()
    if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}: ${text.slice(0, 300)}`)
    return JSON.parse(text)
  } finally { clearTimeout(t) }
}

function parseBusinesses(text: string): Pick[] {
  const blocks = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]).reverse()
  const first = text.lastIndexOf('{"businesses"')
  if (first >= 0) blocks.push(text.slice(first, text.lastIndexOf('}') + 1))
  for (const b of blocks) {
    try {
      const v = JSON.parse(b.trim())
      if (Array.isArray(v?.businesses)) {
        return v.businesses.slice(0, 5).map((x: Record<string, unknown>) => ({
          name: clip(x.name, 90), rating: num(x.rating), review_count: num(x.review_count) !== null ? Math.round(x.review_count as number) : null, why: clip(x.why, 160),
        })).filter((x: Pick) => x.name)
      }
    } catch { /* next */ }
  }
  return []
}

async function askChatGPT(q: string, i: Input, usage: Usage) {
  const model = env('OPENAI_MODEL') || 'gpt-5-mini'
  const data = await post('https://api.openai.com/v1/responses', { Authorization: `Bearer ${OPENAI_KEY}` }, {
    model, input: prompt(q),
    tools: [{ type: 'web_search', user_location: { type: 'approximate', country: 'US', city: i.city, ...(i.state ? { region: i.state } : {}) } }],
    ...(/^(gpt-5|o\d)/.test(model) ? { reasoning: { effort: 'low' } } : {}),
  })
  usage.cost += COST.openai; usage.searches += 1
  const text = typeof data.output_text === 'string' ? data.output_text
    : (data.output ?? []).flatMap((o: Record<string, any>) => o.content ?? []).filter((c: Record<string, any>) => c.type === 'output_text').map((c: Record<string, any>) => c.text).join('\n')
  return parseBusinesses(text)
}

async function askGemini(q: string, _i: Input, usage: Usage) {
  const model = env('GEMINI_MODEL') || 'gemini-2.5-flash'
  const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { 'x-goog-api-key': GEMINI_KEY }, {
    contents: [{ role: 'user', parts: [{ text: prompt(q) }] }],
    tools: [{ google_search: {} }],
  })
  usage.cost += COST.gemini; usage.searches += 1
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p: Record<string, any>) => p.text ?? '').join('\n')
  return parseBusinesses(text)
}

async function askPerplexity(q: string, _i: Input, usage: Usage) {
  const model = env('PERPLEXITY_MODEL') || 'sonar'
  const data = await post('https://api.perplexity.ai/chat/completions', { Authorization: `Bearer ${PPLX_KEY}` }, {
    model, messages: [{ role: 'user', content: prompt(q) }],
  })
  usage.cost += COST.perplexity; usage.searches += 1
  return parseBusinesses(String(data.choices?.[0]?.message?.content ?? ''))
}

async function mapsSearch(textQuery: string, pageSize: number, usage: Usage): Promise<Pick[]> {
  const data = await post('https://places.googleapis.com/v1/places:searchText', {
    'X-Goog-Api-Key': MAPS_KEY,
    'X-Goog-FieldMask': 'places.displayName,places.rating,places.userRatingCount,places.formattedAddress',
  }, { textQuery, pageSize, languageCode: 'en', regionCode: 'US' }, 20_000)
  usage.cost += COST.maps
  return (data.places ?? []).map((p: Record<string, any>) => ({
    name: clip(p.displayName?.text, 90), rating: num(p.rating), review_count: num(p.userRatingCount), address: clip(p.formattedAddress, 160),
  })).filter((p: Pick) => p.name)
}

// One business's real Google rating and review count (Places API), for the competitor table.
export async function lookupPlace(name: string, i: Input, usage: Usage): Promise<Pick | null> {
  const r = await mapsSearch(`${name} ${where(i)}`, 1, usage)
  return r[0] ?? null
}

// Google Maps: who ranks for "<category> in <town>", and the business's own real rating and review count.
async function askMaps(i: Input, usage: Usage, isYou: (name: string) => boolean): Promise<MapsAnswer> {
  const query = `${i.category} in ${where(i)}`
  const [results, own] = await Promise.all([
    mapsSearch(query, 10, usage),
    mapsSearch(`${i.business_name} ${where(i)}`, 3, usage),
  ])
  const target = own.find((p) => isYou(p.name)) ?? results.find((p) => isYou(p.name)) ?? null
  return { query, results, target }
}

async function liveSet(fn: (q: string, i: Input, u: Usage) => Promise<Pick[]>, i: Input, usage: Usage, label: string): Promise<LiveAnswer | null> {
  const qs = sharedQuestions(i)
  const answers = await Promise.all(qs.map((q) => fn(q, i, usage).catch((e) => { console.error(label, e); return null })))
  if (answers.every((a) => a === null)) return null
  return { queries: qs.map((query, k) => ({ query, businesses: answers[k] ?? [] })).filter((_, k) => answers[k] !== null) }
}

export async function askOthers(i: Input, usage: Usage, isYou: (name: string) => boolean) {
  const [chatgpt, gemini, perplexity, maps] = await Promise.all([
    enabled.chatgpt ? liveSet(askChatGPT, i, usage, 'chatgpt') : null,
    enabled.gemini ? liveSet(askGemini, i, usage, 'gemini') : null,
    enabled.perplexity ? liveSet(askPerplexity, i, usage, 'perplexity') : null,
    enabled.maps ? askMaps(i, usage, isYou).catch((e) => { console.error('maps', e); return null }) : null,
  ])
  return { chatgpt, gemini, perplexity, maps }
}

export type Others = Awaited<ReturnType<typeof askOthers>>
