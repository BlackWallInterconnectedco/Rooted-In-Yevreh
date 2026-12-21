import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSocialPlan,uploadSocialAsset} from '../assets/social-plan.mjs';
import {createHandler} from '../api/admin-records.mjs';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333',asset=owner+'/'+id+'.mp4';
const plan={caption:'Synthetic QA',choices:['tiktok','instagram'],overrides:{instagram:'Caption'},presets:{instagram:'instagram-feed'},preview:'instagram',planned:'2027-01-02T09:00:00.000Z',asset:null,assetName:''};
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/rooted-social-video-studio',ROOTED_ADMIN_ENABLED:'true',ROOTED_PREVIEW_AUTH_URL:'https://vepavlocemglitiwnlai.supabase.co',ROOTED_PREVIEW_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_PREVIEW_USER_IDS:owner};
function harness({role='owner',cookie=true,options={},rows=[],media={content_type:'video/mp4',size:64},stored=null}={}){
 const calls=[];
 const handler=createHandler({env:{...env,...options},request:async(url,req)=>{
  calls.push({url,req});
  if(url.endsWith('/auth/v1/user'))return Response.json({id:owner,email_confirmed_at:'2026-01-01',app_metadata:{rooted_admin_role:role}});
  if(url.includes('user_roles'))return Response.json([{role:role==='owner'?'admin':'editor'}]);
  if(url.includes('/object/info/'))return media?Response.json(media):new Response(null,{status:404});
  if(url.includes('/rooted_social_drafts'))return Response.json(req.method==='POST'||req.method==='PATCH'?rows:stored??rows);
  throw Error('Unexpected URL');
 }});
 return {calls,async run(body,query={tab:'social_drafts'},origin='https://preview.test'){const out={};await handler({method:body?'POST':'GET',query,body,headers:{host:'preview.test',origin,'content-type':'application/json',cookie:cookie?'__Host-rooted-studio=a.b.c':''}},{setHeader(){},status(n){out.status=n;return this;},json(data){out.data=data;}});return out;}};
}
const make=(p=plan,revision=null)=>({action:'save_social_draft',id,revision,plan:p});
test('strict social plan validates platform preset, unique channels, date and private asset without protected links',()=>{
 assert.deepEqual(normalizeSocialPlan(plan,owner),plan);
 assert.ok(normalizeSocialPlan({...plan,asset,assetName:'video.mp4'},owner));
 for(const bad of [{...plan,choices:['tiktok','tiktok']},{...plan,presets:{instagram:'tiktok-video'}},{...plan,planned:'2027-99-99T00:00:00.000Z'},{...plan,caption:'https://private.vercel.app/studio'},{...plan,overrides:{instagram:'https://a.com/?token=private'}},{...plan,asset:other+'/'+id+'.mp4',assetName:'test.mp4'},{...plan,asset,assetName:'../hidden.mp4'},{...plan,assetName:'x'},{...plan,unknown:'x'}])assert.equal(normalizeSocialPlan(bad,owner),null);
});
test('preview-only list and write require owner, same origin, active account and exact isolated project',async()=>{
 const h=harness();assert.equal((await h.run(null)).status,200);assert.match(h.calls.at(-1).url,new RegExp('owner_id=eq.'+owner));assert.match(h.calls.at(-1).url,/archived_at=is.null/);
 assert.equal((await harness({cookie:false}).run(make())).status,401);
 assert.equal((await harness({role:'support'}).run(make())).status,403);
 assert.equal((await harness({role:'support'}).run(null)).status,403);
 assert.equal((await harness().run(make(),undefined,'https://other.test')).status,403);
 assert.equal((await harness({options:{VERCEL_GIT_COMMIT_REF:'dev/admin-auth-isolated'}}).run(make())).status,404);
});
test('new draft and identical repeat are idempotent; conflicting repeat denied',async()=>{
 const row={id,plan,revision:1},h=harness({rows:[row]});
 assert.equal((await h.run(make())).status,201);
 assert.deepEqual(JSON.parse(h.calls.at(-1).req.body),{id,plan});assert.match(h.calls.at(-1).req.headers.Prefer,/ignore-duplicates/);
 assert.equal((await harness({stored:[row]}).run(make())).status,200);
 assert.equal((await harness({stored:[row]}).run(make({...plan,caption:'Changed'}))).status,409);
});
test('update and archive are revision-scoped and only private plans are modified',async()=>{
 const h=harness({rows:[{id,plan,revision:2}]});assert.equal((await h.run(make(plan,1))).status,200);
 assert.match(h.calls.at(-1).url,new RegExp('owner_id=eq.'+owner+'&archived_at=is.null&revision=eq.1'));assert.deepEqual(JSON.parse(h.calls.at(-1).req.body),{plan,revision:2});
 assert.equal((await harness().run(make(plan,1))).status,409);
 assert.equal((await h.run({action:'archive_social_draft',id,revision:1})).status,200);const body=JSON.parse(h.calls.at(-1).req.body);assert.equal(body.revision,2);assert.ok(body.archived_at);assert.deepEqual(Object.keys(body).sort(),['archived_at','revision']);
});
test('private attachment is verified by stored MIME, bytes and author before save',async()=>{
 const p={...plan,asset,assetName:'clip.mp4'},h=harness({rows:[{id,plan:p,revision:1}]});assert.equal((await h.run(make(p))).status,201);assert.ok(h.calls.some(c=>c.url.includes('/object/info/authenticated/rooted-preview-blog-media/'+asset)));
 for(const media of [null,{content_type:'image/png',size:10},{content_type:'video/mp4',size:20971521}])assert.equal((await harness({media}).run(make(p))).status,422);
 assert.equal((await harness().run(make({...p,asset:other+'/'+id+'.mp4'}))).status,422);
});
test('signed upload pins project, bucket, path, extension and token without leaking auth headers',async()=>{
 const file=new File(['synthetic'],'clip.mp4',{type:'video/mp4'}),url='https://vepavlocemglitiwnlai.supabase.co/storage/v1/object/upload/sign/rooted-preview-blog-media/'+asset+'?token=test';let calls=0;
 const req=async(u,o)=>{calls++;assert.equal(u,url);assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.deepEqual(o.headers,{'x-upsert':'false'});return {ok:true};};
 assert.equal(await uploadSocialAsset(file,async()=>({asset,url}),req),asset);
 await assert.rejects(uploadSocialAsset(file,async()=>({asset,url:url.replace('supabase.co','example.test')}),req));
 assert.equal(calls,1);
});
