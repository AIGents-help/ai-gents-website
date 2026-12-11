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
3. If the visitor ticked consent (required on the form): Loops contact (userGroup `Course`, source `Online Business Mastery`) + event `course_signup` with trade, town, UTM. Build the email series in Loops as a Loop triggered by that event.
UTM params (`utm_source`, `utm_medium`, `utm_campaign`) and the first external referrer are captured per session and stored with the subscriber. Use e.g. `aigents.help/mastery?utm_source=facebook&utm_campaign=course-ad`.

## Data
- `public.subscribers`: consent_marketing / consent_text / consented_at, trade, town, lead_magnet, UTM fields, status (active, customer, unsubscribed, bounced), tags, notes. RLS: staff only (`private.ag_is_staff()`); no public insert (the function uses the service role).
- Trigger `subscribers_notify` posts an `ag_notifications` row (category `subscriber`) to every staff user.
- Migration applied 2026-12-11: `subscribers_crm_for_course_signups`.

## The Office → Subscribers
Staff-only list with search, status filter, status change (Customer / Unsubscribed) and CSV export. Overview shows a "Course sign-ups" card.
Unsubscribes made in Loops are not synced back yet; mark them here or export from Loops.
