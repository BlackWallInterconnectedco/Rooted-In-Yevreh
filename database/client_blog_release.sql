-- Candidate. Apply to a disposable clone and verify role fixtures before production.
begin;
alter table public.studio_drafts add column if not exists revision integer not null default 1 check (revision>0);
alter table public.studio_drafts add column if not exists blog_layout jsonb not null default '{}'::jsonb check (jsonb_typeof(blog_layout)='object' and pg_column_size(blog_layout)<=33000);
alter table public.studio_drafts add column if not exists archived_at timestamptz;
grant update(title,body,revision,blog_layout,archived_at) on public.studio_drafts to authenticated;
create policy studio_client_own_blog_write on public.studio_drafts
 for update to authenticated
 using (author_id=(select auth.uid()) and kind='blog' and archived_at is null and exists(
 select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 (r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' or
 r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')))
 with check (author_id=(select auth.uid()) and kind='blog' and exists(
 select 1 from public.user_roles r where r.user_id=(select auth.uid()) and
 (r.role='admin' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' or
 r.role='editor' and (select auth.jwt()->'app_metadata'->>'rooted_admin_role')='support')));

create schema if not exists rooted_release;
revoke all on schema rooted_release from public,anon,authenticated;
create table rooted_release.articles(
 id uuid primary key,author_id uuid not null,revision integer not null,
 title text not null,body text not null,blog_layout jsonb not null,
 published_at timestamptz not null,withdrawn_at timestamptz
);
create index rooted_release_due_idx on rooted_release.articles(published_at desc,id desc) where withdrawn_at is null;
create table rooted_release.reviews(
 id uuid primary key default gen_random_uuid(),actor_id uuid not null,post_id uuid not null,
 revision integer not null,kind text not null check(kind in ('publish','withdraw')),
 digest text,new_date timestamptz,expires_at timestamptz not null default now()+interval '10 minutes',
 completed_at timestamptz,receipt jsonb
);
alter table rooted_release.articles enable row level security;
alter table rooted_release.reviews enable row level security;
revoke all on all tables in schema rooted_release from public,anon,authenticated;

create function rooted_release.owner_id() returns uuid language plpgsql stable set search_path='' as $f$
declare actor uuid:=auth.uid();
begin
 if actor is null or (select auth.jwt()->'app_metadata'->>'rooted_admin_role') is distinct from 'owner'
 or not exists(select 1 from public.user_roles r where r.user_id=actor and r.role='admin')
 then raise exception 'Owner access required' using errcode='42501';end if;
 return actor;
end;$f$;
revoke all on function rooted_release.owner_id() from public,anon,authenticated;

-- Only integer CSS controls survive into the public snapshot.
create function rooted_release.design_integer(v jsonb,lo integer,hi integer) returns integer
language sql immutable set search_path='' as $f$
 select case when jsonb_typeof(v)='number' and (v#>>'{}') ~ '^[0-9]{1,3}$'
 then case when (v#>>'{}')::integer between lo and hi then (v#>>'{}')::integer end end;
$f$;
revoke all on function rooted_release.design_integer(jsonb,integer,integer) from public,anon,authenticated;

create function rooted_release.clean_design(l jsonb) returns jsonb language plpgsql immutable set search_path='' as $f$
declare blocks jsonb; entry jsonb; clean jsonb:='[]'; w jsonb:=l->'writing';
 px integer; py integer; box jsonb; writing jsonb;
begin
 if jsonb_typeof(l) is distinct from 'object' or coalesce(l->'hero','null'::jsonb)<>'null'::jsonb
 or l::text ~* '(vercel[.]app|/api/admin-records|/storage/v1/object/(sign|authenticated)|token_hash=)'
 then raise exception 'Use a public-safe template without custom media first' using errcode='22023';end if;
 blocks:=coalesce(l->'blocks','[]'::jsonb);
 if jsonb_typeof(blocks)<>'array' then raise exception 'Invalid blocks' using errcode='22023';end if;
 if jsonb_array_length(blocks)>10 then raise exception 'Too many blocks' using errcode='22023';end if;
 for entry in select value from jsonb_array_elements(blocks) loop
  if coalesce(entry->>'type','') not in ('paragraph','heading','quote') or jsonb_typeof(entry->'text') is distinct from 'string'
   or char_length(entry->>'text') not between 1 and 1800
  then raise exception 'Approve a public copy before using custom media' using errcode='22023';end if;
  clean:=clean||jsonb_build_array(jsonb_build_object('type',entry->>'type','text',entry->>'text'));
 end loop;
 px:=rooted_release.design_integer(w->'panel'->'x',0,100);
 py:=rooted_release.design_integer(w->'panel'->'y',0,100);
 box:=jsonb_strip_nulls(jsonb_build_object(
 'width',rooted_release.design_integer(w->'boxShape'->'width',30,100),
 'ratio',rooted_release.design_integer(w->'boxShape'->'ratio',50,250)));
 writing:=jsonb_strip_nulls(jsonb_build_object(
 'panel',case when px is not null and py is not null then jsonb_build_object('x',px,'y',py) end,
 'boxShape',nullif(box,'{}'::jsonb),
 'title',case when w->>'title' ~ '^#[0-9a-fA-F]{6}$' then lower(w->>'title') end,
 'body',case when w->>'body' ~ '^#[0-9a-fA-F]{6}$' then lower(w->>'body') end,
 'opacity',rooted_release.design_integer(w->'opacity',0,100),
 'border',case when w->>'border' in ('none','line') then w->>'border' end,
 'titleAlign',case when w->>'titleAlign' in ('left','center','right') then w->>'titleAlign' end,
 'bodyAlign',case when w->>'bodyAlign' in ('left','center','right') then w->>'bodyAlign' end));
 return jsonb_strip_nulls(jsonb_build_object('blocks',clean,
 'glass',case when l->'glass'='true'::jsonb then true end,
 'writing',nullif(writing,'{}'::jsonb),
 'template',case when l->>'template' in ('reflection','scripture','story','studio','blank') then l->>'template' end,
 'templateCover',case when l->>'template' in ('reflection','scripture','story','studio') then l->'templateCover' is distinct from 'false'::jsonb when l->>'template'='blank' then false end,
 'templateRatio',case when l->>'templateRatio' in ('wide','square','portrait','editorial') then l->>'templateRatio' end,
 'theme',case when l->>'theme' in ('paper','night') then l->>'theme' end,
 'font',case when l->>'font' in ('classic','modern','editorial') then l->>'font' else 'classic' end,
 'color',case when l->>'color' in ('navy','gold','green','plum') then l->>'color' else 'navy' end));
end;$f$;
revoke all on function rooted_release.clean_design(jsonb) from public,anon,authenticated;

create function public.rooted_review_article(p_post uuid,p_revision integer,p_kind text,p_publish_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare actor uuid:=rooted_release.owner_id(); next_id uuid; d record; layout jsonb; fp text;
begin
 if p_post is null or p_revision is null or p_revision<1 or p_kind is null or p_kind not in ('publish','withdraw')
 or (p_publish_at is not null and (p_kind<>'publish' or p_publish_at<=now() or p_publish_at>now()+interval '366 days'))
 then raise exception 'Invalid review' using errcode='22023';end if;
 if p_kind='publish' then
  select s.title,s.body,s.blog_layout into d from public.studio_drafts s
  where s.id=p_post and s.author_id=actor and s.kind='blog' and s.revision=p_revision and s.archived_at is null;
 else
  select s.title,s.body,s.blog_layout into d from rooted_release.articles s
  where s.author_id=actor and s.id=p_post and s.revision=p_revision and s.withdrawn_at is null;
 end if;
 if not found then raise exception 'Post changed; reopen review' using errcode='40001';end if;
 if concat_ws(' ',d.title,d.body) ~* '(vercel[.]app|/api/admin-records|/storage/v1/object/(sign|authenticated)|token_hash=)'
 then raise exception 'Remove protected links before publishing' using errcode='22023';end if;
 layout:=rooted_release.clean_design(d.blog_layout);
 fp:=encode(sha256(convert_to(jsonb_build_array(d.title,d.body,layout)::text,'UTF8')),'hex');
 insert into rooted_release.reviews(actor_id,post_id,revision,kind,digest,new_date)
 values(actor,p_post,p_revision,p_kind,fp,p_publish_at) returning id into next_id;
 return jsonb_build_object('review_id',next_id,'title',d.title,'body',d.body,'blog_layout',layout,'revision',p_revision,'requested_at',p_publish_at,'kind',p_kind);
end;$f$;
revoke all on function public.rooted_review_article(uuid,integer,text,timestamptz) from public,anon,authenticated;
grant execute on function public.rooted_review_article(uuid,integer,text,timestamptz) to authenticated;

create function public.rooted_confirm_article(p_review uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare actor uuid:=rooted_release.owner_id(); v rooted_release.reviews%rowtype; d record; layout jsonb; publication timestamptz; response jsonb;
begin
 if p_confirm is distinct from true then raise exception 'Explicit confirmation required' using errcode='22023';end if;
 select * into v from rooted_release.reviews r where r.id=p_review and r.actor_id=actor for update;
 if not found then raise exception 'Review not available' using errcode='42501';end if;
 if v.receipt is not null then return v.receipt;end if;
 if v.expires_at<=now() or (v.new_date is not null and v.new_date<=now()) then raise exception 'Review expired' using errcode='40001';end if;
 if v.kind='publish' then
  select s.title,s.body,s.blog_layout into d from public.studio_drafts s
  where s.id=v.post_id and s.author_id=actor and s.kind='blog' and s.revision=v.revision and s.archived_at is null for share;
  if not found then raise exception 'Draft changed' using errcode='40001';end if;
  layout:=rooted_release.clean_design(d.blog_layout);
  if v.digest is distinct from encode(sha256(convert_to(jsonb_build_array(d.title,d.body,layout)::text,'UTF8')),'hex')
  then raise exception 'Reviewed content changed' using errcode='40001';end if;
  publication:=coalesce(v.new_date,(select a.published_at from rooted_release.articles a where a.id=v.post_id and a.withdrawn_at is null and a.published_at<=now()),now());
  insert into rooted_release.articles as a(id,author_id,revision,title,body,blog_layout,published_at)
  values(v.post_id,actor,v.revision,d.title,d.body,layout,publication)
  on conflict(id) do update set revision=excluded.revision,title=excluded.title,body=excluded.body,
  blog_layout=excluded.blog_layout,published_at=excluded.published_at,withdrawn_at=null
  where a.author_id=actor and a.revision<excluded.revision and (v.new_date is null or a.withdrawn_at is not null or a.published_at>now());
  if not found then raise exception 'Post changed, or already live. Save a new revision or publish the update now.' using errcode='40001';end if;
 else
  update rooted_release.articles a set withdrawn_at=now() where a.id=v.post_id and a.author_id=actor and a.revision=v.revision and a.withdrawn_at is null;
  if not found then raise exception 'Post changed' using errcode='40001';end if;
 end if;
 response:=jsonb_build_object('id',v.post_id,'revision',v.revision,'kind',v.kind,'published_at',publication);
 update rooted_release.reviews r set completed_at=now(),receipt=response where r.id=p_review;
 return response;
end;$f$;
revoke all on function public.rooted_confirm_article(uuid,boolean) from public,anon,authenticated;
grant execute on function public.rooted_confirm_article(uuid,boolean) to authenticated;

create function public.rooted_public_articles()
returns table(id uuid,title text,body text,blog_layout jsonb,published_at timestamptz)
language sql stable security definer set search_path='' as $f$
 select a.id,a.title,a.body,a.blog_layout,a.published_at from rooted_release.articles a
 where a.withdrawn_at is null and a.published_at<=statement_timestamp()
 order by a.published_at desc,a.id desc limit 50;
$f$;
revoke all on function public.rooted_public_articles() from public,anon,authenticated;
grant execute on function public.rooted_public_articles() to anon,authenticated;

create function public.rooted_owner_publications()
returns table(id uuid,title text,body text,blog_layout jsonb,published_at timestamptz,revision integer)
language plpgsql stable security definer set search_path='' as $f$
declare actor uuid:=rooted_release.owner_id();
begin
 return query select a.id,a.title,a.body,a.blog_layout,a.published_at,a.revision from rooted_release.articles a
 where a.author_id=actor and a.withdrawn_at is null order by a.published_at desc,a.id desc limit 50;
end;$f$;
revoke all on function public.rooted_owner_publications() from public,anon,authenticated;
grant execute on function public.rooted_owner_publications() to authenticated;
commit;
