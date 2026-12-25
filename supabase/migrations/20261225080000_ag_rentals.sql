-- Tracking for the two rental lines, built on the CRM's own services and billing. Additive only.
--  * ag_lead_sites: Digital Properties, the lead sites AI Gents owns. Who rents one, and the rent, is a
--    service line on that contractor's profile (ag_crm_features.lead_site_id), so there is one set of numbers.
--    Leads are counted from public.inquiries by lead_source.
--  * ag_crm_features.template_key: which Off the Rack template a client uses.
--  * ag_template_orders: purchases of Off the Rack and Tailored through Stripe Checkout. Written only by the
--    template-checkout function; staff can read. Never card details.
create table if not exists public.ag_lead_sites(
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 1 and 120),
 domain text check (domain is null or domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'),
 trade text check (trade is null or char_length(trade) <= 160),
 area text check (area is null or char_length(area) <= 200),
 status text not null default 'building' check (status in ('building','live','paused')),
 domain_cost_cents integer check (domain_cost_cents is null or domain_cost_cents between 0 and 10000000),
 lead_source text not null check (char_length(lead_source) between 1 and 160),
 notes text check (notes is null or char_length(notes) <= 1000),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists ag_lead_sites_source_uq on public.ag_lead_sites(lower(lead_source));
alter table public.ag_lead_sites enable row level security;
create policy "lead sites staff only" on public.ag_lead_sites
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_lead_sites from anon;
comment on table public.ag_lead_sites is 'Digital Properties: lead sites AI Gents owns and rents to one contractor each. Staff only.';

alter table public.ag_crm_features
 add column if not exists lead_site_id uuid references public.ag_lead_sites(id) on delete set null,
 add column if not exists template_key text check (template_key is null or template_key ~ '^[a-z0-9-]{2,40}$');
-- One contractor per lead site at a time.
create unique index if not exists ag_crm_features_one_renter_uq on public.ag_crm_features(lead_site_id)
 where lead_site_id is not null and status <> 'stopped';

insert into public.ag_lead_sites(name, domain, trade, area, status, domain_cost_cents, lead_source, notes) values
 ('Stamp & Pour','stampandpour.com','Concrete, stamping and epoxy',null,'live',1190,'Stamp & Pour lead',null),
 ('Tap & Flame','tapandflame.com','Plumbing and heating','Delaware County, PA','live',1190,'Tap & Flame lead',null),
 ('Mow & Mulch','mowandmulch.com','Lawn care and landscaping','Delaware County, PA','live',1190,'Mow & Mulch lead',null),
 ('Brake & Tread','brakeandtread.com','Auto repair','Delaware County, PA','live',1190,'Brake & Tread lead',null)
on conflict do nothing;

-- Service menu: Tony's prices, Dec 25 2026. The Command Center is included.
insert into public.ag_billable_items(id, name, kind, billing, price_cents, monthly_cents, unit, min_quantity, fulfilled_by, active, group_name, description, sort_order) values
 ('0ff7e4ac-0000-4000-8000-000000000099','Off the Rack','service','monthly',null,9900,'flat',1,'ai_gents',true,'Websites, booking and payments',
  'A ready-made website and Command Center for their trade, with their name, logo, phone number and photos. No setup fee. Renews every month.',145),
 ('0ff7e4ac-0000-4000-8000-000000000299','Tailored','service','one_time',29900,9900,'flat',1,'ai_gents',true,'Websites, booking and payments',
  'An Off the Rack website and Command Center with their colors, wording and pages changed to fit. One setup fee, then renews every month.',147)
on conflict (id) do nothing;

insert into public.ag_service_steps(billable_item_id, sort_order, title, repeats, details)
select v.item::uuid, v.ord, v.title, v.rep, v.details from (values
 ('0ff7e4ac-0000-4000-8000-000000000099',1,'Collect their name, logo, phone, photos and web address','once','Email or call the client for everything the template needs. Done when it is all saved in their Documents or brand library.'),
 ('0ff7e4ac-0000-4000-8000-000000000099',2,'Put their details on the website template','once','Swap the sample business for theirs: name, logo, phone, photos, services and towns. No sample text or photos of the made-up business may be left. Done when every page reads as theirs.'),
 ('0ff7e4ac-0000-4000-8000-000000000099',3,'Set up their Command Center and sign-in','once','Give them their own Command Center with its own database and a sign-in for the owner. Done when a test request from the website shows up in it.'),
 ('0ff7e4ac-0000-4000-8000-000000000099',4,'Get their approval, connect the web address and launch','once','Send the preview, make small fixes, connect the web address and send one test request through the live form. Done when the client says yes and the test arrives.'),
 ('0ff7e4ac-0000-4000-8000-000000000099',5,'Check the website, its forms and the Command Center','monthly','Open the site on a phone, send a test request and see that it arrives in the Command Center.'),
 ('0ff7e4ac-0000-4000-8000-000000000299',1,'Collect their name, logo, phone, photos and web address','once','Email or call the client for everything the template needs. Done when it is all saved in their Documents or brand library.'),
 ('0ff7e4ac-0000-4000-8000-000000000299',2,'Agree the colors, wording and pages to change','once','Go through the template with them and write down each change they want. Done when they confirm the list.'),
 ('0ff7e4ac-0000-4000-8000-000000000299',3,'Make the changes and put their details in','once','Build their version of the template from the agreed list. No sample text or photos of the made-up business may be left. Done when every item on the list is in.'),
 ('0ff7e4ac-0000-4000-8000-000000000299',4,'Set up their Command Center and sign-in','once','Give them their own Command Center with its own database and a sign-in for the owner. Done when a test request from the website shows up in it.'),
 ('0ff7e4ac-0000-4000-8000-000000000299',5,'Get their approval, connect the web address and launch','once','Send the preview, make small fixes, connect the web address and send one test request through the live form. Done when the client says yes and the test arrives.'),
 ('0ff7e4ac-0000-4000-8000-000000000299',6,'Check the website, its forms and the Command Center','monthly','Open the site on a phone, send a test request and see that it arrives in the Command Center.')
) as v(item, ord, title, rep, details)
where not exists (select 1 from public.ag_service_steps s where s.billable_item_id = v.item::uuid);

create table if not exists public.ag_template_orders(
 id uuid primary key default gen_random_uuid(),
 session_id text not null unique check (session_id ~ '^cs_[A-Za-z0-9_]{6,200}$'),
 livemode boolean not null,
 plan text not null check (plan in ('off_the_rack','tailored')),
 template_key text not null check (template_key ~ '^[a-z0-9-]{2,40}$'),
 business text not null check (char_length(business) between 1 and 200),
 trade text check (trade is null or char_length(trade) <= 160),
 contact_name text check (contact_name is null or char_length(contact_name) <= 200),
 email text not null check (char_length(email) <= 320),
 phone text check (phone is null or char_length(phone) <= 40),
 setup_cents integer not null default 0 check (setup_cents >= 0),
 monthly_cents integer not null check (monthly_cents >= 0),
 paid_cents integer not null check (paid_cents >= 0),
 stripe_customer_id text,
 stripe_subscription_id text,
 subscription_status text not null default 'active',
 ends_at timestamptz,
 agreed_text text check (agreed_text is null or char_length(agreed_text) <= 1000),
 client_id uuid references public.ag_clients(id) on delete set null,
 feature_id uuid references public.ag_crm_features(id) on delete set null,
 mailed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists ag_template_orders_sub_idx on public.ag_template_orders(stripe_subscription_id);
alter table public.ag_template_orders enable row level security;
create policy "template orders staff read" on public.ag_template_orders
 for select to authenticated using ((select private.ag_is_staff()));
revoke all on public.ag_template_orders from anon, authenticated;
grant select on public.ag_template_orders to authenticated;
comment on table public.ag_template_orders is 'Off the Rack and Tailored purchases through Stripe Checkout. Written by the template-checkout function only. Staff read. Never card details.';

-- Records one paid checkout, once. A live sale also puts the buyer in the CRM as an active client with the
-- service, its charges and its tasks, all in one transaction. A test sale only leaves an order marked test.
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
  insert into public.ag_crm_features(profile_key, label, status, billable_item_id, template_key, charge, charge_cents, charge_period, monthly_charge_cents, cost_period, notes, sort_order)
  values (v_key, v_label, 'to_do', v_item, o.template_key, 'own', case when v_setup > 0 then v_setup else v_monthly end, case when v_setup > 0 then 'one_time' else 'monthly' end,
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
