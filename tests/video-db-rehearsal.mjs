// Disposable PostgreSQL rehearsal. No hosting network, production data, or real credentials.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.ROOTED_PGLITE_MODULE?pathToFileURL(process.env.ROOTED_PGLITE_MODULE).href:'@electric-sql/pglite');
const db=new PGlite();
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',editor='33333333-3333-4333-8333-333333333333';
const draft='44444444-4444-4444-8444-444444444444',foreign='55555555-5555-4555-8555-555555555555',support='66666666-6666-4666-8666-666666666666',published='77777777-7777-4777-8777-777777777777',receipt='88888888-8888-4888-8888-888888888888';
const query=(sql,params=[])=>db.query(sql,params),rows=async(sql,params=[]) => (await query(sql,params)).rows;
async function as(role,actor=null,claim=null){await db.exec('reset role');await query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:actor,app_metadata:{rooted_admin_role:claim}})]);if(role)await db.exec('set role '+role);}
try{
 await db.exec(`
 create role anon;create role authenticated;create schema auth;
 grant usage on schema auth to anon,authenticated;
 create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 create table auth.users(id uuid primary key);
 create table public.user_roles(user_id uuid primary key,role text not null);
 create table public.studio_drafts(id uuid primary key,author_id uuid not null default auth.uid(),kind text not null,title text not null,body text not null,media_url text,blog_layout jsonb,created_at timestamptz default now(),revision integer not null default 1,archived_at timestamptz,published_at timestamptz);
 alter table public.user_roles enable row level security;alter table public.studio_drafts enable row level security;
 grant select on public.user_roles to authenticated;grant select,insert,update(title,body,revision,blog_layout,archived_at,published_at) on public.studio_drafts to authenticated;
 create policy own_role on public.user_roles for select to authenticated using(user_id=(select auth.uid()));
 create function public.studio_managed_support() returns boolean language sql stable security invoker as $$select exists(select 1 from public.user_roles where user_id=auth.uid() and role='editor')$$;
 create policy draft_select on public.studio_drafts for select to authenticated using(author_id=auth.uid() and exists(select 1 from public.user_roles where user_id=auth.uid()));
 create policy draft_insert on public.studio_drafts for insert to authenticated with check(author_id=auth.uid() and exists(select 1 from public.user_roles where user_id=auth.uid()));
 -- Deliberately broad baseline blog write policy, to prove the added restrictive video boundary.
 create policy baseline_write on public.studio_drafts for update to authenticated using(author_id=auth.uid()) with check(author_id=auth.uid());
 `);
 for(const file of ['video-draft-edit-candidate.sql','social-connections-candidate.sql','social-publications-candidate.sql'])await db.exec(await readFile(new URL('../database/'+file,import.meta.url),'utf8'));
 await query("insert into auth.users values($1),($2),($3)",[owner,other,editor]);await query("insert into public.user_roles values($1,'admin'),($2,'admin'),($3,'editor')",[owner,other,editor]);
 await query("insert into public.studio_drafts(id,author_id,kind,title,body,published_at) values($1,$2,'video','Published fixture','fixture',now())",[published,owner]);
 await as('authenticated',owner,'owner');
 await query("insert into public.studio_drafts(id,kind,title,body,blog_layout) values($1,'video','Private fixture','fixture',$2)",[draft,JSON.stringify({videoSettings:{ratio:'9:16',volume:35,caption:'A fixture'}})]);
 assert.equal((await rows('select id from public.studio_drafts where id=$1',[draft])).length,1);
 await assert.rejects(query("insert into public.studio_drafts(id,author_id,kind,title,body) values($1,$2,'video','forged','fixture')",[foreign,other]),{code:'42501'});
 await as('authenticated',other,'owner');
 await query("insert into public.studio_drafts(id,kind,title,body) values($1,'video','Other fixture','fixture')",[foreign]);
 assert.deepEqual(await rows('select id from public.studio_drafts where id=$1',[draft]),[]);
 assert.deepEqual(await rows("update public.studio_drafts set title='forged',revision=2 where id=$1 returning id",[draft]),[]);
 await as('authenticated',owner,'owner');
 assert.deepEqual(await rows("update public.studio_drafts set title='edited',revision=2 where id=$1 and revision=1 returning revision",[draft]),[{revision:2}]);
 assert.deepEqual(await rows("update public.studio_drafts set title='stale',revision=2 where id=$1 and revision=1 returning revision",[draft]),[]);
 await assert.rejects(query("update public.studio_drafts set title='no revision' where id=$1",[draft]),{code:'42501'});
 assert.deepEqual(await rows("update public.studio_drafts set archived_at=now(),revision=3 where id=$1 and revision=2 returning revision",[draft]),[{revision:3}]);
 assert.deepEqual(await rows("update public.studio_drafts set title='archived edit',revision=4 where id=$1 returning id",[draft]),[]);
 assert.deepEqual(await rows("update public.studio_drafts set title='published edit',revision=2 where id=$1 returning id",[published]),[]);
 await as('authenticated',editor,'support');
 await query("insert into public.studio_drafts(id,kind,title,body) values($1,'video','Editor fixture','fixture')",[support]);
 assert.deepEqual(await rows('update public.studio_drafts set revision=2 where id=$1 returning revision',[support]),[{revision:2}]);
 await as(null);await query('delete from public.user_roles where user_id=$1',[editor]);
 await as('authenticated',editor,'support');assert.deepEqual(await rows('update public.studio_drafts set revision=3 where id=$1 returning revision',[support]),[]);
 assert.deepEqual(await rows('select * from public.rooted_social_connections'),[]);
 await as('authenticated',owner,'owner');
 await query("insert into public.rooted_social_connections(owner_id,provider,account_id,account_label,expires_at,sealed_token) values($1,'facebook','123','Fixture',now()+interval '1 hour',repeat('x',30))",[owner]);
 await query("insert into public.rooted_social_publications(id,owner_id,provider,account_id,digest,state,sealed_review,expires_at) values($1,$2,'facebook','123',repeat('a',64),'reviewed',repeat('x',30),now()+interval '10 minutes')",[receipt,owner]);
 await assert.rejects(query("update public.rooted_social_publications set state='submitted',provider_id='123' where id=$1",[receipt]),{code:'42501'});
 assert.deepEqual(await rows("update public.rooted_social_publications set state='sending' where id=$1 and state='reviewed' returning state",[receipt]),[{state:'sending'}]);
 assert.deepEqual(await rows("update public.rooted_social_publications set state='submitted',provider_id='123' where id=$1 and state='sending' returning state",[receipt]),[{state:'submitted'}]);
 await assert.rejects(query("update public.rooted_social_publications set state='reviewed',provider_id=null where id=$1",[receipt]),{code:'42501'});
 await as('authenticated',other,'owner');assert.deepEqual(await rows('select owner_id from public.rooted_social_connections'),[]);assert.deepEqual(await rows('select id from public.rooted_social_publications'),[]);
 await as('anon');await assert.rejects(rows('select id from public.studio_drafts'),{code:'42501'});await assert.rejects(rows('select id from public.rooted_social_publications'),{code:'42501'});
 console.log('Disposable PostgreSQL rehearsal PASS: owner/editor isolation, revoked editor, anonymous denial, exact revision, archive retention, published-video protection, encrypted vault isolation, irreversible receipt state.');
}finally{await db.close();}
