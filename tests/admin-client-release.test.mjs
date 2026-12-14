import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';
import {createReader} from '../api/rooted-public-blog.mjs';
const host='rootedinyevreh.com',owner='11111111-1111-4111-8111-111111111111',post='22222222-2222-4222-8222-222222222222';
const env={VERCEL_ENV:'production',ROOTED_ADMIN_ENABLED:'true',ROOTED_STUDIO_CLIENT_ENABLED:'true',ROOTED_STUDIO_PUBLIC_BLOG:'true',
 ROOTED_ADMIN_PUBLISHABLE_KEY:'sb_publishable_fixture',SUPABASE_URL:'https://lnrmepkyvhxordxmaohp.supabase.co',ROOTED_ADMIN_USER_IDS:owner};
function mock(overrides={},role='owner'){
 const calls=[];const request=async(url,opts)=>{
  calls.push([url,opts]);
  if(url.endsWith('/user'))return Response.json({id:owner,email_confirmed_at:'2026-01-01',app_metadata:{rooted_admin_role:role}});
  if(url.includes('user_roles'))return Response.json([{role:role==='owner'?'admin':'editor'}]);
  if(url.endsWith('rooted_public_articles'))return Response.json([{id:post,title:'Approved',body:'Story',author_id:owner,secret:'not projected'}]);
  return Response.json({id:post});
 };
 async function run({reader=false,body,where=host,cookie=true,tab='session'}={}){
  const cfg={...env,...overrides};const handler=reader?createReader({env:cfg,request}):createHandler({env:cfg,request});
  const result={};await handler({method:body?'POST':'GET',query:{tab},headers:{host:where,origin:'https://'+where,'content-type':'application/json',cookie:cookie?'__Host-rooted-studio=a.b.c':''},body},{setHeader(){},status(n){result.status=n;return this;},json(j){result.data=j;}});return result;
 }
 return {run,calls};
}
test('production admin requires live host, feature flag, credentials and an authenticated account',async()=>{
 assert.equal((await mock().run({cookie:false})).status,401);
 assert.equal((await mock({ROOTED_STUDIO_CLIENT_ENABLED:'false'}).run()).status,503);
 assert.equal((await mock().run({where:'another.example.test'})).status,503);
 assert.equal((await mock().run()).data.scope,'client');
});
test('website publishing requires owner, a saved revision, and explicit review confirmation',async()=>{
 const c=mock();
 assert.equal((await c.run({body:{action:'review_site_article',id:post,revision:2,change:'publish'}})).status,200);
 assert.match(c.calls.at(-1)[0],/rooted_review_article$/);
 assert.equal((await c.run({body:{action:'confirm_site_article',review:post,confirm:false}})).status,400);
 assert.equal((await c.run({body:{action:'confirm_site_article',review:post,confirm:true}})).status,200);
 assert.match(c.calls.at(-1)[0],/rooted_confirm_article$/);
 assert.equal((await mock({},'support').run({body:{action:'confirm_site_article',review:post,confirm:true}})).status,403);
 assert.equal((await c.run({body:{action:'publish_blog',id:post,revision:2}})).status,404);
});
test('public reader disables itself elsewhere and never returns private fields or forwards authorization',async()=>{
 const c=mock();assert.equal((await c.run({reader:true,where:'preview.example.test'})).status,404);
 assert.equal(c.calls.length,0);
 const r=await c.run({reader:true});assert.equal(r.status,200);assert.equal(r.data.rows[0].title,'Approved');assert.ok(!('author_id' in r.data.rows[0]));assert.ok(!('secret' in r.data.rows[0]));
 assert.ok(!('Authorization' in c.calls.at(-1)[1].headers));
});
