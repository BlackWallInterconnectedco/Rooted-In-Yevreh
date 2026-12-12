-- Candidate only: review and test in isolated database before production migration.
-- Existing user_roles is the revocable authorization source. No new accounts are seeded.
begin;

create table public.user_roles (user_id uuid primary key references auth.users(id) on delete cascade, role text not null check(role in ('admin','editor')));
create table public.appointments (id uuid primary key default gen_random_uuid(),name text,email text,purpose text,requested_date date,requested_time time,timezone text,status text,created_at timestamptz not null default now());
create table public.contact_messages (id uuid primary key default gen_random_uuid(),name text,email text,message text,status text,created_at timestamptz not null default now());
create table public.subscribers (id uuid primary key default gen_random_uuid(),email text,status text,consent_at timestamptz,created_at timestamptz not null default now());
alter table public.user_roles enable row level security;
alter table public.appointments enable row level security;
alter table public.contact_messages enable row level security;
alter table public.subscribers enable row level security;
revoke all on public.user_roles,public.appointments,public.contact_messages,public.subscribers from public,anon,authenticated;
create policy preview_user_own_role on public.user_roles for select to authenticated using (user_id=(select auth.uid()));

grant select on public.user_roles to authenticated;
grant select on public.appointments,public.contact_messages,public.subscribers to authenticated;
create policy studio_owner_read_appointments on public.appointments for select to authenticated using (
 (select auth.jwt()->'app_metadata'->>'rooted_admin_role') = 'owner'
 and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));
create policy studio_owner_read_messages on public.contact_messages for select to authenticated using (
 (select auth.jwt()->'app_metadata'->>'rooted_admin_role') = 'owner'
 and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));
create policy studio_owner_read_subscribers on public.subscribers for select to authenticated using (
 (select auth.jwt()->'app_metadata'->>'rooted_admin_role') = 'owner'
 and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));
-- A separate private draft workspace preserves the existing published-content tables.
create table public.studio_drafts (
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('blog','video','podcast','profile')),
 title text not null check(char_length(title) between 1 and 120),
 body text not null check(char_length(body) between 1 and 10000),
 media_url text check(media_url is null or (char_length(media_url)<=2048 and media_url ~ '^https://')),
 created_at timestamptz not null default now()
);
alter table public.studio_drafts enable row level security;
revoke all on public.studio_drafts from public,anon,authenticated;
grant select,insert on public.studio_drafts to authenticated;
create policy studio_draft_read on public.studio_drafts for select to authenticated using (
 author_id=(select auth.uid()) and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner') or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support'))));
create policy studio_draft_insert on public.studio_drafts for insert to authenticated with check (
 author_id=(select auth.uid()) and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner') or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support'))));
commit;
