-- Services per client (applied Dec 25, 2026): a link to where the work is, a monthly fee beside a
-- one-time fee, a "not checked yet" state, and the old service-sheet line a row was copied from.
alter table public.ag_crm_features
  add column if not exists work_url text,
  add column if not exists monthly_charge_cents integer,
  add column if not exists source_value_item_id uuid references public.ag_crm_value_items(id) on delete set null;
alter table public.ag_crm_features drop constraint if exists ag_crm_features_work_url_ck;
alter table public.ag_crm_features add constraint ag_crm_features_work_url_ck
  check (work_url is null or work_url ~ '^(https://[^\s]+|/office[^\s]*)$');
alter table public.ag_crm_features drop constraint if exists ag_crm_features_monthly_charge_ck;
alter table public.ag_crm_features add constraint ag_crm_features_monthly_charge_ck
  check (monthly_charge_cents is null or monthly_charge_cents >= 0);
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid='public.ag_crm_features'::regclass and contype='c'
    and (pg_get_constraintdef(oid) ilike '%status%' or pg_get_constraintdef(oid) ilike '%charge_period%') and conname not like 'ag_crm_features_%_ck2'
  loop execute format('alter table public.ag_crm_features drop constraint %I', c); end loop;
end $$;
alter table public.ag_crm_features add constraint ag_crm_features_status_ck2
  check (status in ('live','in_progress','to_do','planned','stopped','unconfirmed'));
alter table public.ag_crm_features add constraint ag_crm_features_charge_period_ck2
  check (charge_period is null or charge_period in ('one_time','monthly','yearly'));
alter table public.ag_crm_features add constraint ag_crm_features_own_ck2
  check (charge <> 'own' or charge_cents is not null or monthly_charge_cents is not null);
create unique index if not exists ag_crm_features_source_uq on public.ag_crm_features(source_value_item_id) where source_value_item_id is not null;
