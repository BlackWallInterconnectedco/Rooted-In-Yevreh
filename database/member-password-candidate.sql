-- Separate subscriber credentials; never touches auth.users or Studio credentials.
begin;
create table rooted_community.member_credentials (
 subscriber_id uuid primary key references public.subscribers(id) on delete cascade,
 password_hash text not null check(password_hash ~ '^scrypt-v1:[0-9a-f]{32}:[0-9a-f]{128}$'),
 changed_at timestamptz not null default now()
);
alter table rooted_community.member_credentials enable row level security;
revoke all on rooted_community.member_credentials from public,anon,authenticated;
alter table rooted_community.login_challenges add column purpose text not null default 'legacy' check(purpose in ('legacy','password'));
create function public.rooted_member_password_begin(p_email text,p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return false;end if;
 select id into sid from public.subscribers where email=lower(btrim(p_email)) and status='confirmed' for update;
 if not found then return false;end if;
 if exists(select 1 from rooted_community.login_challenges where subscriber_id=sid and purpose='password' and created_at>now()-interval '60 seconds') then return false;end if;
 delete from rooted_community.login_challenges where subscriber_id=sid;
 insert into rooted_community.login_challenges(digest,subscriber_id,expires_at,purpose) values(p_digest,sid,now()+interval '15 minutes','password');
 return true;
end;$$;
create function public.rooted_member_password_set(p_digest text,p_hash text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if p_hash is null or p_hash !~ '^scrypt-v1:[0-9a-f]{32}:[0-9a-f]{128}$' then return false;end if;
 select c.subscriber_id into sid from rooted_community.login_challenges c join public.subscribers s on s.id=c.subscriber_id where c.digest=p_digest and c.purpose='password' and c.expires_at>now() and s.status='confirmed' for update of s;
 if not found then return false;end if;
 delete from rooted_community.login_challenges where digest=p_digest and subscriber_id=sid and purpose='password' and expires_at>now();
 if not found then return false;end if;
 insert into rooted_community.member_credentials(subscriber_id,password_hash) values(sid,p_hash)
 on conflict(subscriber_id) do update set password_hash=excluded.password_hash,changed_at=now();
 delete from rooted_community.login_challenges where subscriber_id=sid;
 delete from rooted_community.member_sessions where subscriber_id=sid;
 return true;
end;$$;
create function public.rooted_member_password_lookup(p_email text) returns text
language sql stable security definer set search_path='' as $$
 select c.password_hash from rooted_community.member_credentials c join public.subscribers s on s.id=c.subscriber_id where s.email=lower(btrim(p_email)) and s.status='confirmed'
$$;
create function public.rooted_member_password_session(p_email text,p_hash text,p_session text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if p_session is null or p_session !~ '^[0-9a-f]{64}$' or p_hash is null then return false;end if;
 select s.id into sid from public.subscribers s join rooted_community.member_credentials c on c.subscriber_id=s.id
 where s.email=lower(btrim(p_email)) and s.status='confirmed' and c.password_hash=p_hash for update of s;
 if not found then return false;end if;
 -- Recheck after acquiring the same subscriber lock used by password resets.
 if not exists(select 1 from rooted_community.member_credentials where subscriber_id=sid and password_hash=p_hash) then return false;end if;
 delete from rooted_community.member_sessions where subscriber_id=sid and expires_at<=now();
 insert into rooted_community.member_sessions(digest,subscriber_id,expires_at) values(p_session,sid,now()+interval '7 days');
 return true;
end;$$;
revoke all on function public.rooted_member_password_begin(text,text),public.rooted_member_password_set(text,text),public.rooted_member_password_lookup(text),public.rooted_member_password_session(text,text,text) from public,anon,authenticated;
grant execute on function public.rooted_member_password_begin(text,text),public.rooted_member_password_set(text,text),public.rooted_member_password_lookup(text),public.rooted_member_password_session(text,text,text) to service_role;
-- Legacy exchange must not consume a password setup token or bypass password authentication.
revoke execute on function public.rooted_member_begin(text,text),public.rooted_member_exchange(text,text) from service_role;
commit;
