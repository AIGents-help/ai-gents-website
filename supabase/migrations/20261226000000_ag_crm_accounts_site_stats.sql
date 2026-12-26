-- Every CRM profile (clients and our own sites): the accounts we use to do the work, and the website's numbers.
-- Accounts hold links and who signs in, never passwords. The checks below refuse the common shapes of keys and passwords.
create or replace function private.ag_no_secrets(v text) returns boolean
language sql immutable set search_path to '' as $$
 select v is null or not (
  v ~ '(sk|rk|pk)_(live|test)_[A-Za-z0-9]' or v ~ 'whsec_[A-Za-z0-9]' or v ~ 'sb_secret_' or v ~ '\mre_[A-Za-z0-9]{8,}_?[A-Za-z0-9]{8,}' or v ~ 'eyJ[A-Za-z0-9_-]{15,}'
  or v ~ 'gh[pousr]_[A-Za-z0-9]{20,}' or v ~ 'github_pat_' or v ~ 'sk-[A-Za-z0-9_-]{16,}' or v ~ 'AKIA[0-9A-Z]{12,}' or v ~ '\mSK[0-9a-f]{32}\M' or v ~ 'xox[abps]-'
  or v ~* '\m(password|passcode|pwd|pass|recovery code|backup code|api key|secret key|secret|token)\s*[:=]\s*\S'
  or v ~ '([0-9][ -]?){13,}')
$$;
revoke all on function private.ag_no_secrets(text) from public, anon;
grant execute on function private.ag_no_secrets(text) to authenticated, service_role;

create table if not exists public.ag_crm_accounts(
 id uuid primary key default gen_random_uuid(),
 profile_key text not null check (char_length(profile_key) between 3 and 200),
 service text not null check (char_length(service) between 1 and 120),
 url text check (url is null or (char_length(url) <= 500 and url ~* '^https://[^/@[:space:]]+([/?#][^[:space:]]*)?$')),
 login text check (login is null or char_length(login) <= 200),
 owner text check (owner is null or char_length(owner) <= 200),
 access text check (access is null or char_length(access) <= 300),
 login_kept_url text check (login_kept_url is null or (char_length(login_kept_url) <= 500 and login_kept_url ~* '^(https|onepassword)://[^@[:space:]]+$')),
 needs text check (needs is null or char_length(needs) <= 300),
 notes text check (notes is null or char_length(notes) <= 600),
 sort_order integer not null default 100,
 created_by uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint ag_crm_accounts_no_secrets check (private.ag_no_secrets(service) and private.ag_no_secrets(login) and private.ag_no_secrets(owner) and private.ag_no_secrets(access) and private.ag_no_secrets(needs) and private.ag_no_secrets(notes)
  and (url is null or url !~* '[?&#](access_token|token|code|key|api_key|apikey|password|secret)=')
  and (login_kept_url is null or login_kept_url !~* '[?&#](access_token|token|code|key|api_key|apikey|password|secret)='))
);
create index if not exists ag_crm_accounts_profile_idx on public.ag_crm_accounts(profile_key);

create table if not exists public.ag_site_stats(
 id uuid primary key default gen_random_uuid(),
 profile_key text not null check (char_length(profile_key) between 3 and 200),
 metric text not null check (metric in ('visitors','requests','signups','sales','emails','search')),
 last_30 integer check (last_30 is null or last_30 >= 0),
 all_time integer check (all_time is null or all_time >= 0),
 note text check (note is null or char_length(note) <= 300),
 source text check (source is null or char_length(source) <= 120),
 missing text check (missing is null or char_length(missing) <= 300),
 as_of date not null default current_date,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 -- A number needs a source. No number needs a reason, so a gap never reads as a zero.
 check ((last_30 is not null and source is not null and missing is null) or (last_30 is null and all_time is null and missing is not null)),
 unique (profile_key, metric)
);

alter table public.ag_crm_accounts enable row level security;
alter table public.ag_site_stats enable row level security;
create policy "crm accounts staff only" on public.ag_crm_accounts for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
create policy "site stats staff only" on public.ag_site_stats for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_crm_accounts, public.ag_site_stats from anon;
grant select, insert, update, delete on public.ag_crm_accounts, public.ag_site_stats to authenticated;
