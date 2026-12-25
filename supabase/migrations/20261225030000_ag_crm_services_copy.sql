-- Run when the Services & billing list goes live: copy each client's ticked service-menu lines into
-- their service list (the old lines stay as they were). State starts as "not checked yet".
insert into public.ag_crm_features (profile_key, label, status, cost_cents, cost_period, charge, charge_cents, charge_period, billable_item_id, notes, source_value_item_id, sort_order, work_url)
select v.profile_key, v.label, 'unconfirmed', v.cost_cents, case when v.billing = 'monthly' then 'monthly' else 'one_time' end,
  'own', coalesce(v.charged_cents, v.value_cents, case when v.billing = 'monthly' then b.monthly_cents else b.price_cents end, 0) * greatest(coalesce(v.quantity, 1), 1),
  case when v.billing = 'monthly' then 'monthly' else 'one_time' end, v.billable_item_id, v.notes, v.id, coalesce(v.sort_order, 0),
  case when v.notes ~ '^[a-z0-9.-]+\.[a-z]{2,}$' then 'https://' || v.notes end
from public.ag_crm_value_items v left join public.ag_billable_items b on b.id = v.billable_item_id
where v.billable_item_id is not null
  and not exists (select 1 from public.ag_crm_features f where f.source_value_item_id = v.id);
