-- Member publication release: exact revision review, explicit confirmation and owner-only roster.
create or replace function public.rooted_member_review(p_post uuid,p_revision integer,p_action text,p_publish_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=rooted_community.staff_actor(true); d record; rid uuid; fingerprint text; design jsonb;
begin
 if p_post is null or p_action is null or p_revision is null or p_action not in ('publish','withdraw') or p_revision<1 or (p_publish_at is not null and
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
create or replace function public.rooted_member_confirm(p_review uuid,p_confirm boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=rooted_community.staff_actor(true); v rooted_community.post_reviews%rowtype; d record; design jsonb; publication timestamptz; result jsonb;
begin
 if p_confirm is distinct from true then raise exception 'Confirmation required' using errcode='22023';end if;
 select * into v from rooted_community.post_reviews where id=p_review and post_reviews.actor=v_actor for update;
 if not found then raise exception 'Review unavailable' using errcode='42501';end if;
 if v.receipt is not null then return v.receipt;end if;
 if v.expires_at<=now() or (v.requested_at is not null and v.requested_at<=now()) then raise exception 'Review expired' using errcode='40001';end if;
 if v.action='publish' then
  select s.kind,s.title,s.body,s.media_url,s.blog_layout into d from public.studio_drafts s
  where s.id=v.post_id and s.author_id=v_actor and s.revision=v.revision and s.archived_at is null and s.kind in ('blog','video','podcast') for share;
  if not found then raise exception 'Draft changed' using errcode='40001';end if;
  design:=rooted_release.clean_design(d.blog_layout);
  if v.fingerprint is distinct from encode(sha256(convert_to(jsonb_build_array(d.kind,d.title,d.body,d.media_url,design)::text,'UTF8')),'hex') then raise exception 'Review changed' using errcode='40001';end if;
  publication:=coalesce(v.requested_at,(select p.published_at from rooted_community.posts p where p.id=v.post_id and p.withdrawn_at is null and p.published_at<=now()),now());
  insert into rooted_community.posts as p(id,author_id,revision,kind,title,body,media_url,blog_layout,published_at)
  values(v.post_id,v_actor,v.revision,d.kind,d.title,d.body,d.media_url,design,publication)
  on conflict(id) do update set revision=excluded.revision,kind=excluded.kind,title=excluded.title,body=excluded.body,
  media_url=excluded.media_url,blog_layout=excluded.blog_layout,published_at=excluded.published_at,withdrawn_at=null
  where p.author_id=v_actor and p.revision<excluded.revision and (v.requested_at is null or p.withdrawn_at is not null or p.published_at>now());
  if not found then raise exception 'Publication changed' using errcode='40001';end if;
 else
  update rooted_community.posts p set withdrawn_at=now() where p.id=v.post_id and p.author_id=v_actor and p.revision=v.revision and p.withdrawn_at is null;
  if not found then raise exception 'Publication changed' using errcode='40001';end if;
 end if;
 result:=jsonb_build_object('id',v.post_id,'revision',v.revision,'action',v.action,'published_at',publication);
 update rooted_community.post_reviews set receipt=result where id=v.id;
 return result;
end;$$;

-- Owner publication roster for Studio. No public data exposure.

create function public.rooted_member_owner_posts() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare who uuid:=rooted_community.staff_actor(true);
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'title',p.title,'revision',p.revision,'published_at',p.published_at) order by p.published_at desc,p.id desc)
 from (select x.* from rooted_community.posts x where x.author_id=who and x.withdrawn_at is null order by x.published_at desc,x.id desc limit 150)p),'[]'::jsonb);
end;$$;
revoke all on function public.rooted_member_owner_posts() from public,anon,authenticated;
grant execute on function public.rooted_member_owner_posts() to authenticated;

revoke all on function public.rooted_member_review(uuid,integer,text,timestamptz),public.rooted_member_confirm(uuid,boolean),public.rooted_comment_queue(),public.rooted_moderate_comment(uuid,text) from public,anon;
grant execute on function public.rooted_member_review(uuid,integer,text,timestamptz),public.rooted_member_confirm(uuid,boolean),public.rooted_comment_queue(),public.rooted_moderate_comment(uuid,text) to authenticated;
