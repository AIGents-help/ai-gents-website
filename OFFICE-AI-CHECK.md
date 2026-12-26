# AI Check (free AI visibility grader)

Public page: `/ai-check` (`ai-check.html`, `js/ai-check.js`, `css/ai-check.css`).
Backend: Supabase edge function `ai-check` (`supabase/functions/ai-check`, deployed with `verify_jwt: false`; it checks the Origin itself).

## What a scan does

1. **Recommendation test (40 pts).** Claude (Haiku 5.5 by default, `AI_CHECK_MODEL` to change) with live web search, located in the visitor's town, writes 4 real customer questions for the business type and answers each one like an assistant would. We record which businesses it names and whether this business appears, and where.
2. **Listings and reviews (30 pts).** A second Claude + web search call looks up the Google rating and review count, Yelp, Facebook, BBB, Bing, Apple, Angi and Nextdoor listings, NAP consistency, review themes and a short "what AI says about you".
3. **Website AI readiness (30 pts).** Fetched directly, no AI: robots.txt blocks for GPTBot / OAI-SearchBot / ChatGPT-User / ClaudeBot / Claude-SearchBot / PerplexityBot / Google-Extended / Applebot-Extended, schema.org LocalBusiness, text without JavaScript, town and phone on the homepage, title and description, https, sitemap, llms.txt.

Grade: A 85+, B 70+, C 55+, D 40+, F below 40. Fixes are rule-based and each links to a service page.

The grade, headline, section scores, the first question and three competitor names show without an email. Everything else unlocks with an email (`action: unlock`), which also:
- adds or tags the contact in `public.subscribers` (source `AI Check`, tag `ai-check`, consent stored),
- emails the visitor their results, a link to the report (`/ai-check?r=<scan id>`), a PDF link (`&pdf=1` downloads it on open) and a letter from Tony inviting them to set up a time to go over it (`letter()` in both `ai-check` and `ai-check-resend`; it never promises a score). The button opens `/contact?service=scan`, which prefills the contact form,
- emails contact@aigents.help a lead brief,
- posts an Office notification (category `scan`) through the `ai_scans_notify` trigger.

## Assistant by assistant (report v2)

The report opens with one card per assistant: is it promoting you, who it picks instead, and why (the sources that assistant reads). Code: `supabase/functions/ai-check/assistants.ts` and `buildAssistants` in `index.ts`.

| Card | Mode | Needs Supabase secret |
|---|---|---|
| Claude | Live answer (4 questions) | `ANTHROPIC_API_KEY` (set) |
| ChatGPT | Live answer (2 questions) | `OPENAI_API_KEY` (optional `OPENAI_MODEL`, default gpt-5-mini). Without it: Bing Places listing check |
| Google Gemini | Live answer (2 questions, Google Search grounding) | `GEMINI_API_KEY` (optional `GEMINI_MODEL`, default gemini-2.5-flash). Without it: card hidden |
| Google Maps | Live ranking (Places API Text Search, top 10, plus the business's own rating and review count) | `GOOGLE_MAPS_API_KEY` with Places API (New) enabled. Without it: Google Business Profile check |
| Perplexity | Live answer (2 questions) | `PERPLEXITY_API_KEY` (optional). Without it: card hidden |
| Siri / Apple Maps, Alexa, Copilot | Listing check (Apple Maps, Yelp, Bing Places) | none; they have no public API, and the page labels them as checks |

Each card turns on as soon as its secret is set; no redeploy needed. When Maps finds the business, its real Google rating and review count replace the web-search estimate. Estimated extra cost per scan with all keys: about $0.04 ChatGPT, $0.04 Gemini, $0.07 Maps, $0.02 Perplexity. These are estimates; check each provider's pricing page.

## Data

Table `public.ai_visibility_scans` (staff-only RLS): inputs, status, score, grade, `report` jsonb, cost and search count, contact fields, UTM fields, `notes`, `contacted_at`.

Useful query:

```sql
select created_at, business_name, city, category, grade, score, email, phone, cost_usd, web_searches
from ai_visibility_scans order by created_at desc limit 50;
```

## Limits and cost

- 3 scans per IP per day (`AI_CHECK_SCANS_PER_IP`), 80 a day site-wide, and a daily dollar cap (`AI_CHECK_DAILY_BUDGET_USD`, default $6).
- About 8 to 11 web searches per scan at $0.01 each plus a fraction of a cent in Haiku tokens: roughly $0.08 to $0.15 a scan.
- Uses the same `ANTHROPIC_API_KEY` secret as the Gent. If credits run out, scans fail with a friendly error.

## Own domain: doesaipromoteme.com

Tony bought doesaipromoteme.com on Namecheap (Dec 16 2026). It is on the Vercel project `ai-gents-website` (www redirects 308 to the apex). `vercel.json` rewrites `/` on that host to `/ai-check`, so the grader shows at the root of the domain. On that host `js/ai-check.js` points every other link (nav, footer, report fixes, contact CTA) to https://aigents.help, so the domain is the hook and AI Gents is the destination. The page's canonical stays https://aigents.help/ai-check, so search credit goes to the main site. Report emails link to aigents.help/ai-check (`AI_CHECK_PUBLIC_URL`). The edge function (v2) allows the doesaipromoteme.com origin.

DNS at Namecheap (Advanced DNS): `A @ 216.150.1.1`, `A @ 216.150.16.1` and `CNAME www c903cf54d779e2e9.vercel-dns-016.com.` (Vercel's recommended values for this domain), with the Namecheap parking records removed.

## Schema (applied Dec 16 2026)

```sql
create table public.ai_visibility_scans (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  business_name text not null, city text not null, state text, category text not null, website text,
  status text not null default 'running' check (status in ('running','done','error')),
  score integer, grade text, report jsonb, error text,
  cost_usd numeric(10,5) default 0, web_searches integer default 0, duration_ms integer, ip_hash text,
  email text, first_name text, phone text, consent_marketing boolean default false, unlocked_at timestamptz,
  utm_source text, utm_medium text, utm_campaign text, referrer text, notes text, contacted_at timestamptz
);
alter table public.ai_visibility_scans enable row level security; -- staff read/update/delete via private.ag_is_staff()
-- trigger ai_scans_notify (before update): notifies ag_staff when unlocked_at is first set.
-- ag_notifications_category_check now includes 'scan'.
```

## Where scans show in The Office

There is no separate scans page (Tony, Dec 25 2026). Code: `js/office-ai-scan.js`.

- **CRM pill**: "AI Scan" with the latest grade, beside Status and Course.
- **Profile, AI Scan report**: scores, who AI picked instead, top fixes, first scan against latest. **Download PDF**, **Share**, **Copy link** and **Email report** are here. The PDF is built in the browser by `js/scan-pdf.js` (jsPDF 4.2.1 in `js/vendor/`), the same file the public report uses.
- **Profile, Documents**: a link to each finished report.
- **Profile, Tasks**: every active client has two required tasks, a scan before the work and one after. They are worked out from the scans (no rows in `ag_client_checklist_items`), so nobody can tick or remove them. The first scan on file completes "before", with a note if work had already started. A later scan, taken after every other one-off task is done, completes "after". They print on the sign-off sheet.
- **Run the AI Scan** opens `/ai-check?office=1&...` filled in for the client, with the report going to contact@aigents.help. Keep the business name as it is so the scan joins the right profile. It counts toward the normal limits (3 a day per connection).

## Resending a report (staff only)

Prospects cannot resend or recover their own report. That's on purpose (Tony's decision): they contact us, which is a chance to resell them. In The Office, open the business's CRM profile and use **Email report** or **Copy link** under AI Scan report. Email report runs the `ai-check-resend` edge function (verify_jwt on), which checks `ag_staff`, unlocks the report if it was still gated, and counts resends (`resend_count`, `last_resent_at`).
