-- Owner publication roster for Studio. No public data exposure.
begin;
create function public.rooted_member_owner_posts() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare who uuid:=rooted_community.staff_actor(true);
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'title',p.title,'revision',p.revision,'published_at',p.published_at) order by p.published_at desc,p.id desc)
 from (select x.* from rooted_community.posts x where x.author_id=who and x.withdrawn_at is null order by x.published_at desc,x.id desc limit 150)p),'[]'::jsonb);
end;$$;
revoke all on function public.rooted_member_owner_posts() from public,anon,authenticated;
grant execute on function public.rooted_member_owner_posts() to authenticated;
commit;
