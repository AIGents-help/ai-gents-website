// Staff only (The Office → CRM profile → AI Scan report): email a report link again.
// Prospects cannot resend their own report. Tony wants them to contact him, as a chance to resell,
// so this is reachable only by signed-in ag_staff. It also unlocks the report if it was still gated.
import { createClient } from 'npm:@supabase/supabase-js@2.80.0'

const url = Deno.env.get('SUPABASE_URL') || '', anon = Deno.env.get('SUPABASE_ANON_KEY') || '', service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || ''
const PUBLIC_URL = Deno.env.get('AI_CHECK_PUBLIC_URL') ?? 'https://aigents.help/ai-check'
const origins = new Set(['https://aigents.help', 'https://www.aigents.help'])
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const emailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

// The note from Tony that closes the results email: encourage, then set up a time to go over it. Never promises a score.
function letter(o: { first_name: string; business: string; grade: string; id: string }) {
  const book = `https://aigents.help/contact?service=scan&business=${encodeURIComponent(o.business)}&scan=${o.id}`
  const open = 'AB'.includes(o.grade)
    ? 'That is a strong result, and you should be proud of it. AI answers change often, so the goal now is to stay the business it picks.'
    : o.grade === 'C'
    ? 'You have a real start here. AI knows you exist. The work now is giving it more reasons to pick you.'
    : 'Please don\'t let the grade discourage you. It is not a judgment of your work. It shows what AI can find about you today, and the fixes in your report are a clear place to start.'
  return `<div style="margin:28px 0 0;padding:20px 22px;background:#f7f4ed;border-left:3px solid #C8A96E;">
          <p style="margin:0 0 12px;">Hi ${esc(o.first_name || 'there')},</p>
          <p style="margin:0 0 12px;">Thank you for running the scan for ${esc(o.business)}. ${open}</p>
          <p style="margin:0 0 12px;">I would like to go over it with you. In one short talk we can look at what the results mean for your business, which fixes to do first, and a plan that fits your budget. There is no cost for that talk and no obligation.</p>
          <p style="margin:18px 0;"><a href="${esc(book)}" style="background:#0c0c0c;color:#f1cf8c;padding:12px 20px;text-decoration:none;font-weight:bold;display:inline-block;">Set up a time to talk</a></p>
          <p style="margin:0 0 12px;">You can also reply to this email with a day and time that suits you, or call (484) 836-5191.</p>
          <p style="margin:0;">Tony Kates<br><span style="color:#777;font-size:13px;">AI Gents &middot; <a href="https://aigents.help" style="color:#9a7b3f;">aigents.help</a></span></p>
        </div>`
}

function result(code: number, value: object, origin: string) {
  return new Response(JSON.stringify(value), { status: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization,apikey,content-type,x-client-info', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Vary': 'Origin' } })
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || ''
  if (!origins.has(origin)) return new Response('Forbidden', { status: 403 })
  if (req.method === 'OPTIONS') return result(200, {}, origin)
  if (req.method !== 'POST') return result(405, { error: 'Method not allowed' }, origin)
  if (!url || !anon || !service || !RESEND_API_KEY) return result(503, { error: 'Email is not set up.' }, origin)
  const bearer = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if (!bearer) return result(401, { error: 'Sign in required' }, origin)
  const { data: identity, error: authError } = await createClient(url, anon, { auth: { persistSession: false } }).auth.getUser(bearer)
  if (authError || !identity.user) return result(401, { error: 'Invalid session' }, origin)
  const admin = createClient(url, service, { auth: { persistSession: false } })
  const { data: staff } = await admin.from('ag_staff').select('role').eq('user_id', identity.user.id).maybeSingle()
  if (!staff) return result(403, { error: 'Staff only' }, origin)

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return result(400, { error: 'Invalid request' }, origin) }
  const id = String(body.id || '')
  if (!uuid.test(id)) return result(404, { error: 'Not found' }, origin)
  const { data: scan } = await admin.from('ai_visibility_scans').select('id,status,business_name,category,city,state,grade,score,email,first_name,unlocked_at,resend_count,report').eq('id', id).maybeSingle()
  if (!scan) return result(404, { error: 'Not found' }, origin)
  if (scan.status !== 'done') return result(409, { error: 'This report is not finished.' }, origin)
  const email = String(body.email || scan.email || '').trim().toLowerCase().slice(0, 200)
  if (!emailFormat.test(email)) return result(400, { error: 'No valid email for this report.' }, origin)

  const link = `${PUBLIC_URL}?r=${scan.id}`
  const hello = scan.first_name ? `${esc(scan.first_name)}, here` : 'Here'
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'AI Gents <noreply@aigents.help>', to: email, reply_to: 'contact@aigents.help',
      subject: `Your AI visibility report: ${scan.business_name} scored ${scan.grade}`.replace(/[\r\n]+/g, ' '),
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1a1a1a;font-size:15px;line-height:1.6;">
        <div style="background:#0c0c0c;color:#f5f4f0;padding:24px 26px;">
          <p style="margin:0;color:#C8A96E;font-size:12px;letter-spacing:.12em;">AI GENTS &middot; AI VISIBILITY REPORT</p>
          <h1 style="margin:8px 0 4px;font-family:Georgia,serif;font-weight:normal;font-size:26px;">${esc(scan.business_name)}</h1>
          <p style="margin:0;color:#c3c6cf;">${esc([scan.category, [scan.city, scan.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</p>
          <p style="margin:16px 0 0;font-size:40px;font-family:Georgia,serif;color:#f1cf8c;">${esc(scan.grade)} <span style="font-size:18px;color:#c3c6cf;">${esc(scan.score)}/100</span></p>
        </div>
        <div style="padding:22px 26px;border:1px solid #e5e5e5;border-top:0;">
          <p style="margin:0 0 16px;">${hello} is the link to your AI visibility report again.${scan.report?.headline ? ' ' + esc(scan.report.headline) : ''}</p>
          <p style="margin:24px 0;"><a href="${link}" style="background:#C8A96E;color:#0c0c0c;padding:12px 20px;text-decoration:none;font-weight:bold;display:inline-block;">Open your full report</a> &nbsp; <a href="${link}&pdf=1" style="color:#7a5f2a;font-weight:bold;">Download the PDF</a></p>
          ${letter({ first_name: scan.first_name || '', business: scan.business_name, grade: scan.grade, id: scan.id })}
        </div></div>`,
    }),
  })
  if (!res.ok) { console.error('Resend error', res.status, await res.text()); return result(502, { error: 'The email could not be sent.' }, origin) }

  const now = new Date().toISOString()
  await admin.from('ai_visibility_scans').update({
    resend_count: (scan.resend_count ?? 0) + 1, last_resent_at: now,
    ...(scan.unlocked_at ? {} : { unlocked_at: now }), ...(scan.email ? {} : { email }),
  }).eq('id', id)
  return result(200, { ok: true, email }, origin)
})
