-- Apply only in the isolated test project after reviewing the existing owner policies.
begin;
create table public.rooted_social_publications (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 provider text not null check(provider in ('facebook','instagram')),
 account_id text not null check(account_id ~ '^[0-9]{1,30}$'),
 digest text not null check(digest ~ '^[0-9a-f]{64}$'),
 state text not null check(state in ('reviewed','preparing','prepared','sending','submitted','uncertain','preparation_failed')),
 sealed_review text not null check(length(sealed_review) between 20 and 50000),
 expires_at timestamptz not null,
 provider_id text check(provider_id ~ '^[0-9]{1,35}(_[0-9]{1,35})?$'),
 last_check_at timestamptz,
 created_at timestamptz not null default now(),
 unique(owner_id,provider,digest)
);
alter table public.rooted_social_publications enable row level security;
revoke all on public.rooted_social_publications from public,anon,authenticated;
grant select,insert on public.rooted_social_publications to authenticated;
grant update(state,provider_id,last_check_at) on public.rooted_social_publications to authenticated;
create policy rooted_social_publication_owner_only on public.rooted_social_publications for all to authenticated
 using(owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner'
 and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='admin'))
 with check(owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner'
 and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='admin'));
commit;
