import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';
const id='11111111-1111-4111-8111-111111111111';
const env={ROOTED_ADMIN_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/admin-dashboard-v1',SUPABASE_URL:'https://lnrmepkyvhxordxmaohp.supabase.co',ROOTED_ADMIN_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_ADMIN_USER_IDS:id};
const headers={host:'studio.example.invalid',origin:'https://studio.example.invalid','content-type':'application/json',cookie:'__Host-rooted-studio=abc.def.ghi'};
function setup(role='owner',dbRole=role==='owner'?'admin':'editor',overrides={}){
 const calls=[];
 const handler=createHandler({env:{...env,...overrides},request:async(url,opts)=>{
 calls.push({url,opts});
 if(url.includes('/auth/v1/user'))return Response.json({id,email_confirmed_at:'2026-01-01',app_metadata:{rooted_admin_role:role}});
 if(url.includes('/user_roles?'))return Response.json(dbRole?[{role:dbRole}]:[]);
 if(url.includes('/studio_drafts')&&opts.method==='POST')return Response.json([{id:'draft',...JSON.parse(opts.body)}],{status:201});
 return Response.json([],{headers:{'content-range':'*/0'}});
 }});
 return {calls,async run(req={}){const out={headers:{}};await handler({method:'GET',headers,query:{tab:'Meetings'},...req},{setHeader(k,v){out.headers[k]=v;},status(n){out.status=n;return this;},json(b){out.body=b;return b;}});return out;}};
}
test('disabled deployment refuses before network',async()=>{const s=setup('owner','admin',{ROOTED_ADMIN_ENABLED:'false'});assert.equal((await s.run()).status,503);assert.equal(s.calls.length,0);});
test('production refuses before network',async()=>{const s=setup('owner','admin',{VERCEL_ENV:'production'});assert.equal((await s.run()).status,503);assert.equal(s.calls.length,0);});
test('anonymous denied without network',async()=>{const s=setup();assert.equal((await s.run({headers:{}})).status,401);assert.equal(s.calls.length,0);});
test('revoked role denied',async()=>{const s=setup('owner',null);assert.equal((await s.run()).status,401);assert.equal(s.calls.length,2);});
test('support denied visitor records before query',async()=>{const s=setup('support');assert.equal((await s.run()).status,403);assert.equal(s.calls.length,2);});
test('owner reads only selected records',async()=>{const s=setup();const r=await s.run();assert.equal(r.status,200);assert.match(s.calls[2].url,/appointments\?select=/);assert.equal(r.headers['Cache-Control'],'private, no-store, max-age=0');});
test('reject arbitrary table names',async()=>{const s=setup();assert.equal((await s.run({query:{tab:'audit_logs'}})).status,400);assert.equal(s.calls.length,2);});
test('cross-origin draft write rejected',async()=>{const s=setup();assert.equal((await s.run({method:'POST',headers:{...headers,origin:'https://other.invalid'},body:{action:'save_draft'}})).status,403);assert.equal(s.calls.length,0);});
test('support saves own draft without client author override',async()=>{const s=setup('support');const r=await s.run({method:'POST',body:{action:'save_draft',kind:'blog',title:'Test',body:'Sample',author_id:'other',published_at:'now'}});assert.equal(r.status,201);assert.deepEqual(JSON.parse(s.calls[2].opts.body),{kind:'blog',title:'Test',body:'Sample',media_url:null});});
test('unsafe media link rejected',async()=>{const s=setup();assert.equal((await s.run({method:'POST',body:{action:'save_draft',kind:'video',title:'Test',body:'Sample',media_url:'javascript:alert(1)'}})).status,400);assert.equal(s.calls.length,2);});
test('support may list private drafts',async()=>{const s=setup('support');assert.equal((await s.run({query:{tab:'drafts',kind:'blog'}})).status,200);assert.match(s.calls[2].url,/studio_drafts\?/);});
