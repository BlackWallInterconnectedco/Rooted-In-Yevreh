-- Rooted in Yevreh Preview Auth only. No public readership or physical deletes.
begin;
alter table public.studio_drafts
 add column revision integer not null default 1 check (revision > 0),
 add column archived_at timestamptz,
 add column published_at timestamptz,
 add constraint studio_blog_state check ((archived_at is null or published_at is null) and (kind='blog' or (archived_at is null and published_at is null)));
grant update(title,body,revision,archived_at,published_at) on public.studio_drafts to authenticated;
create policy studio_own_blog_draft_update on public.studio_drafts for update to authenticated
 using (
  author_id=(select auth.uid()) and kind='blog' and archived_at is null and published_at is null
  and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
    ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner')
      or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')))
 )
 with check (
  author_id=(select auth.uid()) and kind='blog'
  and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
    ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner')
      or (r.role='editor' and published_at is null and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')))
 );
-- Prevent clients bypassing the existing draft-only insert contract via the Data API.
revoke insert on public.studio_drafts from authenticated;
grant insert(kind,title,body,media_url) on public.studio_drafts to authenticated;
commit;
