-- Live voice for the Gent on aigents.help. Additive only. See GENT-VOICE.md.
--  * ag_gent_voice: one settings row. Voice starts off for the public; test_key opens it privately.
--  * ag_gent_voice_calls: one row per call, for the minute caps. A call counts as a full-length call until
--    the voice service reports its real length.
create table if not exists public.ag_gent_voice(
 id integer primary key default 1 check (id = 1),
 public_on boolean not null default false,
 test_key text not null default replace(gen_random_uuid()::text,'-','') check (test_key ~ '^[a-f0-9]{32}$'),
 monthly_minutes integer not null default 60 check (monthly_minutes between 0 and 5000),
 agent_id text,
 agent_hash text,
 updated_at timestamptz not null default now()
);
insert into public.ag_gent_voice(id) values (1) on conflict (id) do nothing;
create table if not exists public.ag_gent_voice_calls(
 id uuid primary key default gen_random_uuid(),
 ip_hash text not null,
 is_test boolean not null default false,
 conversation_id text unique,
 seconds integer check (seconds >= 0),
 created_at timestamptz not null default now()
);
create index if not exists ag_gent_voice_calls_recent_idx on public.ag_gent_voice_calls(created_at desc);
alter table public.ag_gent_voice enable row level security;
alter table public.ag_gent_voice_calls enable row level security;
revoke all on public.ag_gent_voice, public.ag_gent_voice_calls from anon, authenticated;
grant select, insert, update, delete on public.ag_gent_voice, public.ag_gent_voice_calls to service_role;

-- Checks every cap and books the call in one step, so two calls at once cannot both take the last minutes.
create or replace function public.ag_gent_voice_reserve(p_ip text, p_test boolean, p_max_seconds integer, p_ip_daily integer, p_site_daily integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_cap integer; v_used bigint; v_id uuid;
begin
 perform pg_advisory_xact_lock(hashtext('ag_gent_voice_reserve'));
 select monthly_minutes * 60 into v_cap from public.ag_gent_voice where id = 1;
 select coalesce(sum(coalesce(seconds, p_max_seconds)), 0) into v_used from public.ag_gent_voice_calls
  where created_at >= date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York';
 if v_used + p_max_seconds > coalesce(v_cap, 0) then return jsonb_build_object('blocked', 'month'); end if;
 if (select count(*) from public.ag_gent_voice_calls where ip_hash = p_ip and is_test = p_test and created_at > now() - interval '1 day') >= p_ip_daily then
  return jsonb_build_object('blocked', 'visitor'); end if;
 if not p_test and (select count(*) from public.ag_gent_voice_calls where not is_test and created_at > now() - interval '1 day') >= p_site_daily then
  return jsonb_build_object('blocked', 'day'); end if;
 insert into public.ag_gent_voice_calls(ip_hash, is_test) values (p_ip, p_test) returning id into v_id;
 return jsonb_build_object('id', v_id);
end $$;
revoke all on function public.ag_gent_voice_reserve(text, boolean, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.ag_gent_voice_reserve(text, boolean, integer, integer, integer) to service_role;
