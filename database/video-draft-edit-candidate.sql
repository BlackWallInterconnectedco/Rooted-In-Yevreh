-- Candidate for an isolated disposable database only. Do not apply to production.
-- Verify the pre-existing SELECT policy, role membership, revision, media_url, and archive columns before applying.
begin;
grant update(title,body,revision,blog_layout) on public.studio_drafts to authenticated;
create policy studio_own_video_write on public.studio_drafts
 for update to authenticated
 using (author_id=(select auth.uid()) and kind='video' and archived_at is null and exists(
 select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 (r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' or
 r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')))
 with check (author_id=(select auth.uid()) and kind='video' and archived_at is null and exists(
 select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 (r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' or
 r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')));
commit;
