-- Assign an employee/contractor to a whole client account.
-- Covers every current and future project of that client; project-level grants keep working.
create table if not exists public.ag_team_client_assignments(
 user_id uuid not null references public.ag_team_members(user_id) on delete cascade,
 client_id uuid not null references public.ag_clients(id) on delete cascade,
 access_level text not null check (access_level in ('read','write')),
 assigned_by uuid,
 created_at timestamptz not null default now(),
 primary key (user_id, client_id)
);
create index if not exists ag_team_client_assignments_client_idx on public.ag_team_client_assignments(client_id);
alter table public.ag_team_client_assignments enable row level security;
-- Reads: staff see all, a team member sees their own rows. Writes only through ag-manage-access (service role).
create policy "staff or self read client account assignments" on public.ag_team_client_assignments
 for select to authenticated using ((select private.ag_is_staff()) or user_id=(select auth.uid()));
revoke insert, update, delete on public.ag_team_client_assignments from anon, authenticated;

-- Project access = project grant OR account grant for the project's client (write needs a write grant on either).
create or replace function private.ag_team_can_project(p_id uuid, p_write boolean default false)
 returns boolean language sql stable security definer set search_path to ''
as $function$
select auth.uid() is not null and exists (
 select 1 from public.ag_team_members m
 where m.user_id=auth.uid() and m.active and (
  exists (select 1 from public.ag_team_assignments a
          where a.user_id=m.user_id and a.project_id=p_id and (not p_write or a.access_level='write'))
  or exists (select 1 from public.ag_team_client_assignments c
             join public.ag_projects p on p.client_id=c.client_id
             where c.user_id=m.user_id and p.id=p_id and (not p_write or c.access_level='write'))
 )
)
$function$;

-- Message notifications reach project assignees and account assignees once each.
create or replace function private.ag_notify_assigned_team_messages()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
 if new.internal_only then return new; end if;
 insert into public.ag_notifications(user_id,project_id,category,title,detail)
 select x.user_id,new.project_id,'message','New project message','A project conversation has a new message'
 from (
  select a.user_id from public.ag_team_assignments a where a.project_id=new.project_id
  union
  select c.user_id from public.ag_team_client_assignments c
   join public.ag_projects p on p.client_id=c.client_id where p.id=new.project_id
 ) x
 join public.ag_team_members m on m.user_id=x.user_id
 where m.active and x.user_id is distinct from new.sender_id;
 return new;
end $function$;
