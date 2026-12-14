import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';
const id='11111111-1111-4111-8111-111111111111', draft='22222222-2222-4222-8222-222222222222';
const host='preview.example.test';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/admin-auth-isolated',ROOTED_ADMIN_ENABLED:'true',ROOTED_PREVIEW_AUTH_URL:'https://vepavlocemglitiwnlai.supabase.co',ROOTED_PREVIEW_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_PREVIEW_USER_IDS:id};
function setup({role='owner',rows=[{id:draft,revision:2}],options={},nil=false,expires=3600}={}){
 const calls=[];const route=createHandler({env:{...env,...options},now:()=>Date.parse('2026-12-14T03:00:00.000Z'),request:async(url,req)=>{
  calls.push({url,req});
  if(url.includes('grant_type=password'))return Response.json({access_token:'a.b.c',expires_in:expires});
  if(url.includes('/auth/v1/user'))return Response.json({id,email_confirmed_at:'2026-12-01',app_metadata:{rooted_admin_role:role}});
  if(url.includes('user_roles'))return Response.json([{role:role==='owner'?'admin':'editor'}]);
  if(url.includes('studio_drafts')||url.includes('studio_blog_preview_posts'))return Response.json(rows);
  throw Error('unexpected route');
 }});
 return {calls,async run(body,query){const out={headers:{}};await route({method:body?'POST':'GET',body,query,headers:{host,origin:'https://'+host,'content-type':'application/json',cookie:nil?'':'__Host-rooted-studio=a.b.c'}},{setHeader(k,v){out.headers[k]=v;},status(n){out.status=n;return this;},json(data){out.data=data;}});return out}};
}
const change={id:draft,revision:1,title:'Updated',body:'The edited text'};
test('edit accepts only named fields and requires the current owned draft revision',async()=>{const t=setup();assert.equal((await t.run({action:'update_blog',...change,published_at:'bad',author_id:'bad'})).status,200);const q=t.calls.at(-1);assert.match(q.url,new RegExp('id=eq.'+draft+'&author_id=eq.'+id));assert.match(q.url,/revision=eq.1&archived_at=is.null&published_at=is.null/);assert.deepEqual(JSON.parse(q.req.body),{revision:2,title:'Updated',body:'The edited text'});});
test('remove is an archive update, never a delete',async()=>{const t=setup();assert.equal((await t.run({action:'remove_blog',...change})).status,200);const call=t.calls.at(-1).req;assert.equal(call.method,'PATCH');assert.ok(JSON.parse(call.body).archived_at);});
test('preview publishing is explicit, owner only, and sets the published timestamp',async()=>{const owner=setup();assert.equal((await owner.run({action:'publish_blog',...change})).status,200);assert.ok(JSON.parse(owner.calls.at(-1).req.body).published_at);const support=setup({role:'support'});assert.equal((await support.run({action:'publish_blog',...change})).status,403);assert.ok(!support.calls.some(x=>x.req.method==='PATCH'));});
test('a stale or unauthorized ID discloses no draft and cannot change another one',async()=>{const t=setup({rows:[]});assert.equal((await t.run({action:'publish_blog',...change})).status,409);const anon=setup({nil:true});assert.equal((await anon.run({action:'remove_blog',...change})).status,401);assert.equal(anon.calls.length,0);});
test('draft list excludes published and archived rows; test posts stay signed-in and owner scoped',async()=>{const t=setup();assert.equal((await t.run(null,{tab:'drafts',kind:'blog'})).status,200);assert.match(t.calls.at(-1).url,/archived_at=is.null&published_at=is.null/);assert.equal((await t.run(null,{tab:'preview_blog'})).status,200);assert.match(t.calls.at(-1).url,/published_at=not.is.null.*author_id=eq./);assert.equal((await setup({nil:true}).run(null,{tab:'preview_blog'})).status,401);});
test('neither lifecycle writes nor test reading can reach non-isolated or production configs',async()=>{const options={VERCEL_GIT_COMMIT_REF:'dev/admin-dashboard-v1',SUPABASE_URL:'https://lnrmepkyvhxordxmaohp.supabase.co',ROOTED_ADMIN_PUBLISHABLE_KEY:'sb_publishable_fixture',ROOTED_ADMIN_USER_IDS:id};const t=setup({options});assert.equal((await t.run({action:'publish_blog',...change})).status,404);assert.equal((await t.run(null,{tab:'preview_blog'})).status,404);assert.ok(!t.calls.some(x=>x.req.method==='PATCH'));assert.equal((await setup({options:{VERCEL_ENV:'production'}}).run({action:'publish_blog',...change})).status,503);});

test('time gate uses the server clock, preserves scheduled state, and rejects past dates',async()=>{
 const t=setup(),publishAt='2026-12-15T03:00:00.000Z';
 assert.equal((await t.run({action:'schedule_blog',...change,publishAt})).status,200);
 assert.equal(JSON.parse(t.calls.at(-1).req.body).published_at,publishAt);
 assert.equal((await t.run({action:'schedule_blog',...change,publishAt:'2026-12-14T02:59:00.000Z'})).status,400);
 assert.equal((await t.run(null,{tab:'published_preview_site'})).status,200);
 assert.match(decodeURIComponent(t.calls.at(-1).url),/published_at=lte.2026-12-14T03:00:00.000Z/);
 assert.equal((await t.run({action:'schedule_blog',...change,publishAt,existingPost:true})).status,200);
 assert.match(decodeURIComponent(t.calls.at(-1).url),/published_at=gt.2026-12-14T03:00:00.000Z/);
});
test('published edits preserve date; removal archives; cancel clears only future dates',async()=>{
 const t=setup();
 assert.equal((await t.run({action:'update_post',...change})).status,200);
 assert.match(t.calls.at(-1).url,/published_at=not.is.null/);
 assert.equal(Object.hasOwn(JSON.parse(t.calls.at(-1).req.body),'published_at'),false);
 assert.equal((await t.run({action:'remove_post',...change})).status,200);
 assert.deepEqual(JSON.parse(t.calls.at(-1).req.body),{revision:2,archived_at:'2026-12-14T03:00:00.000Z',published_at:null});
 assert.equal((await t.run({action:'cancel_schedule',...change})).status,200);
 assert.match(decodeURIComponent(t.calls.at(-1).url),/published_at=gt.2026-12-14T03:00:00.000Z/);
 const supporter=setup({role:'support'});for(const action of ['update_post','remove_post','schedule_blog','cancel_schedule'])assert.equal((await supporter.run({action,...change})).status,403);
});
test('preview login cookie lasts up to an hour but never outlives the provider token',async()=>{
 const login={action:'login',email:'test@example.test',password:'synthetic only'};
 const longer=await setup({expires:7200}).run(login);
 assert.match(longer.headers['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict; Max-Age=3600$/);
 const shorter=await setup({expires:1800}).run(login);
 assert.match(shorter.headers['Set-Cookie'],/Max-Age=1800$/);
 assert.match((await setup({nil:true}).run({action:'logout'})).headers['Set-Cookie'],/Max-Age=0$/);
});
