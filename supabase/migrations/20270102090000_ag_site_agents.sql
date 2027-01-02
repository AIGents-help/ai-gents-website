-- AI Front Desk: a website chat agent per client, managed from the client's record in The Office. Additive only.
--  * ag_site_agents: one row per client. Staff write it. site_key is public (it sits in the client's web page);
--    preview_key opens the private preview, which works while the agent is off.
--  * ag_site_agent_chats: one row per visitor conversation, with the details they left. Only the function writes.
--  * ag_site_agent_events: one row per message, for the usage caps and the monthly cost.
-- An agent starts off. Nothing shows on a client's site until it is on AND the line of code is on that site.
create table if not exists public.ag_site_agents(
 id uuid primary key default gen_random_uuid(),
 profile_key text not null unique check (char_length(profile_key) between 3 and 200),
 site_key text not null unique default replace(gen_random_uuid()::text,'-','') check (site_key ~ '^[a-f0-9]{32}$'),
 preview_key text not null unique default replace(gen_random_uuid()::text,'-','') check (preview_key ~ '^[a-f0-9]{32}$'),
 enabled boolean not null default false,
 business_name text not null check (char_length(business_name) between 1 and 120),
 site_hosts text[] not null default '{}' check (cardinality(site_hosts) <= 10),
 alert_email text check (alert_email is null or char_length(alert_email) <= 320),
 phone text check (phone is null or char_length(phone) <= 40),
 services text check (services is null or char_length(services) <= 3000),
 towns text check (towns is null or char_length(towns) <= 2000),
 hours text check (hours is null or char_length(hours) <= 1000),
 answers text check (answers is null or char_length(answers) <= 8000),
 never_say text check (never_say is null or char_length(never_say) <= 3000),
 greeting text check (greeting is null or char_length(greeting) <= 300),
 suggestions text[] not null default '{}' check (cardinality(suggestions) <= 4),
 accent text not null default '#c8a96e' check (accent ~ '^#[0-9a-f]{6}$'),
 monthly_cap_cents integer not null default 500 check (monthly_cap_cents between 100 and 10000),
 cap_alerted_month text,
 updated_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.ag_site_agent_chats(
 id uuid primary key default gen_random_uuid(),
 agent_id uuid not null references public.ag_site_agents(id) on delete cascade,
 session_id text not null check (session_id ~ '^[a-f0-9]{32}$'),
 is_test boolean not null default false,
 messages jsonb not null default '[]'::jsonb,
 page text check (page is null or char_length(page) <= 300),
 lead_name text, lead_phone text, lead_email text, lead_town text, lead_need text,
 lead_at timestamptz,
 lead_emailed boolean,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (agent_id, session_id)
);
create index if not exists ag_site_agent_chats_recent_idx on public.ag_site_agent_chats(agent_id, updated_at desc);
create table if not exists public.ag_site_agent_events(
 id bigint generated always as identity primary key,
 agent_id uuid not null references public.ag_site_agents(id) on delete cascade,
 ip_hash text not null,
 kind text not null check (kind in ('msg','lead')),
 input_tokens integer not null default 0,
 output_tokens integer not null default 0,
 cost_usd numeric(12,6) not null default 0,
 created_at timestamptz not null default now()
);
create index if not exists ag_site_agent_events_agent_idx on public.ag_site_agent_events(agent_id, created_at desc);

alter table public.ag_site_agents enable row level security;
alter table public.ag_site_agent_chats enable row level security;
alter table public.ag_site_agent_events enable row level security;
create policy "site agents staff only" on public.ag_site_agents for all to authenticated
 using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
create policy "site agent chats staff read" on public.ag_site_agent_chats for select to authenticated using ((select private.ag_is_staff()));
create policy "site agent events staff read" on public.ag_site_agent_events for select to authenticated using ((select private.ag_is_staff()));
revoke all on public.ag_site_agents, public.ag_site_agent_chats, public.ag_site_agent_events from anon, authenticated;
grant select, insert, update on public.ag_site_agents to authenticated;
grant select on public.ag_site_agent_chats, public.ag_site_agent_events to authenticated;
grant select, insert, update, delete on public.ag_site_agents, public.ag_site_agent_chats, public.ag_site_agent_events to service_role;

-- Everything the caps and The Office need, counted in the database. Runs as the caller, so the policies above apply.
-- Months are Eastern time, like the rest of The Office. Test chats cost money too, so they count toward the cap.
create or replace function public.ag_site_agent_usage(p_agent uuid, p_ip text default null)
returns table(month_usd numeric, day_usd numeric, ip_minute bigint, ip_day bigint, ip_leads bigint, month_chats bigint, month_leads bigint)
language sql stable security invoker set search_path = '' as $$
 with m as (select date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York' as start)
 select coalesce(sum(e.cost_usd) filter (where e.created_at >= m.start), 0),
  coalesce(sum(e.cost_usd) filter (where e.created_at > now() - interval '1 day'), 0),
  count(*) filter (where e.kind = 'msg' and e.ip_hash = p_ip and e.created_at > now() - interval '1 minute'),
  count(*) filter (where e.kind = 'msg' and e.ip_hash = p_ip and e.created_at > now() - interval '1 day'),
  count(*) filter (where e.kind = 'lead' and e.ip_hash = p_ip and e.created_at > now() - interval '1 day'),
  (select count(*) from public.ag_site_agent_chats c where c.agent_id = p_agent and not c.is_test and c.created_at >= m.start),
  (select count(*) from public.ag_site_agent_chats c where c.agent_id = p_agent and not c.is_test and c.lead_at >= m.start)
 from m left join public.ag_site_agent_events e on e.agent_id = p_agent and e.created_at >= least(m.start, now() - interval '1 day')
 group by m.start
$$;
revoke all on function public.ag_site_agent_usage(uuid, text) from public, anon;
grant execute on function public.ag_site_agent_usage(uuid, text) to authenticated, service_role;
