-- Client payment links. Additive only.
--  * ag_billing_links: one row per link staff make on a client's record. The amounts are fixed when the link is made.
--    Only the client-billing function writes here; staff can read. Never card or bank numbers.
--  * ag_payments.stripe_ref: marks a payment Stripe told us about, so it is recorded once.
-- Making a link contacts nobody and charges nobody. The client pays on Stripe's own page.
create table if not exists public.ag_billing_links(
 id uuid primary key default gen_random_uuid(),
 token text not null unique check (token ~ '^[a-f0-9]{32,64}$'),
 profile_key text not null check (char_length(profile_key) between 3 and 200),
 livemode boolean not null,
 bill_to text not null check (char_length(bill_to) between 1 and 200),
 email text check (email is null or char_length(email) <= 320),
 setup_cents integer not null default 0 check (setup_cents = 0 or setup_cents between 50 and 10000000),
 monthly_cents integer not null default 0 check (monthly_cents = 0 or monthly_cents between 50 and 10000000),
 starts_on date,
 status text not null default 'open' check (status in ('open','done','cancelled')),
 stripe_session_id text,
 stripe_customer_id text,
 stripe_subscription_id text,
 subscription_status text,
 completed_at timestamptz,
 created_by uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (setup_cents > 0 or monthly_cents > 0)
);
create unique index if not exists ag_billing_links_one_open_idx on public.ag_billing_links(profile_key, livemode) where status = 'open';
create index if not exists ag_billing_links_sub_idx on public.ag_billing_links(stripe_subscription_id);
alter table public.ag_billing_links enable row level security;
create policy "billing links staff read" on public.ag_billing_links
 for select to authenticated using ((select private.ag_is_staff()));
revoke all on public.ag_billing_links from anon, authenticated;
grant select on public.ag_billing_links to authenticated;
grant select, insert, update on public.ag_billing_links to service_role;
comment on table public.ag_billing_links is 'Payment links made on client records (supabase/functions/client-billing). Staff read only; the function writes.';

alter table public.ag_payments add column if not exists stripe_ref text unique check (stripe_ref is null or char_length(stripe_ref) <= 200);
