-- Apply ONLY to Rooted in Yevreh Preview Auth.
begin;
alter table public.studio_drafts add column blog_layout jsonb not null default '{"font":"classic","color":"navy","blocks":[]}'::jsonb,
 add constraint studio_blog_layout_bounded check(jsonb_typeof(blog_layout)='object' and pg_column_size(blog_layout)<=33000);
grant insert(blog_layout),update(blog_layout) on public.studio_drafts to authenticated;

create table public.studio_blog_preview_posts(
 id uuid primary key,
 title text not null check(char_length(title) between 1 and 120),
 body text not null check(char_length(body) between 1 and 10000),
 blog_layout jsonb not null,
 published_at timestamptz not null
);
alter table public.studio_blog_preview_posts enable row level security;
revoke all on public.studio_blog_preview_posts from public,anon,authenticated;
grant select on public.studio_blog_preview_posts to anon,authenticated;
create policy protected_site_preview_reader on public.studio_blog_preview_posts for select to anon,authenticated using (true);
create schema if not exists studio_private;
revoke all on schema studio_private from public,anon,authenticated;
create function studio_private.project_isolated_blog() returns trigger
 language plpgsql security definer set search_path='' as $$
 begin
  if new.kind<>'blog' or old.archived_at is not null or new.archived_at is not null
    or new.author_id is distinct from auth.uid()
    or (select auth.jwt()->'app_metadata'->>'rooted_admin_role') is distinct from 'owner'
  then raise exception 'Test publication not authorized' using errcode='42501';end if;
  insert into public.studio_blog_preview_posts(id,title,body,blog_layout,published_at)
    values(new.id,new.title,new.body,new.blog_layout,new.published_at);
  return new;
 end $$;
revoke all on function studio_private.project_isolated_blog() from public,anon,authenticated;
create trigger project_isolated_blog after update of published_at on public.studio_drafts
 for each row when (old.published_at is null and new.published_at is not null)
 execute function studio_private.project_isolated_blog();
commit;
begin;
alter policy protected_site_preview_reader on public.studio_blog_preview_posts to authenticated using (
 exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner') or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')))
);
commit;
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('rooted-preview-blog-media','rooted-preview-blog-media',false,20971520,
 array['image/jpeg','image/png','image/gif','image/webp','video/mp4','video/webm','audio/mpeg','audio/ogg','audio/wav','audio/mp4']);
create policy rooted_preview_blog_upload on storage.objects for insert to authenticated with check (
 bucket_id='rooted-preview-blog-media' and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner') or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')))
);
create policy rooted_preview_blog_read on storage.objects for select to authenticated using (
 bucket_id='rooted-preview-blog-media' and
 exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner') or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')))
 and ((storage.foldername(name))[1]=(select auth.uid())::text
 or exists(select 1 from public.studio_blog_preview_posts p
  where p.blog_layout @> jsonb_build_object('blocks',jsonb_build_array(jsonb_build_object('asset',storage.objects.name)))))
);
commit;