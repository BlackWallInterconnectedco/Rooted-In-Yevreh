do $$begin if to_regclass('public.studio_blog_preview_posts') is null or to_regprocedure('studio_private.project_isolated_blog()') is null then raise exception 'Isolated preview schema not present'; end if; end$$;

alter policy studio_own_blog_draft_update on public.studio_drafts
using (author_id=(select auth.uid()) and kind='blog' and archived_at is null and
 exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner')
 or (r.role='editor' and published_at is null and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support'))));

alter policy protected_site_preview_reader on public.studio_blog_preview_posts
using (published_at <= now() and exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 ((r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner')
 or (r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support'))));

create or replace function studio_private.project_isolated_blog()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.kind<>'blog' or old.archived_at is not null
   or new.author_id is distinct from auth.uid()
   or (select auth.jwt()->'app_metadata'->>'rooted_admin_role') is distinct from 'owner'
   or not exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='admin')
 then raise exception 'Test publication not authorized' using errcode='42501'; end if;
 if new.published_at is null or new.archived_at is not null then
   delete from public.studio_blog_preview_posts where id=old.id;
 else
   insert into public.studio_blog_preview_posts(id,title,body,blog_layout,published_at)
   values(new.id,new.title,new.body,new.blog_layout,new.published_at)
   on conflict (id) do update set title=excluded.title,body=excluded.body,
   blog_layout=excluded.blog_layout,published_at=excluded.published_at;
 end if;
 return new;
end $fn$;

drop trigger project_isolated_blog on public.studio_drafts;
create trigger project_isolated_blog after update of published_at, title,body,blog_layout,archived_at
on public.studio_drafts for each row when (old.published_at is not null or new.published_at is not null)
execute function studio_private.project_isolated_blog();
