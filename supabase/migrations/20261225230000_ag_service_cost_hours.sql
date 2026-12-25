-- Our cost = our hours x one hourly wage + what we pay others. cost_cents stays the one-time outside
-- cost (per item for per-item services); the new columns hold the monthly outside cost and the hours.
alter table public.ag_billable_items
 add column if not exists cost_monthly_cents integer check (cost_monthly_cents is null or cost_monthly_cents between 0 and 100000000),
 add column if not exists cost_hours numeric(7,2) check (cost_hours is null or cost_hours between 0 and 10000),
 add column if not exists cost_hours_monthly numeric(7,2) check (cost_hours_monthly is null or cost_hours_monthly between 0 and 10000),
 add column if not exists cost_note text check (cost_note is null or char_length(cost_note) <= 600);
-- On a client: blank follows the service menu, a number is this client's own hours.
alter table public.ag_crm_features
 add column if not exists cost_hours numeric(7,2) check (cost_hours is null or cost_hours between 0 and 10000),
 add column if not exists cost_hours_monthly numeric(7,2) check (cost_hours_monthly is null or cost_hours_monthly between 0 and 10000);
-- The one hourly wage every cost uses. One row, staff only.
create table if not exists public.ag_cost_settings(
 id text primary key default 'main' check (id = 'main'),
 hourly_wage_cents integer not null default 4500 check (hourly_wage_cents between 0 and 1000000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.ag_cost_settings enable row level security;
create policy "cost settings staff only" on public.ag_cost_settings
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_cost_settings from anon;
grant select, insert, update on public.ag_cost_settings to authenticated;
insert into public.ag_cost_settings(id) values ('main') on conflict do nothing;
-- The starting hours and outside costs (estimates, Dec 25 2026) were filled in once, as data.
