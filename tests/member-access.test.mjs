import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createMembers} from '../api/rooted-members.mjs';
const host='rootedinyevreh.com',site='https://'+host,project='https://lnrmepkyvhxordxmaohp.supabase.co',post='11111111-1111-4111-8111-111111111111',token='a'.repeat(43),email='member@example.invalid';
const env={VERCEL_ENV:'production',ROOTED_MEMBER_ENABLED:'true',SUPABASE_URL:project,SUPABASE_service_role_key:'sb_secret_fixture',RESEND_API_KEY:'fixture'};
const hash=t=>createHash('sha256').update(t).digest('hex');
const row={id:post,kind:'blog',title:'Reflection',excerpt:'Preview',body:'Member-only story',media_url:'https://example.invalid/media',blog_layout:{blocks:[]},published_at:'2026-12-15T00:00:00Z'};
function fixture({active=false,eligible=true,exchange=true,quota=true,enabled=true}={}){
 const calls=[];
 const request=async(url,o)=>{
  calls.push({url,o});
  if(url.endsWith('/rooted_member_catalog'))return Response.json({member:active,rows:[row]});
  if(url.endsWith('/consume_form_quota'))return Response.json(quota);
  if(url.endsWith('/rooted_member_begin'))return Response.json(eligible);
  if(url.endsWith('/rooted_member_exchange'))return Response.json(exchange);
  if(url.endsWith('/rooted_member_comments'))return Response.json(active?[]:null);
  if(url.endsWith('/rooted_member_comment'))return Response.json(post);
  if(url.endsWith('/rooted_member_logout'))return Response.json(true);
  if(url==='https://api.resend.com/emails')return Response.json({id:'mock'});
  throw Error('unexpected request');
 };
 const handler=createMembers({env:{...env,ROOTED_MEMBER_ENABLED:String(enabled)},request});
 const run=async({body,query={},session=false,origin=site,hostname=host}={})=>{
  let result={headers:{}};await handler({method:body?'POST':'GET',query,body,headers:{host:hostname,origin,'content-type':'application/json',...(session?{cookie:'__Host-rooted-member='+token}:{})}},{setHeader(k,v){result.headers[k]=v;},status(n){result.status=n;return this;},json(j){result.data=j;}});return result;
 };
 return {run,calls};
}
test('disabled gate and unrelated host fail closed',async()=>{
 const a=fixture({enabled:false}),b=fixture();
 assert.equal((await a.run()).status,503);assert.equal((await b.run({hostname:'preview.invalid'})).status,503);assert.equal(a.calls.length+b.calls.length,0);
});
test('public catalog explicitly omits private body and media even if RPC includes them',async()=>{
 const f=fixture();const r=await f.run({query:{post}});assert.equal(r.status,200);assert.equal(r.data.member,false);assert.equal(r.data.rows[0].body,undefined);assert.equal(r.data.rows[0].media_url,undefined);assert.equal(r.data.rows[0].blog_layout,undefined);
});
test('member catalog forwards only hashed session and preserves full content',async()=>{
 const f=fixture({active:true});const r=await f.run({session:true,query:{post}});assert.equal(r.data.rows[0].body,row.body);assert.equal(JSON.parse(f.calls[0].o.body).p_session,hash(token));assert.match(r.headers['Cache-Control'],/no-store/);
});
test('sign-in sends a one-use link only for eligible members and preserves the requested post',async()=>{
 const a=fixture(),b=fixture({eligible:false}),body={action:'begin',email,post};
 const r=await a.run({body});const s=await b.run({body});assert.deepEqual(r.data,s.data);assert.equal(a.calls.length,3);assert.equal(b.calls.length,2);
 const mail=JSON.parse(a.calls[2].o.body),match=mail.text.match(/#login=([A-Za-z0-9_-]{43})&post=/);assert.ok(match);assert.ok(mail.text.includes(post));assert.deepEqual(mail.to,[email]);assert.equal(JSON.parse(a.calls[1].o.body).p_digest,hash(match[1]));
});
test('cross-origin and rate-limited login attempts do not send mail',async()=>{
 const f=fixture({quota:false});assert.equal((await f.run({body:{action:'begin',email},origin:'https://elsewhere.invalid'})).status,403);assert.equal(f.calls.length,0);assert.equal((await f.run({body:{action:'begin',email}})).status,429);assert.equal(f.calls.length,1);
});
test('exchange returns an HttpOnly secure session only when the database accepts the token',async()=>{
 const f=fixture(),bad=fixture({exchange:false});const r=await f.run({body:{action:'exchange',token}});assert.equal(r.status,200);assert.match(r.headers['Set-Cookie'],/^__Host-rooted-member=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800$/);assert.equal(JSON.parse(f.calls[0].o.body).p_digest,hash(token));assert.equal((await bad.run({body:{action:'exchange',token}})).status,401);
});
test('comment requires member cookie and explicit agreement; logout removes cookie',async()=>{
 const f=fixture({active:true}),body={action:'comment',post,name:'Reader',body:'Thank you',request_id:post,rules:true};
 assert.equal((await f.run({body})).status,401);assert.equal((await f.run({body:{...body,rules:false},session:true})).status,400);assert.equal((await f.run({body,session:true})).status,200);
 assert.equal((await f.run({query:{tab:'comments',post}})).status,401);assert.equal((await f.run({query:{tab:'comments',post},session:true})).status,200);assert.match((await f.run({body:{action:'logout'},session:true})).headers['Set-Cookie'],/Max-Age=0/);
});
