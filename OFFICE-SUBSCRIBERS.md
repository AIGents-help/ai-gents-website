# Free course giveaway + Subscribers CRM

**Online Business Mastery** is a free 30-day course for local business owners, used as the site's lead magnet.

## Pages
- `/mastery` (mastery.html): landing page + sign-up form. Indexed, in sitemap.xml, Course schema.
- `/mastery/course` (mastery/course.html): the course. `noindex`. Soft gate: asks for an email once per device (`localStorage.obm_access`); the welcome-email link (`?welcome=1`) unlocks it. Checklist ticks save in `localStorage.obm_progress`. Print / save as PDF button.
- Site-wide (all Enterprise pages, via `js/mastery.js` + `css/mastery.css`): "FREE Course" nav link, gold announcement bar (dismissible), and a one-time invite modal (after 55% scroll or 30 s; once per 14 days; never on /mastery, /contact, /office, /privacy, /terms; never after sign-up). Homepage has a large "The 30-day playbook, free" band under the hero. Industrial pages are left out on purpose.

## Editing the course
Course text lives in `content/mastery/0.md` (Start here) to `7.md`. Run `pip install markdown && python3 tools/build_mastery.py` to rebuild both pages. Special tokens: `- [ ]` = saved checklist item, `[[COPY]]…[[/COPY]]` = copy box, `[[SCORECARD]]` = the 10-check scorecard, a blockquote starting "**Want…**" = the done-for-you box.

## Sign-up flow
Form → Supabase edge function `subscribe` (verify_jwt off, honeypot, 8 sign-ups/IP/hour) →
1. Upsert into `public.subscribers` (unique lower-case email; repeat sign-ups bump `signup_count`).
2. Welcome email via Resend from noreply@aigents.help with the course link.
3. If the visitor ticked consent (required on the form): Kit subscriber (first name, trade, town, private course link) + tag `AI Gents: Course signup`, which starts the "AI Gents: Course follow-up" automation in Kit. Needs the `KIT_API_KEY` secret in Supabase; without it the Kit step is skipped and everything else still works.
UTM params (`utm_source`, `utm_medium`, `utm_campaign`) and the first external referrer are captured per session and stored with the subscriber. Use e.g. `aigents.help/mastery?utm_source=facebook&utm_campaign=course-ad`.

## Data
- `public.subscribers`: consent_marketing / consent_text / consented_at, trade, town, lead_magnet, UTM fields, status (active, customer, unsubscribed, bounced), tags, notes. RLS: staff only (`private.ag_is_staff()`); no public insert (the function uses the service role).
- Trigger `subscribers_notify` posts an `ag_notifications` row (category `subscriber`) to every staff user.
- Migration applied 2026-12-11: `subscribers_crm_for_course_signups`.

## The Office → Subscribers
Staff-only list with search, status filter, status change (Customer / Unsubscribed) and CSV export. Overview shows a "Course sign-ups" card.
Unsubscribes made in Kit are not synced back yet. Kit itself stops emailing them; mark them here too.

## Course progress, certificates and milestone emails

- **Private link.** Every subscriber has an `access_token` (uuid). The welcome email links to
  `/mastery/course?welcome=1&t=<token>`. `js/mastery.js` stores the token on the device
  (`localStorage.obm_token`) and strips it from the address bar. A brand-new sign-up also gets the
  token back from `subscribe` directly; a repeat sign-up only gets it by email, so typing someone
  else's address never exposes their progress. The bottom of the course has "Email me my link".
- **Edge function `course-progress`** (public, `verify_jwt` off, validates the token itself):
  `get`, `sync` (merges ticks; an untick only removes keys the device marks as removed), `claim`
  (name on the certificate, only after completion) and `verify` (public certificate lookup by ID).
- **CRM columns** on `public.subscribers`: `course_progress` (jsonb of ticked keys), `progress_pct`,
  `modules_completed` (int[]), `course_started_at`, `last_active_at`, `completed_at`,
  `certificate_id` (`OBM-XXXX-XXXX`), `certificate_name`. A trigger posts a staff notification on
  completion. The Office → Subscribers shows progress, "In progress" / "Completed" filters and a
  certificate link, and the CSV includes the progress columns.
- **Certificate page** `/mastery/certificate?id=OBM-XXXX-XXXX` (noindex): verify, print/PDF
  (landscape), Add to LinkedIn, copy link.
- **Emails.** Resend sends the completion email (claim link). For opted-in people, Kit gets
  the tags `AI Gents: Module 1 done`, `Module 4 done`, `Module 6 done` and `Course graduate` (plus the
  certificate link), and each tag starts its own automation. The copy lives in Kit (Loops was dropped Dec 26 2026).
- **Contact requests.** `submit-inquiry` and `gent-chat` send an instant reply through Resend and add the tag
  `AI Gents: Contact request` in Kit, which starts a short follow-up about that request. Contact requests carry no
  marketing consent, so never add them to newsletters. Lead sites post with contact@aigents.help, so homeowners
  are never added.
- **Module item counts** are duplicated in `supabase/functions/course-progress/index.ts`
  (`MODULES`). If a module's checklist changes in `content/mastery/*.md`, update that map and
  redeploy the function.

## Course accounts (sign up / sign in), Dec 12 2026

- The course forms now create a real account: first name, email, **password** (10+ chars), optional business and
  trade, consent box. They post to the edge function **`course-account`** (`verify_jwt` off; it checks the user JWT
  itself for `link`).
  - `signup`: saves/updates the subscriber (same CRM fields and Kit sync as `subscribe`), then
    `auth.admin.generateLink({type:'signup'})` creates an **unconfirmed** auth user with
    `app_metadata.account_type = 'student'`, and Resend sends "Confirm your email" with a link to
    `/mastery/account?token_hash=…&type=signup`. If the email already has an account, it sends a "you already have
    an account, sign in" email instead. The browser gets the same answer either way.
  - `reset`: emails a set-new-password link (`type=recovery`), same answer whether the account exists or not.
  - `link` (Bearer user JWT, **email must be confirmed**): links `subscribers.user_id` to the account (by user id,
    else by matching email) and returns the private progress token, so ticks and the certificate follow the account.
  - No email is ever sent to reserved test domains (example.com, .test, .invalid).
- **`/mastery/account`**: Sign in / Create account / Forgot password, and it handles the confirm and reset links.
  After the link is used it signs out every other session on that account.
- **Separation from The Office.** Students are never added to `ag_staff`, `ag_team_members` or `ag_client_users`,
  so RLS gives them nothing. If a student opens `/office`, they see "Your course is waiting" with a link to the course
  instead of an empty client portal. The nav shows **My Course** for students, **My Account** for clients and team,
  and on `/mastery` pages a signed-out visitor's **Sign in** goes to `/mastery/account`.
- `public.inquiries` was readable by any signed-in user; it is now staff-only (migration `course_student_accounts`,
  which also added `subscribers.user_id` and `account_created_at`).
- Older email-link subscribers keep working: their `?t=` link still opens their progress, and when they create an
  account with the same email and confirm it, the account picks up the same progress.
