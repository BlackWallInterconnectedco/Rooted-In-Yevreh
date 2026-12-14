-- Install in the isolated test database first. Auth invites are separate operations.
begin;
create schema if not exists studio_private;
revoke all on schema studio_private from public;
create table if not exists studio_private.team_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 title text not null default '' check (char_length(title)<=80),
 department text not null default '' check (char_length(department)<=80),
 active boolean not null default true,
 last_changed_by uuid,
 updated_at timestamptz not null default now()
);
create table if not exists studio_private.team_audit (
 audit_id bigint generated always as identity primary key,
 actor_id uuid not null,
 target_id uuid not null,
 action text not null check (action in ('grant','update','revoke')),
 happened_at timestamptz not null default now()
);
alter table studio_private.team_members enable row level security;
alter table studio_private.team_audit enable row level security;
revoke all on studio_private.team_members,studio_private.team_audit from public,anon,authenticated;

create or replace function public.studio_managed_support()
returns boolean language sql stable security definer set search_path=''
as $func$
 select exists(select 1 from studio_private.team_members m join public.user_roles r on r.user_id=m.user_id
 where m.user_id=(select auth.uid()) and m.active and r.role='editor'
   and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support');
$func$;
revoke all on function public.studio_managed_support() from public,anon;
grant execute on function public.studio_managed_support() to authenticated;

create or replace function studio_private.assert_team_owner()
returns void language plpgsql stable security definer set search_path=''
as $func$
begin
 if (select auth.jwt()->'app_metadata'->>'rooted_admin_role') is distinct from 'owner' or
 not exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin') then
  raise exception 'Owner access required' using errcode='42501';
 end if;
end;
$func$;
revoke all on function studio_private.assert_team_owner() from public,anon,authenticated;

create or replace function public.studio_team_roster()
returns table(email text,title text,department text,active boolean)
language plpgsql stable security definer set search_path=''
as $func$
begin
 perform studio_private.assert_team_owner();
 return query select u.email::text,m.title,m.department,m.active
 from studio_private.team_members m join auth.users u on u.id=m.user_id
 order by lower(u.email) limit 100;
end;
$func$;
revoke all on function public.studio_team_roster() from public,anon;
grant execute on function public.studio_team_roster() to authenticated;

create or replace function public.studio_manage_team(p_action text,p_email text,p_title text,p_department text)
returns boolean language plpgsql security definer set search_path=''
as $func$
declare target uuid; flags jsonb;
begin
 perform studio_private.assert_team_owner();
 if p_action not in ('grant','update','revoke') or p_action is null
 or p_email is null or char_length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 or p_title is null or char_length(p_title)>80 or p_department is null or char_length(p_department)>80
 then raise exception 'Invalid team change' using errcode='22023';end if;
 select u.id,u.raw_app_meta_data into target,flags from auth.users u
 where lower(u.email)=lower(p_email) and u.email_confirmed_at is not null
   and coalesce(u.is_anonymous,false)=false limit 1 for update;
 if target is null or flags->>'rooted_admin_role' is distinct from 'support' or target=(select auth.uid())
 or exists(select 1 from public.user_roles r where r.user_id=target and r.role='admin') then
 return false;
 end if;
 if p_action='grant' then
  insert into public.user_roles(user_id,role) values(target,'editor') on conflict(user_id) do nothing;
  insert into studio_private.team_members(user_id,title,department,active,last_changed_by,updated_at)
  values(target,btrim(p_title),btrim(p_department),true,(select auth.uid()),now())
  on conflict(user_id) do update set title=excluded.title,department=excluded.department,
  active=true,last_changed_by=excluded.last_changed_by,updated_at=excluded.updated_at;
 elsif p_action='update' then
  update studio_private.team_members m set title=btrim(p_title),department=btrim(p_department),last_changed_by=(select auth.uid()),updated_at=now()
  where m.user_id=target;
  if not found then return false; end if;
 else
  update studio_private.team_members m set active=false,last_changed_by=(select auth.uid()),updated_at=now()
  where m.user_id=target;
  if not found then return false; end if;
  delete from public.user_roles r where r.user_id=target and r.role='editor';
 end if;
 insert into studio_private.team_audit(actor_id,target_id,action) values((select auth.uid()),target,p_action);
 return true;
end;
$func$;
revoke all on function public.studio_manage_team(text,text,text,text) from public,anon;
grant execute on function public.studio_manage_team(text,text,text,text) to authenticated;
commit;
