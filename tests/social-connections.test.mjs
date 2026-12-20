import test from 'node:test';
import assert from 'node:assert/strict';
import {handleSocial,seal,unseal,providers} from '../lib/social-connections.mjs';
import {exportSettings,fitVideo,exportFormat,MAX_VIDEO_BYTES} from '../assets/video-export.mjs';
const host='preview.example.test',owner='11111111-1111-4111-8111-111111111111',key='17'.repeat(32),clock=Date.parse('2026-12-20T12:00:00Z');
const base={ROOTED_SOCIAL_CONNECTIONS_ENABLED:'true',ROOTED_SOCIAL_ORIGIN:'https://'+host,ROOTED_SOCIAL_VAULT_KEY:key,ROOTED_META_GRAPH_VERSION:'v27.0'};
const env={...base,...Object.fromEntries(providers.flatMap(p=>['CLIENT_ID','CLIENT_SECRET','ACCOUNT_ID'].map(s=>['ROOTED_'+p.toUpperCase()+'_'+s,s==='ACCOUNT_ID'?'1234567890123':s==='CLIENT_ID'?'1234567890':'server-secret'])))};
function harness({config=env,role='owner',identity='1234567890123',scope,dbFail=false}={}){
 const calls=[],writes=[];
 const request=async(url,options)=>{
  calls.push({url,options});
  if(url==='https://api.instagram.com/oauth/access_token'){assert.equal(options.method,'POST');return Response.json({data:[{access_token:'private-short-token',user_id:'9988776655',permissions:scope||'instagram_business_basic,instagram_business_content_publish'}]});}
  if(url.startsWith('https://graph.instagram.com/access_token?')){assert.equal(new URL(url).searchParams.get('grant_type'),'ig_exchange_token');return Response.json({access_token:'private-access-token',expires_in:5183944});}
  if(url.includes('oauth/access_token')){const u=new URL(url);return Response.json({access_token:u.searchParams.has('fb_exchange_token')?'private-long-token':'private-short-token',expires_in:5183944});}
  if(url.includes('me/permissions'))return Response.json({data:['pages_show_list','pages_read_engagement','pages_manage_posts'].map(permission=>({permission,status:'granted'}))});
  if(url.includes('me/accounts'))return Response.json({data:[{id:identity,name:'Rooted test page',access_token:'private-page-token',tasks:['CREATE_CONTENT']}]});
  if(url.includes('graph.instagram.com'))return Response.json({data:[{user_id:identity,username:'Rooted test profile',account_type:'MEDIA_CREATOR'}]});
  throw Error('unexpected provider '+url);
 };
 const call=async(path,options)=>{calls.push({url:path,options});if(dbFail)return new Response('',{status:503});if(options.method==='POST'){writes.push(JSON.parse(options.body));return new Response(null,{status:201});}if(options.method==='DELETE')return new Response(null,{status:204});return Response.json([]);};
 async function run(action,body={},cookie='',who=owner){const out={headers:{}};await handleSocial({action,body,req:{headers:{host,cookie}},res:{setHeader(k,v){out.headers[k]=v;},status(n){out.status=n;return this;},json(b){out.body=b;return b;}},env:config,user:{id:who,app_metadata:{rooted_admin_role:role}},token:'owner-session',call,request,now:()=>clock});return out;}
 return {run,calls,writes};
}
test('social connection setup fails closed with missing secrets and excludes secret metadata from status',async()=>{
 const h=harness({config:{...base,ROOTED_SOCIAL_VAULT_KEY:''}}),status=await h.run('social_status');
 assert.equal(status.status,200);assert.equal(status.body.accounts.length,2);assert.ok(status.body.accounts.every(a=>!a.configured));
 assert.equal((await h.run('social_begin',{provider:'instagram'})).status,409);
 assert.equal(h.calls.length,0);
 const editor=harness({role:'support'});assert.equal((await editor.run('social_status')).status,403);
});
test('Facebook and Instagram consent endpoints bind owner/account, exact callback, state and encrypted token vault',async()=>{
 for(const provider of providers){
  const h=harness(),begin=await h.run('social_begin',{provider});
  assert.equal(begin.status,200,provider);let url=new URL(begin.body.url);assert.equal(url.protocol,'https:');assert.equal(url.searchParams.get('redirect_uri'),'https://'+host+'/admin/social-return.html');assert.ok(!url.href.includes('server-secret'));
  const state=url.searchParams.get('state'),cookie=begin.headers['Set-Cookie'].split(';')[0];
  assert.match(begin.headers['Set-Cookie'],/HttpOnly; SameSite=Strict/);assert.ok(!cookie.includes(state));
  const done=await h.run('social_finish',{state,code:'authorization-code'},cookie);
  assert.equal(done.status,200,provider+': '+JSON.stringify(done.body));assert.equal(done.body.account.account,'1234567890123');assert.equal(done.body.publishing,false);assert.equal(h.writes.length,1);
  assert.equal(h.writes[0].owner_id,owner);assert.equal(h.writes[0].provider,provider);assert.ok(!JSON.stringify(done.body).includes('private-'));assert.ok(!JSON.stringify(h.writes[0]).includes('private-'));
  const revealed=unseal(h.writes[0].sealed_token,Buffer.from(key,'hex'),'vault|'+host+'|'+owner+'|'+provider+'|1234567890123');
  assert.equal(revealed.access_token,provider==='facebook'?'private-page-token':'private-access-token');
  assert.equal(unseal(h.writes[0].sealed_token,Buffer.from(key,'hex'),'vault|another-host|'+owner+'|'+provider+'|1234567890123'),null);
 }
});
test('authorization refuses mismatched owner/state, account identity, missing granted scopes and unavailable vault',async()=>{
 for(const settings of [{identity:'not-configured'},{scope:'unrelated-scope'},{dbFail:true}]){
  const h=harness(settings),r=await h.run('social_begin',{provider:'instagram'}),state=new URL(r.body.url).searchParams.get('state'),cookie=r.headers['Set-Cookie'].split(';')[0];
  assert.equal((await h.run('social_finish',{state:'wrong',code:'abc'},cookie)).status,403);
  assert.equal((await h.run('social_finish',{state,code:'abc'},cookie,'22222222-2222-4222-8222-222222222222')).status,403);
  assert.ok([422,503].includes((await h.run('social_finish',{state,code:'abc'},cookie)).status));assert.equal(h.writes.length,0);
 }
});
test('token envelopes reject tampering, wrong key and wrong associated identity',()=>{
 const k=Buffer.from(key,'hex'),cipher=seal({token:'example'},k,'owner-a');assert.deepEqual(unseal(cipher,k,'owner-a'),{token:'example'});
 assert.equal(unseal(cipher,k,'owner-b'),null);assert.equal(unseal(cipher,Buffer.alloc(32),'owner-a'),null);assert.equal(unseal(cipher+'A',k,'owner-a'),null);
});
test('video export checks range, volume, finite duration, aspect ratio, and non-distorting fit',()=>{
 assert.deepEqual(exportSettings({ratio:'9:16',volume:20,start:1,end:3,duration:4}),{width:720,height:1280,volume:.2,start:1,end:3});
 assert.deepEqual(fitVideo(720,1280,1280,720),{x:0,y:437.5,w:720,h:405});
 const good={ratio:'16:9',volume:100,start:0,end:1,duration:4};
 for(const bad of [{ratio:'3:2'},{volume:101},{end:5},{start:-1},{end:.1},{end:181,duration:200},{duration:Infinity}])assert.throws(()=>exportSettings({...good,...bad}));
 assert.equal(MAX_VIDEO_BYTES,20971520);assert.equal(exportFormat({isTypeSupported:t=>t==='video/webm;codecs=vp8,opus'}),'video/webm;codecs=vp8,opus');
 assert.equal(exportFormat({isTypeSupported:()=>false}),null);
});
