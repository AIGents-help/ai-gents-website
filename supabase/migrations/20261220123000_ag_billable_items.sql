-- AI Gents price list: services and physical products (3D-printed QR codes, keychains, yard
-- signs...) with a price, what they cost us, and who fulfils them: AI Gents, an outside vendor,
-- or AlongSide later. Value sheets draw from it. Staff only. Additive only; null = not set yet.
create table if not exists public.ag_billable_items(
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 1 and 200),
 kind text not null default 'service' check (kind in ('service','product')),
 billing text not null default 'one_time' check (billing in ('one_time','monthly')),
 price_cents integer check (price_cents is null or price_cents between 0 and 100000000),
 cost_cents integer check (cost_cents is null or cost_cents between 0 and 100000000),
 fulfilled_by text not null default 'ai_gents' check (fulfilled_by in ('ai_gents','vendor','alongside')),
 supplier text check (supplier is null or char_length(supplier) <= 200),
 notes text check (notes is null or char_length(notes) <= 1000),
 active boolean not null default true,
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.ag_billable_items enable row level security;
create policy "billable items staff only" on public.ag_billable_items
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_billable_items from anon;

alter table public.ag_crm_value_items add column if not exists cost_cents integer check (cost_cents is null or cost_cents between 0 and 100000000);
alter table public.ag_crm_value_items add column if not exists billable_item_id uuid references public.ag_billable_items(id) on delete set null;
-- Starting rows (prices left blank unless Tony set one) were inserted once on 2026-12-20.
