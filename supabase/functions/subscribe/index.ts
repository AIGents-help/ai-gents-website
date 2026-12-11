import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

// Lead-magnet sign-up (Online Business Mastery course on aigents.help/mastery).
// Saves the subscriber to public.subscribers (the AI Gents CRM, shown in The Office → Subscribers),
// sends the welcome email with the course link via Resend, and syncs the contact to Loops
// with a "course_signup" event so an email campaign can start from it.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const LOOPS_API_KEY = Deno.env.get('LOOPS_API_KEY') ?? ''
const FROM_EMAIL = 'AI Gents <noreply@aigents.help>'
const REPLY_TO = 'contact@aigents.help'

const MAGNETS: Record<string, { name: string; url: string }> = {
  'online-business-mastery': { name: 'Online Business Mastery', url: 'https://aigents.help/mastery/course' },
}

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const body = await req.json()
    if (String(body?.website ?? '').trim() !== '') return json({ success: true }) // honeypot

    const email = clip(body.email, 200).toLowerCase()
    const first_name = clip(body.first_name, 80) || null
    const company = clip(body.company, 160) || null
    const trade = clip(body.trade, 80) || null
    const town = clip(body.town, 80) || null
    const magnetKey = clip(body.lead_magnet, 60) || 'online-business-mastery'
    const magnet = MAGNETS[magnetKey]
    const consent = body.consent_marketing === true
    const consent_text = consent ? clip(body.consent_text, 300) : null

    if (!magnet) return json({ error: 'Unknown offer' }, 400)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'Please enter a valid email address.' }, 400)

    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || null
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)

    // Light abuse guard: at most 8 new sign-ups per IP per hour.
    if (ip) {
      const since = new Date(Date.now() - 3600_000).toISOString()
      const { count } = await supabase.from('subscribers').select('id', { count: 'exact', head: true }).eq('ip_address', ip).gte('created_at', since)
      if ((count ?? 0) >= 8) return json({ success: true, url: magnet.url })
    }

    const now = new Date().toISOString()
    const { data: existing } = await supabase.from('subscribers').select('id, status, signup_count, consent_marketing, access_token, last_signup_at').eq('email', email).maybeSingle()
    let accessToken: string | null = existing?.access_token ?? null
    let isNew = false

    const attribution = {
      utm_source: clip(body.utm_source, 80) || null,
      utm_medium: clip(body.utm_medium, 80) || null,
      utm_campaign: clip(body.utm_campaign, 120) || null,
      referrer: clip(body.referrer, 300) || null,
    }

    if (existing) {
      const patch: Record<string, unknown> = {
        last_signup_at: now,
        signup_count: (existing.signup_count ?? 1) + 1,
        ...(first_name ? { first_name } : {}),
        ...(company ? { company } : {}),
        ...(trade ? { trade } : {}),
        ...(town ? { town } : {}),
      }
      if (consent && !existing.consent_marketing) Object.assign(patch, { consent_marketing: true, consent_text, consented_at: now })
      // Signing up again re-activates someone who had unsubscribed, only if they ticked consent again.
      if (consent && existing.status === 'unsubscribed') Object.assign(patch, { status: 'active', unsubscribed_at: null })
      const { error } = await supabase.from('subscribers').update(patch).eq('id', existing.id)
      if (error) { console.error('DB update error:', error); return json({ error: 'Could not save your sign-up. Please try again.' }, 500) }
    } else {
      const { data: inserted, error } = await supabase.from('subscribers').insert({
        email, first_name, company, trade, town,
        source: 'website', lead_magnet: magnet.name, status: 'active',
        consent_marketing: consent, consent_text, consented_at: consent ? now : null,
        ...attribution,
        ip_address: ip, user_agent: clip(req.headers.get('user-agent'), 300) || null,
        tags: ['course:' + magnetKey],
      }).select('access_token').single()
      accessToken = inserted?.access_token ?? null
      isNew = true
      if (error) { console.error('DB insert error:', error); return json({ error: 'Could not save your sign-up. Please try again.' }, 500) }
    }

    // Don't re-send the welcome email more than once a minute to the same address.
    const recent = existing?.last_signup_at && Date.now() - new Date(existing.last_signup_at).getTime() < 60_000
    if (RESEND_API_KEY && !recent) await sendWelcome({ email, first_name, magnet, token: accessToken })
    if (LOOPS_API_KEY && consent) await syncToLoops({ email, first_name, company, trade, town, magnetKey, consent, ...attribution })

    // The private progress token goes back to the browser only for a brand-new sign-up. A repeat sign-up
    // gets it by email, so typing someone else's address never exposes their progress.
    return json({ success: true, url: magnet.url, ...(isNew && accessToken ? { token: accessToken } : {}) })
  } catch (err) {
    console.error('Unhandled error:', err)
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
})

async function sendWelcome({ email, first_name, magnet, token }: { email: string; first_name: string | null; magnet: { name: string; url: string }; token: string | null }) {
  // The ?t= token links this browser to the subscriber's saved progress and certificate.
  const link = magnet.url + '?welcome=1' + (token ? `&t=${token}` : '')
  const modules = [
    'Get found everywhere: Google, Siri, Alexa, ChatGPT, Copilot and Facebook',
    'Reviews that win the click',
    'A website that answers',
    'Posts that start conversations',
    'Local ads on a small budget',
    'AI as your back office',
    'Measure and keep it running',
  ]
  const p = 'font-size:17px;line-height:1.7;color:#1a1a1a;'
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM_EMAIL, to: email, reply_to: REPLY_TO,
        subject: `Your free course: ${magnet.name}`,
        html: `
<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#1a1a1a;">
  <div style="border-bottom:1px solid #e5e0d8;padding-bottom:20px;margin-bottom:28px;">
    <img src="https://aigents.help/images/logo-dark.png" alt="AI Gents" style="width:48px;height:48px;">
  </div>
  <p style="${p}">${first_name ? esc(first_name) + ',' : 'Hello,'}</p>
  <p style="${p}">Thank you for signing up. Here is your free course, <strong>${esc(magnet.name)}</strong>: a 30-day plan to get your business found, chosen and called. Everything in it works from your phone.</p>
  <p style="margin:30px 0;"><a href="${link}" style="background:#C8A96E;color:#0c0c0c;padding:14px 24px;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;font-size:15px;">Open the course</a></p>
  <p style="${p}">Start with the 10-point scorecard, then work through one module a few days at a time:</p>
  <ol style="${p}padding-left:22px;">${modules.map((m) => `<li>${m}</li>`).join('')}</ol>
  <p style="${p}">Your ticks are saved to your account when you open the course from this email, so you can switch between phone and computer. Finish all 7 modules and you earn a certificate of completion.</p>
  <p style="${p}">Save this email so you can come back to the course anytime. If you get stuck, just reply. A real person reads every message.</p>
  <p style="${p}margin-top:36px;">&mdash; Tony &amp; Soni<br><span style="color:#888;font-size:14px;">AI Gents &nbsp;&bull;&nbsp; <a href="https://aigents.help" style="color:#C8A96E;">aigents.help</a></span></p>
  <div style="border-top:1px solid #e5e0d8;padding-top:18px;margin-top:36px;">
    <p style="font-size:12px;color:#999;line-height:1.6;">You're receiving this because you requested the ${esc(magnet.name)} course at aigents.help. AI Gents LLC &bull; contact@aigents.help. To stop hearing from us, reply with "unsubscribe".</p>
  </div>
</div>`,
      }),
    })
    if (!res.ok) console.error('Resend error:', res.status, await res.text())
  } catch (e) {
    console.error('Resend request failed:', e)
  }
}

async function syncToLoops(d: {
  email: string; first_name: string | null; company: string | null; trade: string | null; town: string | null
  magnetKey: string; consent: boolean; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null
}) {
  const headers = { Authorization: `Bearer ${LOOPS_API_KEY}`, 'Content-Type': 'application/json' }
  // Only called for people who ticked the email consent box.
  const contact = {
    email: d.email, firstName: d.first_name ?? '', company: d.company ?? '', industry: d.trade ?? '',
    source: 'Online Business Mastery', userGroup: 'Course', subscribed: true,
  }
  try {
    const res = await fetch('https://app.loops.so/api/v1/contacts/update', { method: 'PUT', headers, body: JSON.stringify(contact) })
    if (!res.ok) console.error('Loops contact error:', res.status, await res.text())
    const ev = await fetch('https://app.loops.so/api/v1/events/send', {
      method: 'POST', headers,
      body: JSON.stringify({
        email: d.email, eventName: 'course_signup',
        eventProperties: { course: d.magnetKey, trade: d.trade ?? '', town: d.town ?? '', optedIn: d.consent, utmSource: d.utm_source ?? '', utmCampaign: d.utm_campaign ?? '' },
      }),
    })
    if (!ev.ok) console.error('Loops event error:', ev.status, await ev.text())
  } catch (e) {
    console.error('Loops sync failed:', e)
  }
}
