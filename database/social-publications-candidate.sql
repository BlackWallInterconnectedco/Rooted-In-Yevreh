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
-- Enforce a forward-only receipt state machine even for authenticated direct REST calls.
create policy rooted_social_publication_initial_state on public.rooted_social_publications as restrictive
 for insert to authenticated with check(state='reviewed' and provider_id is null and last_check_at is null);
create function public.rooted_guard_social_publication_transition() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if current_user='authenticated' then
  if old.state='reviewed' and new.state in ('preparing','sending') and new.provider_id is null then return new;
  elsif old.state='preparing' and ((new.state='prepared' and new.provider_id is not null) or (new.state='preparation_failed' and new.provider_id is null)) then return new;
  elsif old.state='prepared' and new.state in ('prepared','sending','uncertain') and new.provider_id is not distinct from old.provider_id then return new;
  elsif old.state='sending' and ((new.state='submitted' and new.provider_id is not null) or (new.state='uncertain' and new.provider_id is not distinct from old.provider_id)) then return new;
  end if;
  raise exception 'Invalid publication state transition' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function public.rooted_guard_social_publication_transition() from public,anon,authenticated;
create trigger rooted_guard_social_publication_transition before update on public.rooted_social_publications
for each row execute function public.rooted_guard_social_publication_transition();
commit;
