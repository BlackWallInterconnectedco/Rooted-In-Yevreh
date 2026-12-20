-- Rehearse on the isolated database only. No production execution or automatic policy grants.
begin;
create table public.rooted_social_connections (
 owner_id uuid not null references auth.users(id) on delete cascade,
 provider text not null check(provider in ('facebook','instagram')),
 account_id text not null check(length(account_id) between 1 and 200),
 account_label text not null check(length(account_label) between 1 and 160),
 expires_at timestamptz not null,
 verified_at timestamptz not null default now(),
 sealed_token text not null check(length(sealed_token) between 20 and 50000),
 primary key(owner_id,provider)
);
alter table public.rooted_social_connections enable row level security;
revoke all on public.rooted_social_connections from public,anon,authenticated;
grant select(owner_id,provider,account_id,account_label,expires_at,verified_at),insert,update,delete on public.rooted_social_connections to authenticated;
create policy rooted_social_owner_only on public.rooted_social_connections for all to authenticated
 using(owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner'
 and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='admin'))
 with check(owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner'
 and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='admin'));
-- Ciphertext is deliberately not readable via ordinary SELECT. An eventual server-side publishing
-- capability must get a separate reviewed narrowly privileged vault read, not expose tokens to clients.
commit;
