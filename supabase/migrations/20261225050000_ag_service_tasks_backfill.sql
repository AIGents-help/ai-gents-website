-- Run when service-linked tasks go live: give each client's ticked services their one-time steps
-- (War Ready and DiAntonio today). Nothing is marked finished. Skips services that already have
-- tasks, services already confirmed Live, and services where the client already has a typed-in list under the same service name.
insert into public.ag_client_checklist_items (client_id, feature_id, step_id, title, service, sort_order)
select substring(f.profile_key from 12)::uuid, f.id, s.id, s.title, f.label,
  coalesce((select max(sort_order) from public.ag_client_checklist_items x where x.client_id = substring(f.profile_key from 12)::uuid), 0)
   + row_number() over (partition by f.profile_key order by f.sort_order, s.sort_order)
from public.ag_crm_features f
join public.ag_service_steps s on s.billable_item_id = f.billable_item_id and s.repeats = 'once'
join public.ag_billable_items b on b.id = f.billable_item_id
where f.profile_key like 'ag_clients:%' and f.status not in ('stopped', 'live')
  and not exists (select 1 from public.ag_client_checklist_items i where i.feature_id = f.id)
  and not exists (select 1 from public.ag_client_checklist_items i where i.client_id = substring(f.profile_key from 12)::uuid and i.feature_id is null
    and lower(i.service) in (lower(f.label), lower(b.name)))
on conflict do nothing;
