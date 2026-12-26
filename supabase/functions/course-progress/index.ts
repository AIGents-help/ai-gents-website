import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

// Online Business Mastery progress + certificates.
// The course page holds the subscriber's private access_token (from the welcome-email link) and calls:
//   { action: 'get',   token }                 -> saved progress + status
//   { action: 'sync',  token, progress: {...} } -> save ticks; may complete modules / the course
//   { action: 'claim', token, name }           -> set the name printed on the certificate
//   { action: 'verify', cert }                 -> public certificate lookup (name, date only)
// Milestones add tags in Kit (modules 1, 4 and 6, and finishing), which start the follow-up emails there.
// The completion email with the certificate link goes out through Resend.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const KIT_API_KEY = Deno.env.get('KIT_API_KEY') ?? ''
// Kit tags that start the milestone emails: "AI Gents: Module N done" and "AI Gents: Course graduate".
const KIT_MODULE_TAGS: Record<number, number> = { 1: 27862807, 4: 27862808, 6: 27862809 }
const KIT_TAG_GRADUATE = 27862810
const FROM_EMAIL = 'AI Gents <noreply@aigents.help>'
const REPLY_TO = 'contact@aigents.help'
const COURSE = 'Online Business Mastery'

// Checklist items per module (must match mastery/course.html; rebuilt by tools/build_mastery.py).
const MODULES: Record<number, number> = { 1: 7, 2: 5, 3: 9, 4: 4, 5: 4, 6: 4, 7: 9 }
const TOTAL = Object.values(MODULES).reduce((a, b) => a + b, 0)
const KEY_RE = /^(m([1-7])-(\d{1,2})|sc(10|[1-9])-d(1|30))$/

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function clean(input: unknown): Record<string, 1> {
  const out: Record<string, 1> = {}
  if (!input || typeof input !== 'object') return out
  for (const k of Object.keys(input as Record<string, unknown>).slice(0, 120)) {
    const m = KEY_RE.exec(k)
    if (!m || !(input as Record<string, unknown>)[k]) continue
    if (m[2] && (Number(m[3]) < 1 || Number(m[3]) > MODULES[Number(m[2])])) continue
    out[k] = 1
  }
  return out
}
function summarize(p: Record<string, 1>) {
  const done: number[] = []
  let ticked = 0
  for (const [m, n] of Object.entries(MODULES)) {
    let c = 0
    for (let i = 1; i <= n; i++) if (p[`m${m}-${i}`]) c++
    ticked += c
    if (c === n) done.push(Number(m))
  }
  return { pct: Math.round((ticked / TOTAL) * 100), done, ticked }
}
const certId = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const r = crypto.getRandomValues(new Uint8Array(8))
  const s = Array.from(r, (b) => a[b % a.length]).join('')
  return `OBM-${s.slice(0, 4)}-${s.slice(4)}`
}
const publicState = (s: Record<string, any>) => ({
  first_name: s.first_name, progress: s.course_progress ?? {}, pct: s.progress_pct, modules_completed: s.modules_completed ?? [],
  completed_at: s.completed_at, certificate_id: s.certificate_id, certificate_name: s.certificate_name,
})

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const body = await req.json()
    const action = String(body?.action ?? '')
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)

    if (action === 'verify') {
      const cert = String(body.cert ?? '').toUpperCase().trim()
      if (!/^OBM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cert)) return json({ error: 'Not found' }, 404)
      const { data } = await supabase.from('subscribers').select('certificate_name, first_name, completed_at, certificate_id').eq('certificate_id', cert).maybeSingle()
      if (!data?.completed_at) return json({ error: 'Not found' }, 404)
      return json({ certificate_id: data.certificate_id, name: data.certificate_name || data.first_name || 'Course graduate', completed_at: data.completed_at, course: COURSE })
    }

    const token = String(body?.token ?? '')
    if (!UUID_RE.test(token)) return json({ error: 'Invalid link' }, 401)
    const { data: sub } = await supabase.from('subscribers').select('*').eq('access_token', token).maybeSingle()
    if (!sub || sub.status === 'bounced') return json({ error: 'Invalid link' }, 401)

    if (action === 'get') return json({ success: true, ...publicState(sub) })

    if (action === 'claim') {
      if (!sub.completed_at) return json({ error: 'Finish every module first.' }, 400)
      const name = String(body.name ?? '').replace(/[\r\n\t<>]+/g, ' ').trim().slice(0, 80)
      if (name.length < 2) return json({ error: 'Please enter your name as it should appear.' }, 400)
      const { data, error } = await supabase.from('subscribers').update({ certificate_name: name }).eq('id', sub.id).select('*').single()
      if (error) return json({ error: 'Could not save. Please try again.' }, 500)
      return json({ success: true, ...publicState(data) })
    }

    if (action === 'sync') {
      // Merge: a tick from any device counts; an untick only removes what this device sent as unticked.
      const incoming = clean(body.progress)
      const removed = Array.isArray(body.removed) ? body.removed.map(String).filter((k: string) => KEY_RE.test(k)).slice(0, 120) : []
      const merged: Record<string, 1> = { ...(sub.course_progress ?? {}), ...incoming }
      for (const k of removed) delete merged[k]
      const { pct, done } = summarize(merged)
      const before: number[] = sub.modules_completed ?? []
      const newly = done.filter((m) => !before.includes(m))
      const now = new Date().toISOString()
      const patch: Record<string, unknown> = {
        course_progress: merged, progress_pct: pct, modules_completed: done, last_active_at: now,
        course_started_at: sub.course_started_at ?? now,
      }
      const finishing = !sub.completed_at && done.length === Object.keys(MODULES).length
      if (finishing) Object.assign(patch, { completed_at: now, certificate_id: sub.certificate_id ?? certId() })
      const { data: updated, error } = await supabase.from('subscribers').update(patch).eq('id', sub.id).select('*').single()
      if (error) { console.error('DB error:', error); return json({ error: 'Could not save progress.' }, 500) }

      const tasks: Promise<unknown>[] = []
      const kitTags = newly.flatMap((m) => KIT_MODULE_TAGS[m] ?? [])
      if (finishing) kitTags.unshift(KIT_TAG_GRADUATE)
      if (KIT_API_KEY && sub.consent_marketing && sub.status !== 'unsubscribed' && kitTags.length) {
        const link = `https://aigents.help/mastery/course?t=${updated.access_token}`
        tasks.push(syncToKit({ email: updated.email, first_name: updated.first_name, fields: { course_link: link, ...(finishing ? { certificate_link: `https://aigents.help/mastery/certificate?id=${updated.certificate_id}` } : {}) } }, kitTags))
      }
      if (finishing && RESEND_API_KEY) tasks.push(sendCompletion(updated))
      await Promise.allSettled(tasks)
      return json({ success: true, newly_completed: newly, just_finished: finishing, ...publicState(updated) })
    }

    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    console.error('Unhandled error:', err)
    return json({ error: 'Something went wrong.' }, 500)
  }
})

async function sendCompletion(s: Record<string, any>) {
  const p = 'font-size:17px;line-height:1.7;color:#1a1a1a;'
  const claim = `https://aigents.help/mastery/course?t=${s.access_token}#finish`
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM_EMAIL, to: s.email, reply_to: REPLY_TO,
        subject: `You finished ${COURSE}. Your certificate is ready.`,
        html: `
<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#1a1a1a;">
  <div style="border-bottom:1px solid #e5e0d8;padding-bottom:20px;margin-bottom:28px;"><img src="https://aigents.help/images/logo-dark.png" alt="AI Gents" style="width:48px;height:48px;"></div>
  <p style="${p}">${s.first_name ? esc(s.first_name) + ',' : 'Hello,'}</p>
  <p style="${p}"><strong>Congratulations.</strong> You finished every module of ${COURSE}. Most owners never get this far. Your business is now easier to find, easier to trust and easier to reach than it was 30 days ago.</p>
  <p style="${p}">Your certificate of completion is ready. Add your name the way you want it printed, then download it or add it to LinkedIn.</p>
  <p style="margin:30px 0;"><a href="${claim}" style="background:#C8A96E;color:#0c0c0c;padding:14px 24px;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;font-size:15px;">Get my certificate</a></p>
  <p style="${p}">One more step that pays: re-take the 10-point scorecard in Start here and compare it with your Day 1 score. Reply and tell us your before and after. We read every reply.</p>
  <p style="${p}">If you'd like a hand keeping it all running, we're here. AI Gents can take over listings, reviews and posting so you can get back to the work.</p>
  <p style="${p}margin-top:36px;">&mdash; Tony &amp; Soni<br><span style="color:#888;font-size:14px;">AI Gents &nbsp;&bull;&nbsp; <a href="https://aigents.help" style="color:#C8A96E;">aigents.help</a></span></p>
  <div style="border-top:1px solid #e5e0d8;padding-top:18px;margin-top:36px;"><p style="font-size:12px;color:#999;line-height:1.6;">Certificate ID ${esc(s.certificate_id)}. You're receiving this because you took the ${COURSE} course at aigents.help. AI Gents LLC &bull; contact@aigents.help.</p></div>
</div>`,
      }),
    })
    if (!res.ok) console.error('Resend error:', res.status, await res.text())
  } catch (e) { console.error('Resend failed:', e) }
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
