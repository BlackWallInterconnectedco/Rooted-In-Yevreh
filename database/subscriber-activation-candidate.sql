-- Candidate: atomic consent activation and durable signup notifications.
-- No existing subscribers are changed by this migration.
begin;
create schema if not exists rooted_community;
revoke all on schema rooted_community from public,anon,authenticated;
create table rooted_community.signup_jobs (
 id uuid primary key default gen_random_uuid(),
 subscriber_id uuid not null unique references public.subscribers(id) on delete cascade,
 recipients text[] not null check(cardinality(recipients) between 1 and 98),
 created_at timestamptz not null default now(),
 sent_at timestamptz,
 provider_receipts jsonb
);
alter table rooted_community.signup_jobs enable row level security;
revoke all on rooted_community.signup_jobs from public,anon,authenticated;
create or replace function public.rooted_subscribe_activate(p_email text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.subscribers%rowtype; j rooted_community.signup_jobs%rowtype; team text[];
begin
 if p_email is null or p_email<>lower(btrim(p_email)) or char_length(p_email)>254
 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
  raise exception 'Invalid email' using errcode='22023';
 end if;
 insert into public.subscribers(email,status) values(p_email,'confirmed') on conflict(email) do nothing;
 select * into s from public.subscribers where email=p_email for update;
 -- An unsubscribe is never silently reversed by another public form submission.
 if s.status='unsubscribed' then return jsonb_build_object('deliver',false);end if;
 if s.status='pending' then
  update public.subscribers set status='confirmed',consent_at=now() where id=s.id;
 end if;
 select array_agg(distinct lower(u.email) order by lower(u.email)) into team
 from auth.users u join public.user_roles r on r.user_id=u.id
 where u.email_confirmed_at is not null and coalesce(u.is_anonymous,false)=false and u.email is not null
 and ((r.role='admin' and u.raw_app_meta_data->>'rooted_admin_role'='owner')
 or (r.role='editor' and u.raw_app_meta_data->>'rooted_admin_role'='support' and exists(
  select 1 from studio_private.team_members m where m.user_id=u.id and m.active)));
 if team is null or cardinality(team)>98 then
  raise exception 'No safe notification recipient set' using errcode='55000';
 end if;
 insert into rooted_community.signup_jobs(subscriber_id,recipients) values(s.id,team)
 on conflict(subscriber_id) do nothing;
 select * into j from rooted_community.signup_jobs where subscriber_id=s.id;
 -- Stable batch idempotency; old ambiguous jobs remain available for manual reconciliation.
 -- Never retry sending subscriber data to a changed or revoked roster.
 if j.sent_at is not null or j.created_at<now()-interval '23 hours' or j.recipients<>team then
  return jsonb_build_object('deliver',false);
 end if;
 return jsonb_build_object('deliver',true,'job_id',j.id,'subscriber_id',s.id,'recipients',j.recipients);
end;$$;
revoke all on function public.rooted_subscribe_activate(text) from public,anon,authenticated;
grant execute on function public.rooted_subscribe_activate(text) to service_role;
create or replace function public.rooted_subscribe_mark_sent(p_job uuid,p_receipts jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if jsonb_typeof(p_receipts) is distinct from 'array' or jsonb_array_length(p_receipts)<2 then return false;end if;
 update rooted_community.signup_jobs set sent_at=now(),provider_receipts=p_receipts
 where id=p_job and sent_at is null and jsonb_array_length(p_receipts)=cardinality(recipients)+1;
 return found or exists(select 1 from rooted_community.signup_jobs where id=p_job and sent_at is not null);
end;$$;
revoke all on function public.rooted_subscribe_mark_sent(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rooted_subscribe_mark_sent(uuid,jsonb) to service_role;
create or replace function public.rooted_subscribe_opt_out(p_subscriber uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.subscribers set status='unsubscribed' where id=p_subscriber and status<>'unsubscribed';
 return true;
end;$$;
revoke all on function public.rooted_subscribe_opt_out(uuid) from public,anon,authenticated;
grant execute on function public.rooted_subscribe_opt_out(uuid) to service_role;
commit;
