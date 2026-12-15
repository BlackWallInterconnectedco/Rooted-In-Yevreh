import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',object='33333333-3333-4333-8333-333333333333.png',host='rootedinyevreh.com',project='https://lnrmepkyvhxordxmaohp.supabase.co',bucket='rooted-client-blog-media';
const env={VERCEL_ENV:'production',ROOTED_ADMIN_ENABLED:'true',ROOTED_STUDIO_CLIENT_ENABLED:'true',ROOTED_ADMIN_PUBLISHABLE_KEY:'sb_publishable_fixture',SUPABASE_URL:project,ROOTED_ADMIN_USER_IDS:owner};
function fixture({role='owner',id=owner,member=true,wrongDestination=false}={}){
 const calls=[],headers={};const request=async(url,opts)=>{
 calls.push(url);
 if(url.endsWith('/auth/v1/user'))return Response.json({id,email_confirmed_at:'2026-01-01',app_metadata:{rooted_admin_role:role}});
 if(url.includes('studio_managed_support'))return Response.json(member);
 if(url.includes('user_roles'))return Response.json([{role:role==='owner'?'admin':'editor'}]);
 if(url.includes('/object/upload/sign/'))return Response.json({url:wrongDestination?'/object/upload/sign/wrong/path?token=x':new URL(url).pathname.replace('/storage/v1','')+'?token=fixture'});
 if(url.includes('/object/sign/'))return Response.json({signedURL:new URL(url).pathname.replace('/storage/v1','')+'?token=fixture'});
 throw Error('Unexpected request: '+url);
 };
 const handler=createHandler({env,request});
 async function run({body,asset,cookie=true,where=host}={}){
 let result={};await handler({method:body?'POST':'GET',body,query:{tab:'blog_media',asset},headers:{host:where,origin:'https://'+where,'content-type':'application/json',cookie:cookie?'__Host-rooted-studio=a.b.c':''}},{setHeader(k,v){headers[k]=v;},status(n){result.status=n;return this;},json(x){result.data=x;},end(){}});return result;
 }
 return {run,calls,headers};
}
const upload={action:'prepare_blog_upload',mime:'image/png',size:200};
test('production owner receives scoped upload grant and author-owned download',async()=>{
 const f=fixture(),r=await f.run({body:upload});assert.equal(r.status,200);assert.ok(r.data.asset.startsWith(owner+'/'));assert.match(r.data.url,/rooted-client-blog-media/);
 assert.equal((await f.run({asset:owner+'/'+object})).status,302);assert.ok(f.headers.Location.startsWith(project+'/storage/v1/object/sign/'+bucket+'/'+owner+'/'));
});
test('production media rejects cross-author reads, anonymous upload and unexpected storage destination',async()=>{
 const f=fixture();assert.equal((await f.run({asset:other+'/'+object})).status,404);assert.ok(!f.calls.some(x=>x.includes('/object/sign/')));
 assert.equal((await f.run({body:upload,cookie:false})).status,401);assert.equal((await f.run({body:{...upload,size:20971521}})).status,400);assert.equal((await fixture({wrongDestination:true}).run({body:upload})).status,503);
});
test('production managed editors can upload but revoked editors cannot',async()=>{
 assert.equal((await fixture({id:other,role:'support'}).run({body:upload})).status,200);
 assert.equal((await fixture({id:other,role:'support',member:false}).run({body:upload})).status,401);
});
