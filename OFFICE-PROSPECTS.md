# Office — Prospects (business prospect list)

**The Office → Prospects** (staff only) lists businesses worth reaching out to.

- **Enterprise side:** small and medium local businesses around Linwood / Delaware County, PA (and nearby Chester County, Main Line, Philadelphia, northern Delaware) whose public listings show a clear gap AI Gents fixes: missing or wrong hours, few or unanswered reviews, no website, inconsistent info across Google / Apple Maps / Bing / Yelp / Facebook.
- **Industrial side:** refineries, chemical plants and process sites in the PA / NJ / DE region, with a public reason to talk now (expansion, turnaround, new ops leadership, safety-related news).
- Each row: business, type, city, public phone/website, optional public contact and role, **Why now** (the signal found), **Pitch** (which AI Gents offer fits), and the source link.
- Status: New → Contacted → Talking → Won, or Not a fit. Filters: All, Enterprise, Industrial, New, Contacted, Talking. **+ Add prospect** adds one by hand.
- Overview shows a **Prospects to contact** card with the newest New rows.

## Data
- Table `public.ag_prospects` (RLS `private.ag_is_staff()` for all operations). Unique on `(business_name, city)` so repeat scans don't duplicate.
- `ag_prospects_notify` is a statement-level trigger: one `ag_notifications` row per staff user per scan insert (category `prospect`), listing the new names, instead of one per prospect.
- Migration applied 2026-12-12: `ag_prospects_scan` (also adds `prospect` to the notifications category check).

## Scan
A scheduled Claude task runs on the 1st and 15th of each month at 5:41 AM ET, researches public business info on the web, and inserts 8 to 15 new prospects with `source = 'scan'` (`on conflict do nothing`). It only uses public business information and never contacts anyone.
