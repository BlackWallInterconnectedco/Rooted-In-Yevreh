-- Isolated preview only: adapt the existing preview schema to video lifecycle.
begin;
alter table public.studio_drafts drop constraint studio_blog_state;
alter table public.studio_drafts add constraint studio_blog_state check (
 (archived_at is null or published_at is null)
 and (kind='blog' or (kind='video' and published_at is null)
      or (archived_at is null and published_at is null))
);
grant insert(id) on public.studio_drafts to authenticated;
-- The older preview baseline permits support based on role alone. Require
-- active managed membership for video-specific reads and inserts as well.
create policy studio_video_read_boundary on public.studio_drafts as restrictive
 for select to authenticated using (kind<>'video' or (
 author_id=(select auth.uid()) and exists(select 1 from public.user_roles r
 where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner')
 or (r.role='editor' and (select public.studio_managed_support()))))));
create policy studio_video_insert_boundary on public.studio_drafts as restrictive
 for insert to authenticated with check (kind<>'video' or (
 author_id=(select auth.uid()) and exists(select 1 from public.user_roles r
 where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner')
 or (r.role='editor' and (select public.studio_managed_support()))))));
commit;
