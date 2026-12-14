// Explicitly run with a local PGlite installation. Never connects to Supabase.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { renderBlogPost } from '../assets/blog-layout.mjs';
const {PGlite}=await import(process.env.ROOTED_PGLITE_MODULE?pathToFileURL(process.env.ROOTED_PGLITE_MODULE).href:'@electric-sql/pglite');
const db=new PGlite();
const owner='cad00000-0000-4000-8000-000000000001', editor='cad00000-0000-4000-8000-000000000002';
const id='cad00000-0000-4000-8000-000000000011', other='cad00000-0000-4000-8000-000000000012', scheduled='cad00000-0000-4000-8000-000000000013';
const style={template:'scripture',templateCover:true,templateRatio:'portrait',font:'editorial',theme:'night',color:'gold',glass:true,
  writing:{title:'#F1C40F',body:'#FFFFFF',opacity:0,border:'none',titleAlign:'right',bodyAlign:'left',panel:{x:95,y:0},boxShape:{width:45,ratio:55}},
  blocks:[{type:'quote',text:'A fictional article.'}]};
const sql=(s,p=[])=>db.query(s,p);
const rows=async(s,p=[]) => (await sql(s,p)).rows;
async function as(role,actor=null,claim=null){
 await db.exec('reset role');
 await sql("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:actor,app_metadata:{rooted_admin_role:claim}})]);
 if(role)await db.exec('set role '+role);
}
const review=async(id,rev,kind='publish',date=null)=>(await rows('select public.rooted_review_article($1,$2,$3,$4) as result',[id,rev,kind,date]))[0].result;
const confirm=async(review,value=true)=>(await rows('select public.rooted_confirm_article($1,$2) as result',[review.review_id,value]))[0].result;
try{
 // Table shape and role/ownership policies mirror the observed production baseline.
 // Supabase Auth is represented by local synthetic JWT claims; no Auth or hosting is contacted.
 await db.exec(`
 create role anon;create role authenticated;create schema auth;
 grant usage on schema auth to anon,authenticated;
 create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean,raw_app_meta_data jsonb);
 create table public.studio_visitor_samples(id uuid primary key default gen_random_uuid());
 alter table public.studio_visitor_samples enable row level security;
 grant select on public.studio_visitor_samples to authenticated;
 create table public.user_roles(user_id uuid primary key,role text not null);
 create table public.studio_drafts(id uuid primary key default gen_random_uuid(),author_id uuid not null default auth.uid(),kind text not null,title text not null,body text not null,media_url text,created_at timestamptz not null default now());
 alter table public.user_roles enable row level security;
 alter table public.studio_drafts enable row level security;
 grant select on public.user_roles to authenticated;
 grant select,insert on public.studio_drafts to authenticated;
 create policy owner_read_samples on public.studio_visitor_samples for select to authenticated using((select auth.jwt()->'app_metadata'->>'rooted_admin_role')='owner' and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='admin'));
 create policy own_role on public.user_roles for select to authenticated using(user_id=(select auth.uid()));
 create policy studio_draft_read on public.studio_drafts for select to authenticated using(author_id=(select auth.uid()) and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and (role='admin' and auth.jwt()->'app_metadata'->>'rooted_admin_role'='owner' or role='editor' and auth.jwt()->'app_metadata'->>'rooted_admin_role'='support')));
 create policy studio_draft_insert on public.studio_drafts for insert to authenticated with check(author_id=(select auth.uid()) and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and (role='admin' and auth.jwt()->'app_metadata'->>'rooted_admin_role'='owner' or role='editor' and auth.jwt()->'app_metadata'->>'rooted_admin_role'='support')));
 `);
 await db.exec(await readFile(new URL('../database/client_blog_release.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../database/studio_team_permissions.sql',import.meta.url),'utf8'));
 await sql(`insert into auth.users values($1,'owner@example.invalid',now(),false,'{"rooted_admin_role":"owner"}'),($2,'editor@example.invalid',now(),false,'{"rooted_admin_role":"support"}')`,[owner,editor]);
 await sql("insert into public.user_roles values($1,'admin')",[owner]);
 await db.exec('insert into public.studio_visitor_samples default values');
 await as('authenticated',owner,'owner');
 assert.equal((await rows('select id from public.studio_visitor_samples')).length,1);
 await assert.rejects(sql('delete from public.studio_visitor_samples'),{code:'42501'});
 const team=(action,email,title,department)=>rows('select public.studio_manage_team($1,$2,$3,$4) as changed',[action,email,title,department]);
 assert.deepEqual(await team('revoke','owner@example.invalid','',''),[{changed:false}]);
 assert.deepEqual(await team('grant','editor@example.invalid','Writer','Editorial'),[{changed:true}]);
 assert.deepEqual(await team('update','editor@example.invalid','Studio Editor','Content'),[{changed:true}]);
 assert.deepEqual(await rows('select title,department from public.studio_team_roster()'),[{title:'Studio Editor',department:'Content'}]);
 await as('authenticated',editor,'support');
 async function draft(post,title,layout=style){await sql("insert into public.studio_drafts(id,kind,title,body,blog_layout) values($1,'blog',$2,'Fictional story',$3)",[post,title,JSON.stringify(layout)]);}
 await draft(other,'Editor draft');
 assert.deepEqual(await rows('select public.studio_managed_support() as member'),[{member:true}]);
 assert.deepEqual(await rows('select id from public.studio_visitor_samples'),[]);
 await assert.rejects(rows('select * from public.studio_team_roster()'),{code:'42501'});
 await assert.rejects(review(other,1),{code:'42501'});
 await as('authenticated',owner,'owner');
 assert.deepEqual(await rows('select id from public.studio_drafts'),[]);
 await assert.rejects(review(other,1),{code:'40001'});
 await draft(id,'Fictional styled cover');
 await draft(scheduled,'Fictional scheduled cover');
 const reviewData=await review(id,1);
 assert.deepEqual(reviewData.blog_layout.writing,{...style.writing,title:'#f1c40f',body:'#ffffff'});
 await assert.rejects(confirm(reviewData,false),{code:'22023'});
 await as('anon');
 assert.deepEqual(await rows('select * from public.rooted_public_articles()'),[]);
 await assert.rejects(rows('select * from public.studio_drafts'),{code:'42501'});
 await assert.rejects(confirm(reviewData),{code:'42501'});
 await as('authenticated',owner,'owner');
 const receipt=await confirm(reviewData);
 assert.deepEqual(await confirm(reviewData),receipt);
 const timing=await review(scheduled,1,'publish',new Date(Date.now()+86400000).toISOString());
 await confirm(timing);
 await as('anon');
 const [post]=await rows('select * from public.rooted_public_articles()');
 assert.equal(post.id,id);
 assert.deepEqual(Object.keys(post).sort(),['blog_layout','body','id','published_at','title']);
 const reviewHTML=renderBlogPost(reviewData,{immersive:true});
 const publicHTML=renderBlogPost(post,{immersive:true});
 assert.equal(publicHTML,reviewHTML);
 for(const fragment of ['data-blog-glass','data-panel-x="95"','data-panel-y="0"','#f1c40f','#ffffff','text-align:right','text-align:left','border:0','rgba(12,28,52,0)'])
  assert.ok(publicHTML.includes(fragment),fragment);
 assert.equal((await rows('select * from public.rooted_public_articles()')).length,1);
 await as('authenticated',owner,'owner');
 await sql("update public.studio_drafts set title='Edited fictional post',revision=2 where id=$1",[id]);
 await confirm(await review(id,2));
 await as('anon');
 assert.deepEqual(await rows('select id,title from public.rooted_public_articles()'),[{id,title:'Edited fictional post'}]);
 await as('authenticated',owner,'owner');
 await confirm(await review(id,2,'withdraw'));
 await as('anon');
 assert.deepEqual(await rows('select * from public.rooted_public_articles()'),[]);
 await as('authenticated',owner,'owner');
 assert.deepEqual(await team('revoke','editor@example.invalid','',''),[{changed:true}]);
 await as('authenticated',editor,'support');
 assert.deepEqual(await rows('select public.studio_managed_support() as member'),[{member:false}]);
 assert.deepEqual(await rows('select id from public.studio_drafts'),[]);
 await as(null);
 assert.deepEqual(await rows('select id from public.studio_drafts where id=$1',[other]),[{id:other}]);
 console.log('Disposable Postgres rehearsal passed: team grant/update/revoke with draft retention, read-only visitor boundary, owner-only review/publish, styled snapshot parity, unpublished and scheduled privacy, same-ID edit, withdrawal.');
}finally{await db.close();}
