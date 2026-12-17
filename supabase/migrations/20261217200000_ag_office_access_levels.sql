-- Office access levels, set by a full admin from Team & Access.
-- Levels: team (scoped team member), manager (whole Office incl. CRM, no Team & Access),
-- admin (everything incl. Team & Access), none (no Office access). The existing 'owner'
-- role counts as a full admin. At least one full admin must always remain.
-- No passwords, invitations or accounts are created here: the account must already exist.

create or replace function private.ag_is_office_admin()
returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.ag_staff s where s.user_id = auth.uid() and s.role in ('owner','admin'))
$$;

create or replace function public.ag_office_accounts()
returns table(user_id uuid, email text, last_sign_in_at timestamptz, staff_role text, team_role text, team_active boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
 if not private.ag_is_office_admin() then raise exception 'Only a full admin can view Office access' using errcode = '42501'; end if;
 return query
  select u.id, u.email::text, u.last_sign_in_at, s.role, t.role, t.active
  from auth.users u
  left join public.ag_staff s on s.user_id = u.id
  left join public.ag_team_members t on t.user_id = u.id
  where s.user_id is not null or t.user_id is not null
  order by case when s.role in ('owner','admin') then 0 when s.role is not null then 1 else 2 end, u.email;
end $$;

create or replace function public.ag_set_office_access(p_email text, p_level text)
returns text language plpgsql security definer set search_path = '' as $$
declare target uuid; confirmed timestamptz; cur_role text; other_admins int; mail text := lower(trim(coalesce(p_email,'')));
begin
 if not private.ag_is_office_admin() then raise exception 'Only a full admin can change Office access' using errcode = '42501'; end if;
 if p_level not in ('team','manager','admin','none') then raise exception 'Unknown access level'; end if;
 select u.id, u.email_confirmed_at into target, confirmed from auth.users u where lower(u.email) = mail limit 1;
 if target is null then raise exception 'No account uses that email yet. Add new people with the invite form below.'; end if;
 if confirmed is null then raise exception 'That account has not confirmed its email yet.'; end if;
 perform 1 from public.ag_staff where role in ('owner','admin') for update; -- serialize admin changes so two admins can't demote each other at once
 select role into cur_role from public.ag_staff where user_id = target;
 if cur_role in ('owner','admin') and p_level <> 'admin' then
  select count(*) into other_admins from public.ag_staff where role in ('owner','admin') and user_id <> target;
  if other_admins = 0 then raise exception 'At least one full admin must remain. Make someone else a full admin first.'; end if;
 end if;
 if p_level = 'admin' then
  if cur_role is distinct from 'owner' then
   insert into public.ag_staff(user_id, role) values (target, 'admin') on conflict (user_id) do update set role = 'admin';
  end if;
 elsif p_level = 'manager' then
  insert into public.ag_staff(user_id, role) values (target, 'manager') on conflict (user_id) do update set role = 'manager';
 else
  delete from public.ag_staff where user_id = target;
  if p_level = 'team' then
   insert into public.ag_team_members(user_id, email, role, active, invited_by) values (target, mail, 'employee', true, auth.uid())
   on conflict (user_id) do update set active = true;
  else
   update public.ag_team_members set active = false where user_id = target;
  end if;
 end if;
 return p_level;
end $$;

revoke all on function public.ag_office_accounts() from public, anon;
revoke all on function public.ag_set_office_access(text, text) from public, anon;
revoke all on function private.ag_is_office_admin() from public, anon;
grant execute on function public.ag_office_accounts() to authenticated;
grant execute on function public.ag_set_office_access(text, text) to authenticated;
grant execute on function private.ag_is_office_admin() to authenticated;
