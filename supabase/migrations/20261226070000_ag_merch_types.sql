-- Merchandise in three groups: our own branded merch, stocked items we sell, and items customized for a client.
--  * ag_billable_items.merch_type: which group a physical item is in. Empty for services.
--  * ag_merch_moves.order_id: a made-to-order job is two rows, what it cost us and what we charged, sharing one id.
-- New items start without a price and off the Service menu. Additive only.
alter table public.ag_billable_items add column if not exists merch_type text check (merch_type is null or merch_type in ('own','stock','custom'));
alter table public.ag_merch_moves add column if not exists order_id uuid;
alter table public.ag_merch_moves drop constraint if exists ag_merch_moves_order_ck;
alter table public.ag_merch_moves add constraint ag_merch_moves_order_ck check (order_id is null or kind in ('bought','sold'));
create index if not exists ag_merch_moves_order_idx on public.ag_merch_moves(order_id) where order_id is not null;

update public.ag_billable_items set merch_type = case when name in ('3D-printed QR code sign','Keychains','Yard signs','QR counter or window card') then 'custom' else 'stock' end
 where kind = 'product' and merch_type is null;
insert into public.ag_billable_items(name, description, kind, merch_type, billing, group_name, unit, sort_order, active)
select v.name, v.description, 'product', v.merch_type, 'one_time', 'Physical and outside items', 'each', v.sort_order, false
 from (values
  ('Google review cards', 'Ready-made cards customers tap or scan to leave a Google review.', 'stock', 435),
  ('Business cards', 'Business cards printed with the client''s logo and details.', 'custom', 470),
  ('Apparel', 'Shirts, hats and other clothing with the client''s logo.', 'custom', 480),
  ('3D-printed items', 'Custom objects printed in-house for the client.', 'custom', 490)
 ) v(name, description, merch_type, sort_order)
 where not exists (select 1 from public.ag_billable_items i where lower(i.name) = lower(v.name));
