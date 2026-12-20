-- Isolated candidate; review existing policies and grants first. Do not execute against production.
begin;
grant update(title,body,revision,blog_layout,archived_at) on public.studio_drafts to authenticated;
-- The permissive rule enables private video edits, while the restrictive rule ensures an
-- existing broad policy cannot also permit a cross-author or published video mutation.
create policy studio_own_video_write on public.studio_drafts
 for update to authenticated
 using (author_id=(select auth.uid()) and kind='video' and archived_at is null and published_at is null and exists(
 select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 (r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' or
 r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support' and (select public.studio_managed_support()))))
 with check (author_id=(select auth.uid()) and kind='video' and published_at is null and exists(
 select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 (r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' or
 r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support' and (select public.studio_managed_support()))));
create policy studio_video_write_boundary on public.studio_drafts as restrictive
 for update to authenticated
 using (kind<>'video' or (author_id=(select auth.uid()) and archived_at is null and published_at is null and exists(
 select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 (r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' or
 r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support' and (select public.studio_managed_support())))))
 with check (kind<>'video' or (author_id=(select auth.uid()) and published_at is null and exists(
 select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 (r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' or
 r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support' and (select public.studio_managed_support())))));
-- Protect the immutable identity and revision even when a client attempts direct REST.
create function public.rooted_guard_video_draft_update() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if current_user='authenticated' and (old.kind='video' or new.kind='video') then
  if old.kind is distinct from new.kind or old.author_id is distinct from new.author_id or old.id is distinct from new.id
    or old.created_at is distinct from new.created_at or old.media_url is distinct from new.media_url
    or old.published_at is not null or new.published_at is not null or old.archived_at is not null
    or new.revision is distinct from old.revision+1 then
   raise exception 'Invalid private video draft revision or immutable field' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
revoke all on function public.rooted_guard_video_draft_update() from public,anon,authenticated;
create trigger rooted_guard_video_draft_update before update on public.studio_drafts
for each row execute function public.rooted_guard_video_draft_update();
commit;
