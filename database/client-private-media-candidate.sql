-- Private production draft media candidate. Review and test before applying.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('rooted-client-blog-media','rooted-client-blog-media',false,20971520,
array['image/jpeg','image/png','image/gif','image/webp','video/mp4','video/webm','audio/mpeg','audio/ogg','audio/wav','audio/mp4'])
on conflict (id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='rooted-client-blog-media' and public=false and file_size_limit=20971520 and allowed_mime_types @> array['image/jpeg','image/png','image/gif','image/webp','video/mp4','video/webm','audio/mpeg','audio/ogg','audio/wav','audio/mp4']::text[] and cardinality(allowed_mime_types)=10) then
  raise exception 'Existing bucket does not match the reviewed private media configuration';
 end if;
end $$;
create policy rooted_client_blog_media_select on storage.objects for select to authenticated using (
 bucket_id='rooted-client-blog-media'
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner')
 or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support' and (select public.studio_managed_support()))))
);
create policy rooted_client_blog_media_insert on storage.objects for insert to authenticated with check (
 bucket_id='rooted-client-blog-media'
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner')
 or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support' and (select public.studio_managed_support()))))
);
commit;
