-- Per-network tracking for the marketing queue.
-- posted_on: {"facebook":"2026-12-27T14:02:00Z", ...} = where Tony has posted it, and when.
-- captions:  {"facebook":"...","instagram":"...","tiktok":"...","linkedin":"...","gbp":"...","x":"..."} = caption sized for each network.
alter table public.ag_marketing_posts add column if not exists posted_on jsonb not null default '{}'::jsonb;
alter table public.ag_marketing_posts add column if not exists captions jsonb;
