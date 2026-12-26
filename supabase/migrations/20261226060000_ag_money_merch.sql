-- Billing & Accounting and Merchandise. Additive only.
--  * ag_payments: money clients paid us outside the website checkout. Staff type these in.
--  * ag_expenses: what the business pays for, one time or repeating.
--  * ag_merch_moves: every time physical items come in or go out. Stock is the sum of these rows.
--  * ag_billable_items.reorder_at: warn when stock is at or under this number.
--  * ag_cost_settings.tax_percent: share of profit to set aside for taxes. Empty until somebody chooses one.
-- Nothing here charges, invoices or contacts anyone. Never card or bank numbers.
create table if not exists public.ag_payments(
 id uuid primary key default gen_random_uuid(),
 profile_key text check (profile_key is null or char_length(profile_key) between 3 and 200),
 payer text not null check (char_length(payer) between 1 and 200),
 amount_cents integer not null check (amount_cents between 1 and 100000000),
 paid_on date not null default current_date,
 what text not null default 'one_time' check (what in ('one_time','monthly','yearly','other')),
 for_month date check (for_month is null or extract(day from for_month) = 1),
 method text not null default 'other' check (method in ('cash','check','zelle','venmo','stripe','card','bank','other')),
 notes text check (notes is null or char_length(notes) <= 1000),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check ((what = 'monthly') = (for_month is not null)),
 constraint ag_payments_no_numbers_ck check (regexp_replace(payer || ' ' || coalesce(notes, ''), '[\s.-]', '', 'g') !~ '[0-9]{12,}')
);
create index if not exists ag_payments_profile_idx on public.ag_payments(profile_key);

create table if not exists public.ag_expenses(
 id uuid primary key default gen_random_uuid(),
 label text not null check (char_length(label) between 1 and 200),
 paid_to text check (paid_to is null or char_length(paid_to) <= 200),
 category text not null default 'other' check (category in ('software','domains','contractors','supplies','advertising','insurance','travel','fees','other')),
 amount_cents integer not null check (amount_cents between 1 and 100000000),
 repeats text not null default 'one_time' check (repeats in ('one_time','monthly','yearly')),
 starts_on date not null default current_date,
 ends_on date,
 profile_key text check (profile_key is null or char_length(profile_key) between 3 and 200),
 notes text check (notes is null or char_length(notes) <= 1000),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (ends_on is null or (ends_on >= starts_on and repeats <> 'one_time')),
 constraint ag_expenses_no_numbers_ck check (regexp_replace(label || ' ' || coalesce(paid_to, '') || ' ' || coalesce(notes, ''), '[\s.-]', '', 'g') !~ '[0-9]{12,}')
);

create table if not exists public.ag_merch_moves(
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references public.ag_billable_items(id) on delete restrict,
 kind text not null check (kind in ('bought','sold','used','count')),
 quantity integer not null check (quantity <> 0 and quantity between -1000000 and 1000000),
 total_cents integer check (total_cents is null or total_cents between 0 and 100000000),
 moved_on date not null default current_date,
 paid_on date,
 profile_key text check (profile_key is null or char_length(profile_key) between 3 and 200),
 who text check (who is null or char_length(who) <= 200),
 notes text check (notes is null or char_length(notes) <= 1000),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (case kind when 'bought' then quantity > 0 when 'count' then true else quantity < 0 end),
 check (case when kind in ('bought','sold') then total_cents is not null else total_cents is null end),
 check (paid_on is null or kind = 'sold')
);
create index if not exists ag_merch_moves_item_idx on public.ag_merch_moves(item_id);

alter table public.ag_payments enable row level security;
alter table public.ag_expenses enable row level security;
alter table public.ag_merch_moves enable row level security;
create policy "payments staff only" on public.ag_payments
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
create policy "expenses staff only" on public.ag_expenses
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
create policy "merch moves staff only" on public.ag_merch_moves
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_payments, public.ag_expenses, public.ag_merch_moves from anon;
grant select, insert, update, delete on public.ag_payments, public.ag_expenses, public.ag_merch_moves to authenticated;

alter table public.ag_billable_items add column if not exists reorder_at integer check (reorder_at is null or reorder_at between 0 and 1000000);
alter table public.ag_cost_settings add column if not exists tax_percent numeric(5,2) check (tax_percent is null or (tax_percent >= 0 and tax_percent <= 100));

comment on table public.ag_payments is 'Money received from clients, typed in by staff (js/office-money.js). Website checkout payments are read from ag_template_orders. Never card or bank numbers. Staff only.';
comment on table public.ag_expenses is 'What the business pays for. Repeating ones count once per month or year from starts_on to ends_on. Staff only.';
comment on table public.ag_merch_moves is 'Physical items in and out (js/office-merch.js). Stock = sum(quantity). bought = money out, sold with paid_on = money in, used = given or included with a service, count = correction. Staff only.';
