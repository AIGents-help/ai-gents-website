# Office — Marketing queue

**The Office → Marketing** (staff only) is the AI Gents post queue.

- Campaign: **"They searched. You weren't there."** Realistic emergency moments where a customer picks whichever business has a correct listing. Direction doc lives in Claude Docs ("AI Gents marketing direction").
- Status flow (no approval step, Tony 2026-12-12): **Ready** (in the queue, cleared to post) → **Posted** (optional live link), or Remove/Skip what he doesn't like. Legacy `approved` rows display as Ready. Nothing is published automatically.
- Daily mix (Tony 2026-12-17): 2 Review Kick-Start posts + 1 other per day, each with `scheduled_for` (suggested time, randomized) and `slot` (review|other). Every post carries `ad_copy` jsonb (Meta primary text/headline/description/button, Google headlines/long headline/descriptions, UTM link). The tab shows "Post <day time>", a Today filter and a Copy ad copy button. Refill = scheduled task "AI Gents Daily Marketing Mix" (6:11 AM ET daily).
- Each card shows the asset (image or video), hook, caption (Copy button), channels, Download, and a status picker. **+ Add post** adds one as Ready.
- Overview shows a **Marketing queue** card with Ready / Approved counts against the target of 5 Ready.
- Assets for seeded posts live in `images/marketing/`.

## Data
- Table `public.ag_marketing_posts` (RLS `private.ag_is_staff()` for all operations). Unique on `title` so the refill agent can `on conflict do nothing`.
- `ag_marketing_touch` trigger keeps `updated_at` and stamps `posted_at`.
- `ag_marketing_notify` trigger (`private.ag_marketing_notify_staff`, security definer) posts one `ag_notifications` row per staff user, category `marketing`, when a post is inserted as Ready. The notifications category check now allows `marketing`.
- Migration applied 2026-12-10: `ag_marketing_queue`.

## Refill agent
A scheduled task tops the queue up to 5 Ready posts from the episode slate, generating stills in Higgsfield (about 2 credits each, with a per-run credit cap), and logs a heartbeat to `ag_agent_runs` as "AI Gents Queue Refill".

## Per-network posting (Dec 27 2026)
Each post card has **Post to each network**: Facebook, Instagram, TikTok, LinkedIn, Google Business and X.
- A checkbox per network, saved in `posted_on` (jsonb, network → timestamp). Ticking every network in the post's `channels` moves a Ready post to Posted.
- A caption sized for each network with its own Copy button. `captions` (jsonb, network → text) is written by the daily marketing task; when a network has no stored caption, the page builds one from the main caption (Instagram/TikTok say "link in bio", Google Business drops hashtags and emoji, X is cut to 280).
- Migration: `supabase/migrations/20261227050000_ag_marketing_per_network.sql` (applied).
