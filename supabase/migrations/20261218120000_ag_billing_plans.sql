-- Billing section for The Office: what each client is on (billing plans) plus manual invoice
-- records staff can edit, mark sent or paid, void and delete. Stripe-linked invoices stay
-- read-only from the browser; nothing here sends an invoice or charges anyone.
-- Also lets staff edit and delete website inquiries so every CRM record can be corrected.

create table if not exists public.ag_billing_plans(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.ag_clients(id) on delete cascade,
 project_id uuid references public.ag_projects(id) on delete set null,
 name text not null check (char_length(name) between 1 and 200),
 kind text not null default 'monthly' check (kind in ('one_time','monthly','quarterly','annual','milestone')),
 amount_cents bigint not null check (amount_cents >= 0),
 currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
 status text not null default 'draft' check (status in ('draft','active','paused','ended')),
 start_date date,
 next_bill_date date,
 end_date date,
 billing_contact text check (billing_contact is null or char_length(billing_contact) <= 200),
 billing_email text check (billing_email is null or char_length(billing_email) <= 320),
 payment_method text check (payment_method is null or payment_method in ('stripe','card','ach','check','cash','other')),
 notes text check (notes is null or char_length(notes) <= 2000),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists ag_billing_plans_client_idx on public.ag_billing_plans(client_id);
create index if not exists ag_billing_plans_project_idx on public.ag_billing_plans(project_id);

-- Same rule as invoices: a linked project must belong to the plan's client.
drop trigger if exists ag_billing_plan_project_guard on public.ag_billing_plans;
create trigger ag_billing_plan_project_guard before insert or update on public.ag_billing_plans
 for each row execute function private.ag_guard_invoice_project();

alter table public.ag_billing_plans enable row level security;
create policy "billing plans staff only" on public.ag_billing_plans
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_billing_plans from anon;
comment on table public.ag_billing_plans is 'Office Billing: what each client is billed (one-time, monthly, quarterly, annual, milestone). Staff only. Invoices can point at a plan via ag_invoices.plan_id.';

-- Manual invoice records: link to a plan, record payment.
alter table public.ag_invoices add column if not exists plan_id uuid references public.ag_billing_plans(id) on delete set null;
alter table public.ag_invoices add column if not exists paid_at date;
alter table public.ag_invoices add column if not exists payment_method text;
do $$ begin
 alter table public.ag_invoices add constraint ag_invoices_payment_method_check
  check (payment_method is null or payment_method in ('stripe','card','ach','check','cash','other'));
exception when duplicate_object then null; end $$;
create index if not exists ag_invoices_plan_idx on public.ag_invoices(plan_id);

-- Staff may edit and delete invoices that are not linked to Stripe, and may not link them here.
create policy "invoices staff manual update" on public.ag_invoices for update to authenticated
 using ((select private.ag_is_staff()) and external_stripe_invoice_id is null)
 with check ((select private.ag_is_staff()) and external_stripe_invoice_id is null and stripe_account_id is null
  and stripe_livemode is null and hosted_invoice_url is null and stripe_synced_at is null);
create policy "invoices staff manual delete" on public.ag_invoices for delete to authenticated
 using ((select private.ag_is_staff()) and external_stripe_invoice_id is null);

-- Website inquiries: staff can correct and remove them (they could only read before).
create policy "Office staff update inquiries" on public.inquiries for update to authenticated
 using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
create policy "Office staff delete inquiries" on public.inquiries for delete to authenticated
 using ((select private.ag_is_staff()));

-- Client's current website (most clients arrive with an existing site). Also used by the CRM
-- to match a client account with AI Checks and prospects for the same site.
alter table public.ag_clients add column if not exists website text;
do $$ begin
 alter table public.ag_clients add constraint ag_clients_website_check check (website is null or char_length(website) <= 300);
exception when duplicate_object then null; end $$;
