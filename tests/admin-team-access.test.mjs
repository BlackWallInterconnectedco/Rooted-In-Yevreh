import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';
const owner='11111111-1111-4111-8111-111111111111',editor='22222222-2222-4222-8222-222222222222';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/admin-auth-isolated',ROOTED_ADMIN_ENABLED:'true',ROOTED_PREVIEW_AUTH_URL:'https://vepavlocemglitiwnlai.supabase.co',ROOTED_PREVIEW_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_PREVIEW_USER_IDS:owner};
const change={action:'manage_team',change:'grant',email:'  Person@Example.test ',title:' Editor ',department:' Content '};
function fixture(role,{managed=true,dbRole=role==='owner'?'admin':'editor',withoutCookie=false}={}){
 const calls=[];
 const handler=createHandler({env,request:async(raw,opts)=>{
  const url=new URL(raw);calls.push({url,opts});
  const p=url.pathname;
  if(p==='/auth/v1/user')return Response.json({id:role==='owner'?owner:editor,email_confirmed_at:'today',app_metadata:{rooted_admin_role:role}});
  if(p.endsWith('user_roles'))return Response.json(dbRole?[{role:dbRole}]:[]);
  if(p.endsWith('studio_managed_support'))return Response.json(managed);
  if(p.endsWith('studio_manage_team'))return Response.json(true);
  if(p.endsWith('studio_team_roster'))return Response.json([{email:'person@example.test',active:true,title:'Editor',department:'Content'}]);
  if(p.endsWith('appointments'))return Response.json([{id:1}],{headers:{'Content-Range':'0-0/37'}});
  throw Error(p);
 }});
 return {calls,async call(query,body,origin='https://preview.example.test'){
  const out={};await handler({method:body?'POST':'GET',headers:{host:'preview.example.test',origin,'content-type':'application/json',cookie:withoutCookie?'':'__Host-rooted-studio=a.b.c'},query,body},{setHeader(){},status(n){out.status=n;return this;},json(j){out.body=j;}});
  return out;
 }};
}
test('owner can add a verified editor and set descriptive fields without assigning owner permissions',async()=>{
 const t=fixture('owner');assert.equal((await t.call(null,change)).status,200);
 assert.deepEqual(JSON.parse(t.calls.at(-1).opts.body),{p_action:'grant',p_email:'person@example.test',p_title:'Editor',p_department:'Content'});
 assert.equal((await t.call({tab:'team'})).body.rows[0].title,'Editor');
 assert.equal((await t.call(null,{...change,change:'owner'})).status,400);
});
test('editors cannot read visitor records or roster, or assign access',async()=>{
 const t=fixture('support');assert.equal((await t.call({tab:'session'})).body.role,'support');
 for(const tab of ['Meetings','Messages','Subscribers','team'])assert.equal((await t.call({tab})).status,403);
 assert.equal((await t.call(null,change)).status,403);
 assert.ok(!t.calls.some(x=>/roster|manage_team|appointments/.test(x.url.pathname)));
});
test('revoked team roles and unauthenticated users fail closed; cross-origin changes are blocked',async()=>{
 assert.equal((await fixture('support',{managed:false}).call({tab:'session'})).status,401);
 assert.equal((await fixture('support',{dbRole:null}).call({tab:'session'})).status,401);
 assert.equal((await fixture('owner',{dbRole:'editor'}).call({tab:'team'})).status,401);
 assert.equal((await fixture('owner',{withoutCookie:true}).call({tab:'team'})).status,401);
 const t=fixture('owner');assert.equal((await t.call(null,change,'https://another.example.test')).status,403);assert.equal(t.calls.length,0);
});
test('overview counts never retrieve contact fields',async()=>{
 const t=fixture('owner'),r=await t.call({tab:'Meetings',count:'1'});
 assert.deepEqual(r.body.rows,[]);assert.equal(r.body.total,37);
 assert.equal(t.calls.at(-1).url.searchParams.get('select'),'id');assert.equal(t.calls.at(-1).url.searchParams.get('limit'),'1');
});
