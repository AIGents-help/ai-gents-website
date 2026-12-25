-- Special case pricing per client (Dec 25, 2026). A service from the service menu bills its current
-- standard price unless special_case is ticked; then the price typed on that client's row is used.
alter table public.ag_crm_features add column if not exists special_case boolean not null default false;
-- Anyone already at a different amount keeps it, marked as a special case. No amount changes here.
update public.ag_crm_features f set special_case = true
from public.ag_billable_items b
where b.id = f.billable_item_id and (b.price_cents is not null or b.monthly_cents is not null)
  and (f.charge <> 'own'
    or f.charge_cents is distinct from case when b.price_cents is not null then b.price_cents * greatest(coalesce(b.min_quantity, 1), 1) else b.monthly_cents end
    or f.charge_period is distinct from case when b.price_cents is not null then 'one_time' else 'monthly' end
    or f.monthly_charge_cents is distinct from case when b.price_cents is not null then b.monthly_cents end);
