-- Promotions: timed sale prices that start and end by themselves. Additive only.
--  * ag_promotions: what is on sale, the deal, when it runs and how many clients can have it. Staff only.
--  * ag_billable_items.on_website: services whose price is shown on the public site. Only these prices are ever public.
--  * ag_crm_features.promotion_id: the client bought at a promotion price. The amounts on that row are theirs to keep
--    after the promotion ends, and these rows are what a "first 10 clients" limit counts.
--  * ag_public_promotions(): what the website reads. The database clock decides what is on, so nothing has to run
--    at the start or end time.
-- The same rules in the browser: js/promo-price.js. tests/promotions.mjs checks that both give the same prices.
create table if not exists public.ag_promotions(
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 1 and 120),
 enabled boolean not null default false,
 all_services boolean not null default false,
 item_ids uuid[] not null default '{}',
 deal text not null check (deal in ('set_price','amount_off','percent_off')),
 value_cents integer check (value_cents is null or value_cents between 0 and 100000000),
 value_percent numeric(5,2) check (value_percent is null or (value_percent > 0 and value_percent <= 100)),
 applies_to text not null default 'once' check (applies_to in ('once','monthly','both')),
 starts_at timestamptz not null default now(),
 ends_at timestamptz,
 max_clients integer check (max_clients is null or max_clients between 1 and 100000),
 headline text check (headline is null or char_length(headline) <= 160),
 show_banner boolean not null default true,
 show_countdown boolean not null default true,
 show_spots boolean not null default true,
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (ends_at is null or ends_at > starts_at),
 check (case when deal = 'percent_off' then value_percent is not null else value_cents is not null end),
 check (deal <> 'set_price' or applies_to <> 'both'),
 check (all_services or cardinality(item_ids) > 0)
);
alter table public.ag_promotions enable row level security;
create policy "promotions staff only" on public.ag_promotions
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_promotions from anon;
grant select, insert, update, delete on public.ag_promotions to authenticated;
comment on table public.ag_promotions is 'Timed sale prices for services. Staff only; the website reads ag_public_promotions().';

alter table public.ag_billable_items add column if not exists on_website boolean not null default false;
update public.ag_billable_items set on_website = true where id in
 ('fd25ec63-91a4-4240-8e5a-c0c53529f642','0ff7e4ac-0000-4000-8000-000000000099','0ff7e4ac-0000-4000-8000-000000000299');

-- A promotion somebody bought under cannot be deleted, only ended.
alter table public.ag_crm_features add column if not exists promotion_id uuid references public.ag_promotions(id) on delete restrict;
create index if not exists ag_crm_features_promotion_idx on public.ag_crm_features(promotion_id) where promotion_id is not null;

create or replace function private.ag_sale_cents(regular integer, part text, p public.ag_promotions) returns integer
language sql immutable set search_path = '' as $$
 select case when regular is null or p.applies_to not in (part, 'both') then regular
  else least(regular, greatest(0, case p.deal when 'set_price' then p.value_cents when 'amount_off' then regular - p.value_cents
   else round(regular * (100 - p.value_percent) / 100)::integer end)) end
$$;

create or replace function public.ag_public_promotions() returns jsonb
language sql stable security definer set search_path = '' as $$
 with promo as (
  select p as r, p.id, p.name, p.headline, p.starts_at, p.ends_at, p.created_at, p.show_banner, p.show_countdown, p.show_spots,
   case when p.max_clients is not null then greatest(0, p.max_clients - (select count(distinct f.profile_key) from public.ag_crm_features f where f.promotion_id = p.id and f.status <> 'stopped'))::integer end as spots
  from public.ag_promotions p where p.enabled and (p.ends_at is null or p.ends_at > now())
 ), live as (select * from promo where starts_at <= now() and (spots is null or spots > 0)),
 offer as (
  select s.id as item, l.*, private.ag_sale_cents(s.price_cents, 'once', l.r) as once, private.ag_sale_cents(s.monthly_cents, 'monthly', l.r) as monthly
  from public.ag_billable_items s join live l on (l.r).all_services or s.id = any((l.r).item_ids) where s.active
 ), best as (
  -- One promotion per service, never added together: the one that costs least over a year.
  select distinct on (o.item) o.* from offer o join public.ag_billable_items s on s.id = o.item
  where coalesce(o.once, 0) < coalesce(s.price_cents, 0) or coalesce(o.monthly, 0) < coalesce(s.monthly_cents, 0)
  order by o.item, coalesce(o.once, 0)::bigint + 12 * coalesce(o.monthly, 0)::bigint, o.created_at, o.id
 ), banner as (select b.* from live b where b.show_banner and exists (select 1 from best where best.id = b.id) order by b.ends_at nulls last, b.created_at, b.id limit 1)
 select jsonb_build_object(
  'now', now(),
  'next_change', (select min(t) from (select starts_at as t from promo union all select ends_at from promo) x where t > now()),
  'items', coalesce((select jsonb_object_agg(s.id, jsonb_build_object('name', s.name, 'once', s.price_cents, 'monthly', s.monthly_cents,
    'sale', case when b.item is not null then jsonb_build_object('promotion', b.id, 'once', b.once, 'monthly', b.monthly, 'ends_at', b.ends_at, 'spots', case when b.show_spots then b.spots end) end))
   from public.ag_billable_items s left join best b on b.item = s.id where s.on_website and s.active), '{}'::jsonb),
  'banner', (select jsonb_build_object('promotion', b.id, 'text', coalesce(nullif(btrim(b.headline), ''), b.name), 'ends_at', b.ends_at, 'countdown', b.show_countdown, 'spots', case when b.show_spots then b.spots end) from banner b))
$$;
revoke all on function public.ag_public_promotions() from public;
grant execute on function public.ag_public_promotions() to anon, authenticated, service_role;

-- Online sales remember their promotion, so the client keeps the price and the spot is counted.
create or replace function public.ag_record_template_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
 o public.ag_template_orders; v_client uuid; v_feature uuid; v_item uuid; v_label text; v_key text;
 v_live boolean := (p->>'livemode')::boolean; v_setup integer := coalesce((p->>'setup_cents')::integer, 0); v_monthly integer := (p->>'monthly_cents')::integer;
begin
 insert into public.ag_template_orders(session_id, livemode, plan, template_key, business, trade, contact_name, email, phone, setup_cents, monthly_cents, paid_cents, stripe_customer_id, stripe_subscription_id, subscription_status, agreed_text)
 values (p->>'session_id', v_live, p->>'plan', p->>'template_key', p->>'business', nullif(p->>'trade',''), nullif(p->>'contact_name',''), lower(p->>'email'), nullif(p->>'phone',''),
  v_setup, v_monthly, (p->>'paid_cents')::integer, nullif(p->>'customer',''), nullif(p->>'subscription',''), coalesce(nullif(p->>'subscription_status',''),'active'), nullif(p->>'agreed_text',''))
 on conflict (session_id) do nothing returning * into o;
 if o.id is null then
  select * into o from public.ag_template_orders where session_id = p->>'session_id';
  return jsonb_build_object('created', false, 'order', to_jsonb(o));
 end if;
 if v_live then
  v_item := case when o.plan = 'tailored' then '0ff7e4ac-0000-4000-8000-000000000299' else '0ff7e4ac-0000-4000-8000-000000000099' end::uuid;
  v_label := case when o.plan = 'tailored' then 'Tailored' else 'Off the Rack' end;
  select id into v_client from public.ag_clients where lower(contact_email) = o.email order by (status = 'active') desc, created_at limit 1;
  if v_client is null then
   insert into public.ag_clients(company, contact_name, contact_email, phone, status) values (o.business, o.contact_name, o.email, o.phone, 'active') returning id into v_client;
  else
   update public.ag_clients set status = 'active' where id = v_client and status <> 'active';
  end if;
  v_key := 'ag_clients:' || v_client;
  insert into public.ag_crm_features(profile_key, label, status, billable_item_id, promotion_id, template_key, charge, charge_cents, charge_period, monthly_charge_cents, cost_period, notes, sort_order)
  values (v_key, v_label, 'to_do', v_item, (select pr.id from public.ag_promotions pr where pr.id::text = p->>'promotion'), o.template_key, 'own', case when v_setup > 0 then v_setup else v_monthly end, case when v_setup > 0 then 'one_time' else 'monthly' end,
   case when v_setup > 0 then v_monthly end, 'monthly', 'Bought on aigents.help through Stripe.',
   (select coalesce(max(sort_order), 0) + 1 from public.ag_crm_features where profile_key = v_key)) returning id into v_feature;
  insert into public.ag_client_checklist_items(client_id, feature_id, step_id, title, service, sort_order)
  select v_client, v_feature, s.id, s.title, v_label, (select coalesce(max(c.sort_order), 0) from public.ag_client_checklist_items c where c.client_id = v_client) + s.sort_order
  from public.ag_service_steps s where s.billable_item_id = v_item and s.repeats = 'once';
  insert into public.ag_crm_billing(profile_key, bill_to, contact_name, email, phone, pay_method, autopay, setup_paid_on, monthly_starts, stripe_customer_id)
  values (v_key, o.business, o.contact_name, o.email, o.phone, 'stripe_card', 'active', case when v_setup > 0 then (now() at time zone 'America/New_York')::date end, (now() at time zone 'America/New_York')::date,
   case when o.stripe_customer_id ~ '^cus_[A-Za-z0-9]{6,60}$' then o.stripe_customer_id end)
  on conflict (profile_key) do update set stripe_customer_id = coalesce(public.ag_crm_billing.stripe_customer_id, excluded.stripe_customer_id), updated_at = now();
  update public.ag_template_orders set client_id = v_client, feature_id = v_feature where id = o.id returning * into o;
 end if;
 return jsonb_build_object('created', true, 'order', to_jsonb(o));
end $$;
revoke all on function public.ag_record_template_sale(jsonb) from public, anon, authenticated;
grant execute on function public.ag_record_template_sale(jsonb) to service_role;
