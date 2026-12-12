import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';
const id='11111111-1111-4111-8111-111111111111', email='owner@example.test', origin='https://studio.example.test';
const env={ROOTED_ADMIN_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/admin-dashboard-v1',SUPABASE_URL:'https://lnrmepkyvhxordxmaohp.supabase.co',ROOTED_ADMIN_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_ADMIN_USER_IDS:id,ROOTED_ADMIN_ACCOUNT_SETUP:'true',ROOTED_ADMIN_AUTH_ORIGIN:origin,ROOTED_ADMIN_OWNER_EMAIL:email};
const change={action:'set_owner_password',flow:'invite',code:'x'.repeat(64),password:'synthetic-password-123'};
function setup({overrides={},failLink=false,user={},role='admin',recoverStatus=200}={}){
 const calls=[];const handler=createHandler({env:{...env,...overrides},request:async(url,opts)=>{
 const path=url.replace(env.SUPABASE_URL,'');calls.push([path,opts]);
 if(path==='/auth/v1/verify')return Response.json({access_token:'abc.def.ghi',refresh_token:'not-for-browser'},{status:failLink?403:200});
 if(path.startsWith('/auth/v1/recover?'))return Response.json({}, {status:recoverStatus});
 if(path==='/auth/v1/user'&&opts.method==='PUT')return Response.json({id});
 if(path==='/auth/v1/user')return Response.json({id,email,email_confirmed_at:'2026-01-01',app_metadata:{rooted_admin_role:'owner'},...user});
 if(path.startsWith('/rest/v1/user_roles?'))return Response.json(role?[{role}]:[]);
 if(path==='/auth/v1/logout?scope=local')return new Response(null,{status:204});
 throw Error('unexpected route');
 }});
 return {calls,async run(body,headers={}){const out={headers:{}};await handler({method:'POST',headers:{host:'studio.example.test',origin,'content-type':'application/json',...headers},body},{setHeader(k,v){out.headers[k]=v;},status(n){out.status=n;return this;},json(b){out.body=b;}});return out;}};
}
for(const flow of ['invite','recovery'])test(flow+' sets password for approved owner and does not disclose provider credentials',async()=>{const s=setup();const r=await s.run({...change,flow});assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true});assert.match(r.headers['Set-Cookie'],/Max-Age=0/);assert.deepEqual(JSON.parse(s.calls[0][1].body),{type:flow,token_hash:change.code});assert.equal(s.calls.at(-1)[0],'/auth/v1/logout?scope=local');assert.deepEqual(JSON.parse(s.calls.find(([,opt])=>opt.method==='PUT')[1].body),{password:change.password});});
test('expired link never writes',async()=>{const s=setup({failLink:true});assert.equal((await s.run(change)).status,400);assert.equal(s.calls.length,1);});
for(const options of [{user:{email:'other@example.test'}},{role:null},{user:{id:'99999999-9999-4999-8999-999999999999'}},{user:{app_metadata:{rooted_admin_role:'support'}},role:'editor'}])test('denies ineligible owner '+JSON.stringify(options),async()=>{const s=setup(options);assert.equal((await s.run(change)).status,400);assert.ok(!s.calls.some(([,o])=>o.method==='PUT'));});
test('disabled or wrong origin never reaches provider',async()=>{for(const o of [{ROOTED_ADMIN_ACCOUNT_SETUP:'false'},{ROOTED_ADMIN_AUTH_ORIGIN:'https://other.example.test'}]){const s=setup({overrides:o});assert.equal((await s.run(change)).status,503);assert.equal(s.calls.length,0);}const s=setup();assert.equal((await s.run(change,{origin:'https://other.example.test'})).status,403);assert.equal(s.calls.length,0);});
test('bad password, oversized password and invalid flow never consume link',async()=>{const s=setup();for(const input of [{password:'short'},{password:'🎵'.repeat(20)},{flow:'signup'}])assert.equal((await s.run({...change,...input})).status,400);assert.equal(s.calls.length,0);});
test('recovery only requests mail for configured owner with fixed callback and generic response',async()=>{const s=setup({recoverStatus:429});const unknown=await s.run({action:'request_recovery',email:'other@example.test'});assert.equal(s.calls.length,0);const own=await s.run({action:'request_recovery',email:' OWNER@example.test '});assert.deepEqual(own,unknown);assert.equal(s.calls[0][0],'/auth/v1/recover?redirect_to=https%3A%2F%2Fstudio.example.test%2Fadmin%2F');assert.deepEqual(JSON.parse(s.calls[0][1].body),{email});});

test('isolated branch rejects inherited production credentials',async()=>{const s=setup({overrides:{VERCEL_GIT_COMMIT_REF:'dev/admin-auth-isolated'}});assert.equal((await s.run(change)).status,503);assert.equal(s.calls.length,0);});
test('isolated branch rejects an attempt to point at the live project',async()=>{const s=setup({overrides:{VERCEL_GIT_COMMIT_REF:'dev/admin-auth-isolated',ROOTED_PREVIEW_AUTH_URL:env.SUPABASE_URL,ROOTED_PREVIEW_PUBLISHABLE_KEY:'sb_publishable_preview',ROOTED_PREVIEW_USER_IDS:id,ROOTED_PREVIEW_OWNER_EMAIL:email}});assert.equal((await s.run(change)).status,503);assert.equal(s.calls.length,0);});
