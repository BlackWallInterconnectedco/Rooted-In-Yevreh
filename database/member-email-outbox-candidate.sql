-- Service-only outbox for newly published member content. No messages sent by migration.
begin;
alter table rooted_community.post_deliveries
 add column first_attempt_at timestamptz,
 add column lease_id uuid,
 add column payload jsonb,
 add column accepted_at timestamptz;
create index rooted_delivery_pending_idx on rooted_community.post_deliveries(created_at,id) where status in ('pending','leased');
create function public.rooted_member_claim_delivery() returns jsonb
language plpgsql security definer set search_path='' as $$
declare d rooted_community.post_deliveries%rowtype; s public.subscribers%rowtype; p rooted_community.posts%rowtype; snapshot jsonb; claim uuid:=gen_random_uuid();
begin
 -- Ambiguous receipts outside the provider's idempotency window need manual reconciliation, not resending.
 update rooted_community.post_deliveries set status='failed',lease_id=null,lease_until=null
 where status in ('pending','leased') and first_attempt_at<=now()-interval '23 hours'
 and (lease_until is null or lease_until<=now());
 update rooted_community.post_deliveries j set status='suppressed',lease_id=null,lease_until=null
 where j.status in ('pending','leased') and (j.lease_until is null or j.lease_until<=now())
 and (not exists(select 1 from public.subscribers x where x.id=j.subscriber_id and x.status='confirmed')
 or not exists(select 1 from rooted_community.posts x where x.id=j.post_id and x.withdrawn_at is null and x.published_at<=now()));
 select j.* into d from rooted_community.post_deliveries j
 join public.subscribers x on x.id=j.subscriber_id and x.status='confirmed'
 join rooted_community.posts y on y.id=j.post_id and y.withdrawn_at is null and y.published_at<=now()
 where j.status in ('pending','leased') and (j.lease_until is null or j.lease_until<=now())
 order by j.created_at,j.id limit 1 for update of j skip locked;
 if not found then return null;end if;
 select * into s from public.subscribers where id=d.subscriber_id;
 select * into p from rooted_community.posts where id=d.post_id;
 if s.status is distinct from 'confirmed' or p.withdrawn_at is not null or p.published_at>now() then
 update rooted_community.post_deliveries set status='suppressed',lease_until=null,lease_id=null where id=d.id;return null;end if;
 snapshot:=coalesce(d.payload,jsonb_build_object('email',s.email,'post_id',p.id,'subscriber_id',s.id,'kind',p.kind,'title',p.title,'excerpt',left(p.body,240)));
 if snapshot->>'email' is distinct from s.email then
 update rooted_community.post_deliveries set status='failed',lease_until=null,lease_id=null where id=d.id;return null;end if;
 update rooted_community.post_deliveries set status='leased',lease_until=now()+interval '2 minutes',lease_id=claim,
 first_attempt_at=coalesce(first_attempt_at,now()),payload=snapshot where id=d.id;
 return snapshot||jsonb_build_object('id',d.id,'lease',claim);
end;$$;
create function public.rooted_member_finish_delivery(p_id uuid,p_lease uuid,p_status text,p_provider text default null) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_status is null or p_status not in ('accepted','pending','failed') or (p_status='accepted' and (p_provider is null or length(p_provider) not between 1 and 200)) then return false;end if;
 update rooted_community.post_deliveries set status=p_status,
 lease_id=null,lease_until=case when p_status='pending' then now()+interval '2 minutes' else null end,
 provider_id=case when p_status='accepted' then p_provider else null end,
 accepted_at=case when p_status='accepted' then now() else null end
 where id=p_id and lease_id=p_lease and status='leased';
 return found;
end;$$;
revoke all on function public.rooted_member_claim_delivery(),public.rooted_member_finish_delivery(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.rooted_member_claim_delivery(),public.rooted_member_finish_delivery(uuid,uuid,text,text) to service_role;
commit;
