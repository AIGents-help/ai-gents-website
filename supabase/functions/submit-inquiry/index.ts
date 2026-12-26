import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

// Website contact form handler (aigents.help and aigents.help/industrial).
// Saves the inquiry, emails contact@aigents.help and the visitor via Resend,
// and tags the visitor in Kit so the contact follow-up can start.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const KIT_API_KEY = Deno.env.get('KIT_API_KEY') ?? ''
// "AI Gents: Contact request" tag in Kit. Starts a short follow-up about their request, nothing else.
const KIT_TAG_CONTACT = 27862838
const NOTIFY_EMAIL = 'contact@aigents.help'
const FROM_EMAIL = 'AI Gents <noreply@aigents.help>'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

// Escape user text before it goes into email HTML.
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const nl2br = (v: string) => v.replace(/\r?\n/g, '<br>')
const clip = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const body = await req.json()

    // Honeypot: real people never fill this field. Return success, store nothing.
    if (String(body?.website ?? '').trim() !== '') return json({ success: true })

    const first_name = clip(body.first_name, 120)
    const last_name = clip(body.last_name, 120)
    const email = clip(body.email, 200).toLowerCase()
    const company = clip(body.company, 200)
    const role = clip(body.role, 120) || null
    const industry = clip(body.industry, 120) || null
    const message = clip(body.message, 5000)
    const source = clip(body.source, 120) || 'Website Form'

    if (!first_name || !email || !company || !message) return json({ error: 'Missing required fields' }, 400)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Invalid email address' }, 400)

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
    const { data: inquiry, error: dbError } = await supabase
      .from('inquiries')
      .insert({
        first_name, last_name, email, company, role, industry, message, source,
        status: 'new',
        ip_address: req.headers.get('x-forwarded-for') ?? null,
        user_agent: req.headers.get('user-agent') ?? null,
        referrer: req.headers.get('referer') ?? null,
      })
      .select('id')
      .single()

    if (dbError) {
      console.error('DB error:', dbError)
      return json({ error: 'Failed to save inquiry' }, 500)
    }

    if (RESEND_API_KEY) {
      await sendInternalNotification({ first_name, last_name, email, company, role, industry, message, source, inquiry_id: inquiry.id })
      await sendConfirmationEmail({ first_name, email, message })
    }
    // Lead sites (Stamp & Pour etc.) post with our own address, so homeowners are never added here.
    if (KIT_API_KEY && !email.endsWith('@aigents.help')) await syncToKit({ email, first_name }, [KIT_TAG_CONTACT])

    return json({ success: true, id: inquiry.id })
  } catch (err) {
    console.error('Unhandled error:', err)
    return json({ error: 'Internal server error' }, 500)
  }
})

async function resend(payload: Record<string, unknown>) {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) console.error('Resend error:', res.status, await res.text())
  } catch (e) {
    console.error('Resend request failed:', e)
  }
}

async function sendConfirmationEmail({ first_name, email, message }: { first_name: string; email: string; message: string }) {
  const preview = message.length > 300 ? message.slice(0, 300) + '…' : message
  await resend({
    from: FROM_EMAIL,
    to: email,
    reply_to: NOTIFY_EMAIL,
    subject: 'Re: Your AI Gents inquiry',
    html: `
      <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#1a1a1a;">
        <div style="border-bottom:1px solid #e5e0d8;padding-bottom:24px;margin-bottom:32px;">
          <img src="https://aigents.help/images/logo-dark.png" alt="AI Gents" style="width:48px;height:48px;">
        </div>
        <p style="font-size:17px;line-height:1.7;">${esc(first_name)},</p>
        <p style="font-size:17px;line-height:1.7;">Thank you for reaching out. I've received your inquiry and will follow up personally within one business day.</p>
        <p style="font-size:17px;line-height:1.7;">If your situation is time-sensitive, reply to this email directly.</p>
        <div style="border-left:3px solid #C8A96E;padding-left:20px;margin:32px 0;color:#555;font-size:14px;line-height:1.6;">
          <em>${nl2br(esc(preview))}</em>
        </div>
        <p style="font-size:17px;line-height:1.7;margin-top:40px;">
          &mdash; Tony Kates<br>
          <span style="color:#888;font-size:14px;">Co-founder, AI Gents &nbsp;&bull;&nbsp; <a href="https://aigents.help" style="color:#C8A96E;">aigents.help</a></span>
        </p>
        <div style="border-top:1px solid #e5e0d8;padding-top:20px;margin-top:40px;">
          <p style="font-size:12px;color:#aaa;">AI Gents LLC &nbsp;&bull;&nbsp; contact@aigents.help &nbsp;&bull;&nbsp; <a href="https://aigents.help" style="color:#aaa;">aigents.help</a></p>
        </div>
      </div>`,
  })
}

async function sendInternalNotification(d: {
  first_name: string; last_name: string; email: string; company: string
  role: string | null; industry: string | null; message: string; source: string; inquiry_id: string
}) {
  const name = `${d.first_name} ${d.last_name}`.trim()
  const row = (label: string, value: string) =>
    `<tr><td style="padding:8px 0;color:#8e95ab;width:140px;">${label}</td><td style="padding:8px 0;">${value}</td></tr>`
  await resend({
    from: FROM_EMAIL,
    to: NOTIFY_EMAIL,
    reply_to: d.email,
    subject: `New inquiry: ${name} — ${d.company} (${d.source})`.replace(/[\r\n]+/g, ' '),
    html: `
      <div style="font-family:monospace;max-width:600px;margin:0 auto;background:#0f1117;color:#f5f4f0;padding:32px;border-radius:8px;">
        <h2 style="color:#C8A96E;margin:0 0 24px;">New Inquiry</h2>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${row('Name', esc(name))}
          ${row('Email', `<a href="mailto:${esc(d.email)}" style="color:#C8A96E;">${esc(d.email)}</a>`)}
          ${row('Company / site', esc(d.company))}
          ${row('Role', esc(d.role ?? '—'))}
          ${row('Industry', esc(d.industry ?? '—'))}
          ${row('Source', esc(d.source))}
          ${row('Inquiry ID', `<span style="color:#4c5269;font-size:12px;">${esc(d.inquiry_id)}</span>`)}
        </table>
        <div style="margin-top:24px;border-top:1px solid #1e2330;padding-top:20px;">
          <p style="color:#8e95ab;font-size:12px;margin:0 0 8px;">MESSAGE</p>
          <p style="font-size:14px;line-height:1.7;color:#f5f4f0;">${nl2br(esc(d.message))}</p>
        </div>
        <div style="margin-top:24px;">
          <a href="https://supabase.com/dashboard/project/apcvfezfmegqqjuonrgl" style="background:#C8A96E;color:#0c0c0c;padding:10px 20px;text-decoration:none;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;">View in Supabase</a>
        </div>
      </div>`,
  })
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
