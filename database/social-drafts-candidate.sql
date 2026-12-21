-- Apply to isolated preview only; production release requires review.
begin;
create table public.rooted_social_drafts (
 id uuid primary key,
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 plan jsonb not null check(jsonb_typeof(plan)='object' and octet_length(plan::text)<=48000),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 archived_at timestamptz,
 check ((plan->>'asset') is null or ((plan->>'asset') like owner_id::text||'/%' and (plan->>'asset') ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm)$'))
);
create index rooted_social_drafts_owner_idx on public.rooted_social_drafts(owner_id,updated_at desc) where archived_at is null;
alter table public.rooted_social_drafts enable row level security;
revoke all on public.rooted_social_drafts from public,anon,authenticated;
grant select on public.rooted_social_drafts to authenticated;
grant insert(id,plan) on public.rooted_social_drafts to authenticated;
grant update(plan,revision,archived_at) on public.rooted_social_drafts to authenticated;
create policy rooted_social_owner on public.rooted_social_drafts for all to authenticated
 using(owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'))
 with check(owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));
create function public.rooted_social_draft_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.archived_at is not null or new.revision is distinct from old.revision+1 or (new.archived_at is not null and new.plan is distinct from old.plan) then
  raise exception 'Invalid private social draft revision' using errcode='42501';
 end if;
 new.updated_at=now();
 return new;
end $$;
revoke all on function public.rooted_social_draft_revision() from public,anon,authenticated;
create trigger rooted_social_draft_revision before update on public.rooted_social_drafts for each row execute function public.rooted_social_draft_revision();
commit;
