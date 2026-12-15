-- Candidate private-media publication; keep draft bucket private.
begin;
-- Validate each uploaded object against the exact author and private bucket.
create function rooted_community.owned_asset(p_actor uuid,p_asset text,p_kind text) returns boolean
language sql stable security definer set search_path='' as $$
select coalesce(p_asset ~ ('^'||p_actor::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](png|jpg|gif|webp|mp4|webm|mp3|ogg|wav|m4a)$')
and exists(select 1 from storage.objects o where o.bucket_id='rooted-client-blog-media' and o.name=p_asset
and case p_kind when 'photo' then o.metadata->>'mimetype' in ('image/png','image/jpeg','image/gif','image/webp') and p_asset ~ '[.](png|jpg|gif|webp)$'
when 'banner' then o.metadata->>'mimetype' in ('image/png','image/jpeg','image/gif','image/webp') and p_asset ~ '[.](png|jpg|gif|webp)$'
when 'video' then o.metadata->>'mimetype' in ('video/mp4','video/webm') and p_asset ~ '[.](mp4|webm)$'
when 'audio' then o.metadata->>'mimetype' in ('audio/mpeg','audio/ogg','audio/wav','audio/mp4') and p_asset ~ '[.](mp3|ogg|wav|m4a)$' else false end),false)
$$;
revoke all on function rooted_community.owned_asset(uuid,text,text) from public,anon,authenticated;
create function rooted_community.member_design(l jsonb,p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare base jsonb; blocks jsonb; entry jsonb; clean jsonb:='[]'; h jsonb; typ text; a text; idx integer; poster integer; hero jsonb;
begin
 if jsonb_typeof(l) is distinct from 'object' or pg_column_size(l)>33000 then raise exception 'Invalid design' using errcode='22023';end if;
 blocks:=coalesce(l->'blocks','[]'::jsonb);
 if jsonb_typeof(blocks) is distinct from 'array' or jsonb_array_length(blocks)>10 then raise exception 'Invalid blocks' using errcode='22023';end if;
 base:=rooted_release.clean_design((l-'hero')||jsonb_build_object('blocks','[]'::jsonb));
 for entry in select value from jsonb_array_elements(blocks) loop
 typ:=entry->>'type'; a:=entry->>'asset';
 if typ in ('paragraph','heading','quote') then
 if jsonb_typeof(entry->'text') is distinct from 'string' or char_length(entry->>'text') not between 1 and case when typ='heading' then 120 else 1800 end then raise exception 'Invalid text block' using errcode='22023';end if;
 clean:=clean||jsonb_build_array(jsonb_build_object('type',typ,'text',entry->>'text'));
 elsif typ in ('photo','banner','video','audio') then
 if not rooted_community.owned_asset(p_actor,a,typ) then raise exception 'Media must be an existing author-owned upload' using errcode='22023';end if;
 if typ in ('photo','banner') and coalesce(char_length(btrim(entry->>'alt')),0) not between 1 and 180 then raise exception 'Image description required' using errcode='22023';end if;
 clean:=clean||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('type',typ,'asset',a,'caption',left(coalesce(entry->>'caption',''),240),'alt',case when typ in ('photo','banner') then left(entry->>'alt',180) end,'anchor',rooted_release.design_integer(entry->'anchor',0,200),'alignment',case when entry->>'alignment' in ('left','center','right','full') then entry->>'alignment' end)));
 else raise exception 'Invalid media block' using errcode='22023';end if;
 end loop;
 h:=l->'hero';
 if h is not null and h<>'null'::jsonb then
 idx:=rooted_release.design_integer(h->'index',0,9);poster:=rooted_release.design_integer(h->'poster',0,9);
 if idx is null or coalesce(clean->idx->>'type','') not in ('photo','banner','video') then raise exception 'Invalid cover' using errcode='22023';end if;
 if poster is not null and (poster=idx or coalesce(clean->poster->>'type','') not in ('photo','banner')) then raise exception 'Invalid cover poster' using errcode='22023';end if;
 a:=h->>'posterAsset';
 if a is not null and (clean->idx->>'type'<>'video' or not rooted_community.owned_asset(p_actor,a,'photo')) then raise exception 'Invalid uploaded poster' using errcode='22023';end if;
 hero:=jsonb_strip_nulls(jsonb_build_object('index',idx,'poster',poster,'posterAsset',a,'ratio',case when h->>'ratio' in ('wide','square','portrait','editorial') then h->>'ratio' else 'wide' end,'align',case when h->>'align' in ('center','top','bottom','left','right') then h->>'align' else 'center' end,'fit',case when h->>'fit'='contain' then 'contain' else 'cover' end,'frame',case when h->>'frame' in ('none','gold','line','soft') then h->>'frame' else 'none' end,'shade',case when h->>'shade'='soft' then 'soft' else 'strong' end,'kicker',left(coalesce(h->>'kicker',''),80),'credit',left(coalesce(h->>'credit',''),120)));
 end if;
 return base||jsonb_build_object('blocks',clean)||case when hero is not null then jsonb_build_object('hero',hero) else '{}'::jsonb end;
end;$$;
revoke all on function rooted_community.member_design(jsonb,uuid) from public,anon,authenticated;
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
 design:=rooted_community.member_design(d.blog_layout,actor);
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(d.kind,d.title,d.body,d.media_url,design)::text,'UTF8')),'hex');
 insert into rooted_community.post_reviews(actor,post_id,revision,action,fingerprint,requested_at)
 values(actor,p_post,p_revision,p_action,fingerprint,p_publish_at) returning id into rid;
 return jsonb_build_object('review_id',rid,'id',p_post,'kind',d.kind,'title',d.title,'body',d.body,'media_url',d.media_url,'blog_layout',design,'revision',p_revision,'action',p_action,'requested_at',p_publish_at);
end;$$;
create or replace function public.rooted_member_confirm(p_review uuid,p_confirm boolean) returns jsonb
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
  design:=rooted_community.member_design(d.blog_layout,actor);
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

create function public.rooted_member_media_allowed(p_session text,p_post uuid,p_asset text) returns boolean
language sql stable security definer set search_path='' as $$
select rooted_community.active_member(p_session) is not null and exists(
 select 1 from rooted_community.posts p where p.id=p_post and p.withdrawn_at is null and p.published_at<=now()
 and (exists(select 1 from jsonb_array_elements(p.blog_layout->'blocks') b where b->>'asset'=p_asset and rooted_community.owned_asset(p.author_id,p_asset,b->>'type'))
 or (p.blog_layout->'hero'->>'posterAsset'=p_asset and rooted_community.owned_asset(p.author_id,p_asset,'photo')))
)
$$;
revoke all on function public.rooted_member_media_allowed(text,uuid,text) from public,anon,authenticated;
grant execute on function public.rooted_member_media_allowed(text,uuid,text) to service_role;
commit;
