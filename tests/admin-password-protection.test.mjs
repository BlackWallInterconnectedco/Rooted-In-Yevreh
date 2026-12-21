import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';

const id='11111111-1111-4111-8111-111111111111';
const host='preview.example.test', email='qa-owner@example.invalid', code='A'.repeat(43), token='test.session.jwt';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/rooted-social-video-studio',ROOTED_ADMIN_ENABLED:'true',ROOTED_PREVIEW_AUTH_URL:'https://vepavlocemglitiwnlai.supabase.co',ROOTED_PREVIEW_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_PREVIEW_USER_IDS:id,ROOTED_ADMIN_ACCOUNT_SETUP:'true',ROOTED_PREVIEW_OWNER_EMAIL:email,ROOTED_ADMIN_AUTH_ORIGIN:'https://'+host};
function setup({options={},role='owner',userEmail=email,confirmed=true,loginStatus=200,verifyStatus=200,updateStatus=200,recoverStatus=200}={}){
 const calls=[];
 const route=createHandler({env:{...env,...options},request:async(url,req)=>{
  calls.push({url,req});
  if(url.includes('grant_type=password'))return Response.json({access_token:token,expires_in:3600},{status:loginStatus});
  if(url.includes('/auth/v1/verify'))return Response.json({access_token:token},{status:verifyStatus});
  if(url.includes('/auth/v1/recover?'))return Response.json({},{status:recoverStatus});
  if(url.includes('/auth/v1/logout?'))return new Response(null,{status:204});
  if(url.endsWith('/auth/v1/user')&&req.method==='PUT')return Response.json({},{status:updateStatus});
  if(url.endsWith('/auth/v1/user'))return Response.json({id,email:userEmail,email_confirmed_at:confirmed?'2026-12-01':null,app_metadata:{rooted_admin_role:role}});
  if(url.includes('user_roles'))return Response.json([{role:role==='owner'?'admin':'editor'}]);
  throw Error('Unexpected fixture URL');
 }});
 return {calls,async run(body,{origin='https://'+host,cookie='',tab='session',site='same-origin'}={}){const out={headers:{}};await route({method:body?'POST':'GET',query:{tab},body,headers:{host,origin,'sec-fetch-site':site,'content-type':'application/json',cookie}},{setHeader(k,v){out.headers[k]=v;},status(n){out.status=n;return this;},json(data){out.data=data;}});return out;}};
}
const reset=(password='synthetic-long-1!')=>({action:'set_owner_password',flow:'recovery',code,password});
test('owner password setup rejects short, oversized UTF-8, malformed link and unsupported flow before contacting Auth',async()=>{
 for(const b of [reset('too-short'),reset('a'.repeat(73)),reset('é'.repeat(37)),{...reset(),code:'bad'},{...reset(),flow:'signup'}]){
  const h=setup();const r=await h.run(b);assert.equal(r.status,400);assert.equal(h.calls.length,0);assert.equal(r.headers['Set-Cookie'],undefined);
 }
});
test('password setup is isolated, same-origin and independently enabled',async()=>{
 assert.equal((await setup().run(reset(),{origin:'https://other.example.test'})).status,403);
 assert.equal((await setup().run(reset(),{site:'cross-site'})).status,403);
 for(const options of [{ROOTED_ADMIN_AUTH_ORIGIN:'https://other.example.test'},{ROOTED_ADMIN_ACCOUNT_SETUP:'false'},{ROOTED_PREVIEW_OWNER_EMAIL:''}]){const h=setup({options});assert.equal((await h.run(reset())).status,503);assert.equal(h.calls.length,0);}
});
test('invalid, wrong-owner and support recovery cannot update passwords or issue cookies',async()=>{
 for(const opts of [{verifyStatus:400},{userEmail:'another@example.invalid'},{role:'support'},{confirmed:false}]){
  const h=setup(opts);const r=await h.run(reset());assert.equal(r.status,400);assert.equal(r.headers['Set-Cookie'],undefined);assert.ok(!h.calls.some(c=>c.req.method==='PUT'));if(opts.verifyStatus!==400)assert.ok(h.calls.some(c=>c.url.includes('/logout?scope=local')));
 }
});
test('successful recovery changes only the verified owner password and revokes recovery session without returning bearer tokens',async()=>{
 const h=setup(),r=await h.run(reset());assert.equal(r.status,200);assert.deepEqual(r.data,{ok:true});assert.match(r.headers['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict; Max-Age=0$/);assert.ok(h.calls.every(c=>c.url.startsWith(env.ROOTED_PREVIEW_AUTH_URL+'/')));
 const put=h.calls.find(c=>c.req.method==='PUT');assert.deepEqual(JSON.parse(put.req.body),{password:reset().password});assert.equal(put.req.headers.Authorization,'Bearer '+token);assert.match(h.calls.at(-1).url,/logout\?scope=local/);
 const error=setup({updateStatus:422}),failed=await error.run(reset());assert.equal(failed.status,400);assert.match(error.calls.at(-1).url,/logout\?scope=local/);
});
test('reset request provides identical generic response for eligible and unknown accounts even on mail failure',async()=>{
 const h=setup({recoverStatus:500}),a=await h.run({action:'request_recovery',email}),b=await h.run({action:'request_recovery',email:'unknown@example.invalid'});assert.equal(a.status,200);assert.deepEqual(a.data,b.data);assert.equal(h.calls.length,1);assert.match(h.calls[0].url,/\/recover\?redirect_to=/);assert.deepEqual(JSON.parse(h.calls[0].req.body),{email});
});
test('wrong credentials, rate limited login and valid non-owner without role never receive a session cookie',async()=>{
 const b={action:'login',email,password:'synthetic-incorrect'};
 for(const [opts,status] of [[{loginStatus:400},401],[{loginStatus:429},429],[{role:'visitor'},403],[{confirmed:false},403]]){
  const h=setup(opts),r=await h.run(b);assert.equal(r.status,status);assert.equal(r.headers['Set-Cookie'],undefined);assert.ok(!JSON.stringify(r.data).includes(token));
 }
});
test('signed out and ambiguous duplicate session cookies fail closed',async()=>{
 const h=setup();assert.equal((await h.run(null)).status,401);assert.equal((await h.run(null,{cookie:'__Host-rooted-studio='+token+'; __Host-rooted-studio='+token})).status,401);assert.equal(h.calls.length,0);
});
