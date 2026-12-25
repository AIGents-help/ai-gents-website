# Office — Events (networking & rapport feed)

**The Office → Events** (staff only) lists upcoming events worth attending to sell AI Gents or build rapport.

- **Enterprise side:** Delaware County / Main Line / Philadelphia business groups (chambers, BNI-style breakfasts, AI meetups for owners).
- **Industrial side:** plant, process-safety and automation groups (AIChE Delaware Valley Section, CCPS/GCPS, ISA, ASSP, AFPM).
- Each event has a side, a "why go" line, cost and a link. Status: Suggested → Maybe / Going → Attended, or Skipped.
- Filter by Enterprise, Industrial or Going. **Add to calendar** downloads an .ics file. **+ Add event** adds one by hand (saved as Going).
- Overview shows a **Networking Events to Attend** card for the next three weeks.

## Data
- Table `public.ag_events` (RLS: `private.ag_is_staff()` for select/insert/update/delete). Unique on `(title, starts_at)` so repeat scans don't duplicate.
- Trigger `ag_events_notify` (function `private.ag_events_notify_staff`, security definer) inserts one `ag_notifications` row per `ag_staff` user with category `event` on every new event. The notifications category check now allows `event`.
- Migrations applied 2026-12-10: `ag_events_networking_feed`, `ag_notifications_allow_event_category`.

## Scan (every two weeks)
A scheduled Claude task runs on the 1st and 15th of each month at 5:23 AM ET (the weekly Monday scan was replaced 2026-12-12), searches the web for events in the next 6 weeks, and inserts new ones with `source = 'scan'` (`on conflict do nothing`). New rows trigger the notification automatically.
