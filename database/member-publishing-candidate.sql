-- Candidate: member authentication and unified content publishing.
-- Isolated review only. Existing Studio, subscriber and release records are unchanged.
begin;
create table rooted_community.login_challenges (
 digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
 subscriber_id uuid not null references public.subscribers(id) on delete cascade,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create index rooted_member_login_by_subscriber on rooted_community.login_challenges(subscriber_id,created_at desc);
create table rooted_community.member_sessions (
 digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
 subscriber_id uuid not null references public.subscribers(id) on delete cascade,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create index rooted_member_sessions_by_subscriber on rooted_community.member_sessions(subscriber_id);
create table rooted_community.posts (
 id uuid primary key,
 author_id uuid not null references auth.users(id),
 revision integer not null check(revision>0),
 kind text not null check(kind in ('blog','video','podcast')),
 title text not null check(char_length(title) between 1 and 120),
 body text not null check(char_length(body) between 1 and 10000),
 media_url text,
 blog_layout jsonb not null default '{}'::jsonb check(jsonb_typeof(blog_layout)='object' and pg_column_size(blog_layout)<=33000),
 published_at timestamptz not null,
 withdrawn_at timestamptz
);
create index rooted_member_posts_visible on rooted_community.posts(published_at desc) where withdrawn_at is null;
create table rooted_community.post_reviews (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references auth.users(id),
 post_id uuid not null,
 revision integer not null,
 action text not null check(action in ('publish','withdraw')),
 fingerprint text not null,
 requested_at timestamptz,
 expires_at timestamptz not null default now()+interval '15 minutes',
 receipt jsonb
);
create table rooted_community.comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references rooted_community.posts(id),
 subscriber_id uuid not null references public.subscribers(id),
 display_name text not null check(char_length(display_name) between 1 and 80),
 body text not null check(char_length(body) between 1 and 2000),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 moderated_at timestamptz,
 moderator_id uuid references auth.users(id),
 request_id uuid not null,
 unique(subscriber_id,request_id)
);
create index rooted_member_comments_post on rooted_community.comments(post_id,status,created_at);
create table rooted_community.post_deliveries (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references rooted_community.posts(id),
 subscriber_id uuid not null references public.subscribers(id),
 status text not null default 'pending' check(status in ('pending','leased','accepted','suppressed','failed')),
 created_at timestamptz not null default now(),
 lease_until timestamptz,
 provider_id text,
 unique(post_id,subscriber_id)
);
alter table rooted_community.login_challenges enable row level security;
alter table rooted_community.member_sessions enable row level security;
alter table rooted_community.posts enable row level security;
alter table rooted_community.post_reviews enable row level security;
alter table rooted_community.comments enable row level security;
alter table rooted_community.post_deliveries enable row level security;
revoke all on all tables in schema rooted_community from public,anon,authenticated;

-- A member session is usable only while the associated subscription is active.
create function rooted_community.active_member(p_digest text) returns uuid
language sql stable security definer set search_path='' as $$
 select s.subscriber_id from rooted_community.member_sessions s
 join public.subscribers sub on sub.id=s.subscriber_id
 where s.digest=p_digest and s.expires_at>now() and sub.status='confirmed'
$$;
revoke all on function rooted_community.active_member(text) from public,anon,authenticated;

create function public.rooted_member_begin(p_email text,p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return false;end if;
 select id into sid from public.subscribers where email=lower(btrim(p_email)) and status='confirmed' for update;
 if not found then return false;end if;
 if exists(select 1 from rooted_community.login_challenges where subscriber_id=sid and created_at>now()-interval '60 seconds') then return false;end if;
 delete from rooted_community.login_challenges where subscriber_id=sid;
 insert into rooted_community.login_challenges(digest,subscriber_id,expires_at) values(p_digest,sid,now()+interval '15 minutes');
 return true;
end;$$;
create function public.rooted_member_exchange(p_digest text,p_session text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if p_session is null or p_session !~ '^[0-9a-f]{64}$' then return false;end if;
 delete from rooted_community.login_challenges c using public.subscribers s
 where c.digest=p_digest and c.expires_at>now() and s.id=c.subscriber_id and s.status='confirmed'
 returning c.subscriber_id into sid;
 if not found then return false;end if;
 delete from rooted_community.member_sessions where subscriber_id=sid and expires_at<=now();
 insert into rooted_community.member_sessions(digest,subscriber_id,expires_at) values(p_session,sid,now()+interval '7 days');
 return true;
end;$$;
create function public.rooted_member_logout(p_session text) returns boolean
language plpgsql security definer set search_path='' as $$
begin delete from rooted_community.member_sessions where digest=p_session;return true;end;$$;

-- The public catalog returns bounded excerpts only. A valid session returns full content.
create function public.rooted_member_catalog(p_session text default null,p_post uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 with member as (select rooted_community.active_member(p_session) is not null as active),
 selected as (select p.* from rooted_community.posts p
 where p.withdrawn_at is null and p.published_at<=now() and (p_post is null or p.id=p_post)
 order by p.published_at desc,p.id desc limit 50)
 select jsonb_build_object('member',m.active,'rows',coalesce((select jsonb_agg(
 jsonb_build_object('id',p.id,'kind',p.kind,'title',p.title,'excerpt',left(p.body,240),'published_at',p.published_at)
 ||case when m.active then jsonb_build_object('body',p.body,'media_url',p.media_url,'blog_layout',p.blog_layout) else '{}'::jsonb end
 order by p.published_at desc,p.id desc) from selected p),'[]'::jsonb))
 from member m
$$;

create function rooted_community.staff_actor(p_owner boolean) returns uuid
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select 1 from auth.users u join public.user_roles r on r.user_id=u.id
 where u.id=actor and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and ((r.role='admin' and u.raw_app_meta_data->>'rooted_admin_role'='owner')
 or (not p_owner and r.role='editor' and u.raw_app_meta_data->>'rooted_admin_role'='support'
 and exists(select 1 from studio_private.team_members m where m.user_id=actor and m.active))))
 then raise exception 'Staff access required' using errcode='42501';end if;
 return actor;
end;$$;
revoke all on function rooted_community.staff_actor(boolean) from public,anon,authenticated;

-- Publication starts from an exact saved draft revision. Confirming the review is a separate action.
-- Custom private media requires additional publication asset validation before it may go live.
create function public.rooted_member_review(p_post uuid,p_revision integer,p_action text,p_publish_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=rooted_community.staff_actor(true); d record; rid uuid; fingerprint text; design jsonb;
begin
 if p_action not in ('publish','withdraw') or p_revision<1 or (p_publish_at is not null and
 (p_action<>'publish' or p_publish_at<=now() or p_publish_at>now()+interval '366 days'))
 then raise exception 'Invalid review' using errcode='22023';end if;
 if p_action='publish' then
  select s.kind,s.title,s.body,s.media_url,s.blog_layout into d from public.studio_drafts s
  where s.id=p_post and s.author_id=actor and s.revision=p_revision and s.archived_at is null and s.kind in ('blog','video','podcast');
 else
  select s.kind,s.title,s.body,s.media_url,s.blog_layout into d from rooted_community.posts s
  where s.id=p_post and s.author_id=actor and s.revision=p_revision and s.withdrawn_at is null;
 end if;
 if not found then raise exception 'Draft or publication changed' using errcode='40001';end if;
 if d.media_url is not null and (d.media_url !~ '^https://[^[:space:]]+$' or d.media_url ~* '(vercel[.]app|/api/admin-records|/storage/v1/object/|token_hash=)') then
 raise exception 'Invalid public media link' using errcode='22023';end if;
 if concat_ws(' ',d.title,d.body) ~* '(vercel[.]app|/api/admin-records|/storage/v1/object/|token_hash=)' then raise exception 'Protected link in content' using errcode='22023';end if;
 design:=rooted_release.clean_design(d.blog_layout);
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(d.kind,d.title,d.body,d.media_url,design)::text,'UTF8')),'hex');
 insert into rooted_community.post_reviews(actor,post_id,revision,action,fingerprint,requested_at)
 values(actor,p_post,p_revision,p_action,fingerprint,p_publish_at) returning id into rid;
 return jsonb_build_object('review_id',rid,'id',p_post,'kind',d.kind,'title',d.title,'body',d.body,'media_url',d.media_url,'blog_layout',design,'revision',p_revision,'action',p_action,'requested_at',p_publish_at);
end;$$;
create function public.rooted_member_confirm(p_review uuid,p_confirm boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=rooted_community.staff_actor(true); v rooted_community.post_reviews%rowtype; d record; design jsonb; publication timestamptz; result jsonb;
begin
 if p_confirm is distinct from true then raise exception 'Confirmation required' using errcode='22023';end if;
 select * into v from rooted_community.post_reviews where id=p_review and post_reviews.actor=actor for update;
 if not found then raise exception 'Review unavailable' using errcode='42501';end if;
 if v.receipt is not null then return v.receipt;end if;
 if v.expires_at<=now() or (v.requested_at is not null and v.requested_at<=now()) then raise exception 'Review expired' using errcode='40001';end if;
 if v.action='publish' then
  select s.kind,s.title,s.body,s.media_url,s.blog_layout into d from public.studio_drafts s
  where s.id=v.post_id and s.author_id=actor and s.revision=v.revision and s.archived_at is null and s.kind in ('blog','video','podcast') for share;
  if not found then raise exception 'Draft changed' using errcode='40001';end if;
  design:=rooted_release.clean_design(d.blog_layout);
  if v.fingerprint is distinct from encode(sha256(convert_to(jsonb_build_array(d.kind,d.title,d.body,d.media_url,design)::text,'UTF8')),'hex') then raise exception 'Review changed' using errcode='40001';end if;
  publication:=coalesce(v.requested_at,(select p.published_at from rooted_community.posts p where p.id=v.post_id and p.withdrawn_at is null and p.published_at<=now()),now());
  insert into rooted_community.posts as p(id,author_id,revision,kind,title,body,media_url,blog_layout,published_at)
  values(v.post_id,actor,v.revision,d.kind,d.title,d.body,d.media_url,design,publication)
  on conflict(id) do update set revision=excluded.revision,kind=excluded.kind,title=excluded.title,body=excluded.body,
  media_url=excluded.media_url,blog_layout=excluded.blog_layout,published_at=excluded.published_at,withdrawn_at=null
  where p.author_id=actor and p.revision<excluded.revision and (v.requested_at is null or p.withdrawn_at is not null or p.published_at>now());
  if not found then raise exception 'Publication changed' using errcode='40001';end if;
 else
  update rooted_community.posts p set withdrawn_at=now() where p.id=v.post_id and p.author_id=actor and p.revision=v.revision and p.withdrawn_at is null;
  if not found then raise exception 'Publication changed' using errcode='40001';end if;
 end if;
 result:=jsonb_build_object('id',v.post_id,'revision',v.revision,'action',v.action,'published_at',publication);
 update rooted_community.post_reviews set receipt=result where id=v.id;
 return result;
end;$$;

-- Each newly published item is delivered at most once per subscriber. Worker activation is separate.
create function public.rooted_member_queue_due() returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 insert into rooted_community.post_deliveries(post_id,subscriber_id)
 select p.id,s.id from rooted_community.posts p join public.subscribers s on s.status='confirmed' and s.consent_at<=p.published_at
 where p.withdrawn_at is null and p.published_at<=now()
 on conflict(post_id,subscriber_id) do nothing;
 get diagnostics n=row_count; return n;
end;$$;

-- Comments are premoderated, never publish automatically, and never disclose member addresses.
create function public.rooted_member_comment(p_session text,p_post uuid,p_name text,p_body text,p_rules boolean,p_request uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare sid uuid:=rooted_community.active_member(p_session); result uuid;
begin
 if sid is null then raise exception 'Member access required' using errcode='42501';end if;
 if p_rules is distinct from true or p_request is null or char_length(btrim(p_name)) not between 1 and 80 or char_length(btrim(p_body)) not between 1 and 2000 then raise exception 'Invalid comment' using errcode='22023';end if;
 if not exists(select 1 from rooted_community.posts where id=p_post and withdrawn_at is null and published_at<=now()) then raise exception 'Post unavailable' using errcode='42501';end if;
 perform 1 from public.subscribers where id=sid for update;
 if (select status from public.subscribers where id=sid)<>'confirmed' then raise exception 'Member access required' using errcode='42501';end if;
 select id into result from rooted_community.comments where subscriber_id=sid and request_id=p_request;
 if found then return result;end if;
 if (select count(*) from rooted_community.comments where subscriber_id=sid and created_at>now()-interval '1 minute')>=3 then raise exception 'Please wait before commenting again' using errcode='22023';end if;
 insert into rooted_community.comments(post_id,subscriber_id,display_name,body,request_id)
 values(p_post,sid,btrim(p_name),btrim(p_body),p_request) returning id into result;
 return result;
end;$$;
create function public.rooted_member_comments(p_session text,p_post uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when rooted_community.active_member(p_session) is null then null else coalesce((
 select jsonb_agg(jsonb_build_object('id',c.id,'name',c.display_name,'body',c.body,'created_at',c.created_at) order by c.created_at)
 from (select c.* from rooted_community.comments c join rooted_community.posts p on p.id=c.post_id
 where c.post_id=p_post and c.status='approved' and p.withdrawn_at is null and p.published_at<=now()
 order by c.created_at desc limit 100)c),'[]'::jsonb) end
$$;
create function public.rooted_moderate_comment(p_comment uuid,p_decision text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=rooted_community.staff_actor(false);
begin
 if p_decision not in ('approved','rejected') then raise exception 'Invalid decision' using errcode='22023';end if;
 update rooted_community.comments set status=p_decision,moderator_id=actor,moderated_at=now() where id=p_comment;
 return found;
end;$$;
create function public.rooted_comment_queue() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform rooted_community.staff_actor(false);
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'post_id',c.post_id,'name',c.display_name,'body',c.body,'created_at',c.created_at)) from
 (select * from rooted_community.comments where status='pending' order by created_at limit 100)c),'[]'::jsonb);
end;$$;

revoke all on function public.rooted_member_begin(text,text),public.rooted_member_exchange(text,text),public.rooted_member_logout(text),public.rooted_member_catalog(text,uuid),public.rooted_member_queue_due(),public.rooted_member_comment(text,uuid,text,text,boolean,uuid),public.rooted_member_comments(text,uuid) from public,anon,authenticated;
grant execute on function public.rooted_member_begin(text,text),public.rooted_member_exchange(text,text),public.rooted_member_logout(text),public.rooted_member_catalog(text,uuid),public.rooted_member_queue_due(),public.rooted_member_comment(text,uuid,text,text,boolean,uuid),public.rooted_member_comments(text,uuid) to service_role;
revoke all on function public.rooted_member_review(uuid,integer,text,timestamptz),public.rooted_member_confirm(uuid,boolean),public.rooted_comment_queue(),public.rooted_moderate_comment(uuid,text) from public,anon,authenticated;
grant execute on function public.rooted_member_review(uuid,integer,text,timestamptz),public.rooted_member_confirm(uuid,boolean),public.rooted_comment_queue(),public.rooted_moderate_comment(uuid,text) to authenticated;
commit;
