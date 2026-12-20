import test from 'node:test';
import assert from 'node:assert/strict';
import {handleSocial,seal} from '../lib/social-connections.mjs';
import {reviewPayload,prepareOrSend,mediaReady,finishMedia} from '../lib/meta-publishing.mjs';
const host='preview.example.test',owner='11111111-1111-4111-8111-111111111111',key=Buffer.alloc(32,65),account='1234567890';
const stamp=Date.parse('2026-12-20T12:00:00Z');
const env={ROOTED_SOCIAL_CONNECTIONS_ENABLED:'true',ROOTED_SOCIAL_PUBLISH_ENABLED:'true',ROOTED_SOCIAL_ORIGIN:'https://'+host,ROOTED_SOCIAL_VAULT_KEY:key.toString('hex'),ROOTED_META_GRAPH_VERSION:'v27.0',ROOTED_SOCIAL_MEDIA_HOSTS:'cdn.example.test',...Object.fromEntries(['FACEBOOK','INSTAGRAM'].flatMap(p=>[['ROOTED_'+p+'_CLIENT_ID','123456789'],['ROOTED_'+p+'_CLIENT_SECRET','test-secret'],['ROOTED_'+p+'_ACCOUNT_ID',account]]))};
const image='https://cdn.example.test/photo.jpg',video='https://cdn.example.test/reel.mp4';
const payload={provider:'facebook',kind:'text',caption:'Synthetic test caption'};
function harness({provider='facebook',enabled=true,role='owner',expired=false,fail=false,metaStatus='FINISHED'}={}){
 const rows=[],calls=[];let clock=stamp;
 const call=async(url,options)=>{
  if(url.includes('rooted_social_connections'))return Response.json([{account_id:account,account_label:'Test only',expires_at:new Date(stamp+(expired?-1000:3600000)).toISOString(),sealed_token:seal({access_token:'fixture-token'},key,'vault|'+host+'|'+owner+'|'+provider+'|'+account)}]);
  const params=new URL('https://example.test'+url).searchParams,id=params.get('id')?.slice(3);
  if(options.method==='POST'){const row=JSON.parse(options.body);if(rows.some(x=>x.digest===row.digest))return new Response(null,{status:409});rows.push(row);return new Response(null,{status:201});}
  const matching=rows.filter(x=>x.id===id&&x.provider===provider&&x.owner_id===owner&&(!params.has('state')||params.get('state')==='eq.'+x.state));
  if(options.method==='PATCH')for(const r of matching)Object.assign(r,JSON.parse(options.body));
  return Response.json(matching);
 };
 const request=async(url,opts)=>{calls.push({url,opts});assert.equal(opts.headers.Authorization,'Bearer fixture-token');if(fail)throw Error('synthetic timeout');if(url.endsWith('/feed'))return Response.json({id:'123_456'});if(url.endsWith('/photos'))return Response.json({id:'123',post_id:'123_456'});if(url.endsWith('/media'))return Response.json({id:'555'});if(url.endsWith('?fields=status_code'))return Response.json({status_code:metaStatus});if(url.endsWith('/media_publish'))return Response.json({id:'666'});throw Error('unexpected request '+url);};
 async function run(action,body={}){const out={};await handleSocial({action,body:{provider,...body},req:{headers:{host}},res:{setHeader(){},status(n){out.status=n;return this;},json(b){out.body=b;return b;}},env:{...env,ROOTED_SOCIAL_PUBLISH_ENABLED:String(enabled)},user:{id:owner,app_metadata:{rooted_admin_role:role}},token:'fixture-owner',call,request,now:()=>clock});return out;}
 return {run,rows,calls,advance:ms=>clock+=ms};
}
test('direct publishing validates supported captions, explicitly allowed public media and platform formats',()=>{
 assert.deepEqual(reviewPayload(payload,env),{...payload,mediaUrl:null});
 assert.equal(reviewPayload({...payload,provider:'instagram',kind:'image',mediaUrl:image},env).mediaUrl,image);
 for(const b of [{provider:'instagram'},{caption:'https://secret.vercel.app/a'},{caption:'https://site.test/?token=123'},{kind:'image',mediaUrl:'https://other.test/photo.jpg'},{kind:'image',mediaUrl:image+'?token=x'},{kind:'image',mediaUrl:'https://cdn.example.test/private/photo.jpg'},{kind:'reel',mediaUrl:image},{kind:'image',mediaUrl:'https://user:pass@cdn.example.test/photo.jpg'}])assert.throws(()=>reviewPayload({...payload,...b},env));
});
test('feature gates, owner role, expired token, and invalid review do not contact Meta',async()=>{
 for(const h of [harness({enabled:false}),harness({role:'support'}),harness({expired:true})]){
  assert.ok((await h.run('social_publish_review',payload)).status>=400);assert.equal(h.calls.length,0);assert.equal(h.rows.length,0);
 }
 const h=harness();assert.equal((await h.run('social_publish_confirm',{id:'invalid',confirm:true})).status,400);assert.equal(h.calls.length,0);
});
test('Facebook immutable review, consent, atomic claim and receipt prevent duplicate sends',async()=>{
 const h=harness(),r=await h.run('social_publish_review',payload),id=r.body.id;
 assert.equal(r.status,200);assert.equal(h.calls.length,0);assert.equal(r.body.review.account,account);assert.ok(!JSON.stringify(h.rows).includes(payload.caption));
 assert.equal((await h.run('social_publish_confirm',{id})).status,400);
 const results=await Promise.all([h.run('social_publish_confirm',{id,confirm:true,caption:'tampered'}),h.run('social_publish_confirm',{id,confirm:true})]);
 assert.equal(results.filter(x=>x.status===200).length,1);assert.equal(h.calls.length,1);assert.deepEqual(JSON.parse(h.calls[0].opts.body),{message:payload.caption});
 assert.equal((await h.run('social_publish_status',{id})).body.providerId,'123_456');
 assert.equal((await h.run('social_publish_review',payload)).status,409);
 assert.ok(!JSON.stringify(results).includes('fixture-token'));
});
test('expired review and uncertain Facebook delivery fail closed with no automatic repeat',async()=>{
 const stale=harness(),r=await stale.run('social_publish_review',payload);stale.advance(600001);assert.equal((await stale.run('social_publish_confirm',{id:r.body.id,confirm:true})).status,409);assert.equal(stale.calls.length,0);
 const h=harness({fail:true}),review=await h.run('social_publish_review',payload),id=review.body.id;
 assert.equal((await h.run('social_publish_confirm',{id,confirm:true})).status,502);assert.equal((await h.run('social_publish_status',{id})).body.state,'uncertain');
 assert.equal((await h.run('social_publish_confirm',{id,confirm:true})).status,409);assert.equal(h.calls.length,1);
});
test('Instagram prepares media separately, checks processing, and explicitly publishes once',async()=>{
 const h=harness({provider:'instagram'}),r=await h.run('social_publish_review',{kind:'reel',caption:'Fixture Reel',mediaUrl:video}),id=r.body.id;assert.equal(r.status,200);
 const prep=await h.run('social_publish_confirm',{id,confirm:true});assert.equal(prep.body.state,'prepared');assert.equal(h.calls.length,1);assert.deepEqual(JSON.parse(h.calls[0].opts.body),{caption:'Fixture Reel',media_type:'REELS',video_url:video});
 assert.equal((await h.run('social_publish_complete',{id})).status,400);
 const fin=await h.run('social_publish_complete',{id,confirm:true});assert.equal(fin.body.providerId,'666');assert.equal(fin.body.state,'submitted');
 assert.equal((await h.run('social_publish_complete',{id,confirm:true})).status,409);assert.equal(h.calls.length,3);
 const wait=harness({provider:'instagram',metaStatus:'IN_PROGRESS'}),b=await wait.run('social_publish_review',{kind:'image',caption:'Fixture photo',mediaUrl:image});await wait.run('social_publish_confirm',{id:b.body.id,confirm:true});
 assert.equal((await wait.run('social_publish_complete',{id:b.body.id,confirm:true})).body.state,'prepared');
 assert.equal((await wait.run('social_publish_complete',{id:b.body.id,confirm:true})).status,429);
});
test('Facebook Reel prepares only through exact upload endpoint then publishes upon explicit completion',async()=>{
 const p={id:'facebook',expected:account,v:'v27.0'},payload={kind:'reel',mediaUrl:video,caption:'Fixture'},access='fixture',calls=[];
 const request=async(url,opts)=>{calls.push({url,opts});if(url.includes('rupload')){assert.equal(opts.headers.file_url,video);assert.equal(opts.headers.Authorization,'OAuth fixture');return Response.json({success:true});}if(url.includes('?fields=status'))return Response.json({status:{video_status:'upload_complete'}});if(JSON.parse(opts.body).upload_phase==='start')return Response.json({video_id:'555',upload_url:'https://rupload.facebook.com/video-upload/v27.0/555'});return Response.json({success:true});};
 const r=await prepareOrSend({p,payload,access,request});assert.deepEqual(r,{state:'prepared',providerId:'555'});assert.equal((await mediaReady({p,providerId:r.providerId,access,request})).ready,true);assert.equal(await finishMedia({p,payload,providerId:r.providerId,access,request}),'555');
 assert.deepEqual(JSON.parse(calls.at(-1).opts.body),{video_id:'555',upload_phase:'finish',video_state:'PUBLISHED',description:'Fixture'});
 let received=0;await assert.rejects(prepareOrSend({p,payload,access,request:async()=>{received++;return Response.json({video_id:'555',upload_url:'https://unexpected.example.test/555'});}}),/unexpected/);assert.equal(received,1);
});
