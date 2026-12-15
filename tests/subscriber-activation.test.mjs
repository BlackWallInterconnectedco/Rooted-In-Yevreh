import test from 'node:test';
import assert from 'node:assert/strict';
import {activateSubscriber,unsubscribeToken,verifyUnsubscribe,buildSubscriberMessages} from '../lib/subscriber-activation.mjs';
import {createUnsubscribe} from '../api/subscriber-unsubscribe.mjs';
const id='11111111-1111-4111-8111-111111111111',job='22222222-2222-4222-8222-222222222222',key='sb_secret_fixture',email='reader@example.invalid',recipients=['owner@example.invalid','editor@example.invalid'],base='https://fixture.invalid/rest/v1/';
const render=(title,body)=>'<html><body>'+title+' '+body+'</body></html>';
test('welcome message and individual staff notifications do not expose the distribution list',()=>{
 const m=buildSubscriberMessages({email,recipients,id,key,render});
 assert.deepEqual(m.map(x=>x.to),[[recipients[0]],[recipients[1]],[email]]);
 assert.ok(m[2].headers['List-Unsubscribe'].includes(unsubscribeToken(id,key)));
 assert.match(m[2].text,/subscription is active/);
});
test('unsubscribe tokens reject tampering and wrong signing keys',()=>{
 const t=unsubscribeToken(id,key);assert.equal(verifyUnsubscribe(t,key),id);
 assert.equal(verifyUnsubscribe(t+'a',key),null);assert.equal(verifyUnsubscribe(t,'other'),null);
 assert.equal(verifyUnsubscribe(t.replace(/^1/,'2'),key),null);
});
function activation({deliver=true,mailOK=true,recordOK=true}={}){
 const calls=[];
 const request=async(url,o)=>{
  calls.push({url,o});
  if(url.endsWith('rooted_subscribe_activate'))return Response.json(deliver?{deliver,job_id:job,subscriber_id:id,recipients}:{deliver:false});
  if(url.endsWith('/emails/batch'))return mailOK?Response.json({data:[{id:'1'},{id:'2'},{id:'3'}]}):new Response(null,{status:503});
  if(url.endsWith('rooted_subscribe_mark_sent'))return Response.json(recordOK);
  throw Error('Unexpected request');
 };
 return {calls,run:(emailKey='fixture')=>activateSubscriber({email,base,headers:{},dbKey:key,emailKey,render,request})};
}
test('activation delivers once per stable job and records provider receipts',async()=>{
 const f=activation();assert.equal(await f.run(),true);assert.equal(f.calls.length,3);
 assert.equal(f.calls[1].o.headers['Idempotency-Key'],'rooted-subscriber/'+job);
 assert.deepEqual(JSON.parse(f.calls[2].o.body),{p_job:job,p_receipts:['1','2','3']});
});
test('suppressed jobs do not send and mail failures never mark delivery',async()=>{
 const a=activation({deliver:false});assert.equal(await a.run(),true);assert.equal(a.calls.length,1);
 const b=activation({mailOK:false});assert.equal(await b.run(),false);assert.equal(b.calls.length,2);
 const c=activation({recordOK:false});assert.equal(await c.run(),false);
 const d=activation();assert.equal(await d.run(''),false);assert.equal(d.calls.length,1);
});
test('unsubscribe GET never writes; valid POST writes only the signed subscriber ID',async()=>{
 const calls=[],env={VERCEL_ENV:'production',ROOTED_SUBSCRIBER_ACTIVATION:'true',SUPABASE_URL:'https://lnrmepkyvhxordxmaohp.supabase.co',SUPABASE_SERVICE_ROLE_KEY:key};
 const handler=createUnsubscribe({env,request:async(url,o)=>{calls.push({url,o});return Response.json(true);}});
 const run=async(method,token,body)=>{let result={};await handler({method,query:{token},headers:{host:'rootedinyevreh.com','content-type':'application/x-www-form-urlencoded'},body},{setHeader(){},status(n){result.status=n;return this;},send(v){result.html=v;}});return result;};
 const t=unsubscribeToken(id,key);
 assert.equal((await run('GET',t)).status,200);assert.equal(calls.length,0);
 assert.equal((await run('POST',t+'x','List-Unsubscribe=One-Click')).status,400);
 assert.equal((await run('POST',t,'wrong=value')).status,400);assert.equal(calls.length,0);
 assert.equal((await run('POST',t,'List-Unsubscribe=One-Click')).status,200);
 assert.equal(calls.length,1);assert.deepEqual(JSON.parse(calls[0].o.body),{p_subscriber:id});
});
