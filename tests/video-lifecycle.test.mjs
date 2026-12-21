import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';
import {normalizeVideoSettings,normalizeVideoDraftLayout,videoDraftLayout,defaultVideoSettings,videoDraftAssets} from '../assets/video-draft.mjs';
import {captionLines} from '../assets/video-export.mjs';
import {uploadPrivateCover} from '../assets/video-studio.mjs';
const owner='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222', id='33333333-3333-4333-8333-333333333333';
const video=owner+'/44444444-4444-4444-8444-444444444444.mp4',poster=owner+'/55555555-5555-4555-8555-555555555555.jpg';
const project='https://vepavlocemglitiwnlai.supabase.co',host='preview.example.test',clock=Date.parse('2026-12-20T21:00:00Z');
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/rooted-social-video-studio',ROOTED_ADMIN_ENABLED:'true',ROOTED_PREVIEW_AUTH_URL:project,ROOTED_PREVIEW_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_PREVIEW_USER_IDS:owner,ROOTED_VIDEO_EDIT_ENABLED:'true',ROOTED_VIDEO_LIFECYCLE_ENABLED:'true'};
const settings={ratio:'9:16',volume:35,start:1,end:6.5,caption:'  Rooted in faith  ',posterAsset:poster};
const layout=videoDraftLayout(video,settings),input={action:'save_draft',id,kind:'video',title:'A fictional video',body:'Test content',media_url:'',blog_layout:layout};
function harness({config={},role='owner',actor=owner,member=true,noAsset=false,wrongMime=false,cookie=true}={}){
 const db=new Map(),calls=[];
 const request=async(url,opts)=>{
  calls.push({url,opts});assert.ok(url.startsWith(project+'/'),'No production traffic');
  if(url.endsWith('/auth/v1/user'))return Response.json({id:actor,email_confirmed_at:'2026-01-01',app_metadata:{rooted_admin_role:role}});
  if(url.includes('studio_managed_support'))return Response.json(member);
  if(url.includes('user_roles'))return Response.json([{role:role==='owner'?'admin':'editor'}]);
  if(url.includes('/object/info/authenticated/')){
   if(noAsset)return new Response(null,{status:404});
   return Response.json({content_type:wrongMime?'image/png':url.endsWith('.mp4')?'video/mp4':'image/jpeg',size:1600});
  }
  if(url.includes('studio_drafts')){
   const u=new URL(url),qs=u.searchParams,body=opts.body?JSON.parse(opts.body):null;
   if(opts.method==='POST'){if(db.has(body.id))return new Response(null,{status:409});const row={...body,author_id:actor,revision:1,archived_at:null,published_at:null};db.set(body.id,row);return Response.json([row],{status:201});}
   const rows=[...db.values()].filter(r=>(!qs.get('id')||qs.get('id')==='eq.'+r.id)&&r.author_id===actor&&(!qs.get('revision')||qs.get('revision')==='eq.'+r.revision)&&!r.archived_at&&!r.published_at);
   if(opts.method==='PATCH'){for(const row of rows)Object.assign(row,body);}
   return Response.json(rows);
  }
  throw Error('Unexpected '+url);
 };
 const route=createHandler({env:{...env,...config},request,now:()=>clock});
 async function run(body,query={tab:'drafts',kind:'video'},origin='https://'+host){const out={};await route({method:body?'POST':'GET',body,query,headers:{host,origin,'content-type':'application/json',cookie:cookie?'__Host-rooted-studio=a.b.c':''}},{setHeader(){},status(n){out.status=n;return this;},json(data){out.data=data;}});return out;}
 return {run,db,calls};
}
test('settings are normalized, persisted with the video and poster, and invalid metadata is rejected',()=>{
 assert.deepEqual(normalizeVideoSettings(null),defaultVideoSettings());
 assert.equal(layout.videoSettings.caption,'Rooted in faith');assert.deepEqual(videoDraftAssets(layout),[video,poster]);
 assert.deepEqual(normalizeVideoDraftLayout(JSON.parse(JSON.stringify(layout))),layout);
 for(const patch of [{ratio:'4:3'},{volume:101},{start:-1},{end:0.5},{caption:'x'.repeat(241)},{posterAsset:'https://other.test/x.jpg'}])assert.equal(normalizeVideoSettings({...settings,...patch}),null);
 assert.equal(normalizeVideoDraftLayout({...layout,blocks:[{type:'video',url:'https://example.test/test.mp4'}]}),null);
});
test('caption line layout wraps long words and truncates overflow inside the frame',()=>{
 const lines=captionLines('A beautiful day rooted in faith and creativity',s=>s.length,12);
 assert.ok(lines.every(l=>l.length<=12));assert.ok(lines.length<=4);assert.equal(captionLines('',s=>s.length,10).length,0);
 assert.ok(captionLines('x'.repeat(80),s=>s.length,10).at(-1).endsWith('…'));
});
test('private draft save requires existing correct-media owned assets and prevents a duplicate retry',async()=>{
 const h=harness(),r=await h.run(input);assert.equal(r.status,201);assert.equal(h.db.size,1);assert.equal(r.data.draft.id,id);
 assert.equal(h.calls.filter(x=>x.url.includes('/object/info/authenticated/')).length,2);
 const again=await h.run(input);assert.equal(again.status,200);assert.equal(again.data.recovered,true);assert.equal(h.db.size,1);
 assert.equal((await h.run({...input,title:'Different content'})).status,409);
 for(const opts of [{noAsset:true},{wrongMime:true}]){const t=harness(opts);assert.equal((await t.run(input)).status,422);assert.equal(t.db.size,0);}
 const t=harness();assert.equal((await t.run({...input,blog_layout:videoDraftLayout(video,{...settings,posterAsset:poster.replace(owner,other)})})).status,400);
 assert.equal((await t.run({...input,id:'not-a-uuid'})).status,400);
});
test('private video draft can be reopened, updated and archived without publishing or removing assets',async()=>{
 const h=harness();await h.run(input);const list=await h.run(null);assert.equal(list.data.rows.length,1);
 const reopened=list.data.rows[0];assert.deepEqual(reopened.blog_layout,layout);
 const update={...input,action:'update_video',id,revision:1,title:'Revised',blog_layout:videoDraftLayout(video,{...settings,volume:10})};
 assert.equal((await h.run(update)).status,200);assert.equal(h.db.get(id).revision,2);assert.equal(h.db.get(id).blog_layout.videoSettings.volume,10);
 assert.equal((await h.run(update)).status,409);
 assert.equal((await h.run({action:'archive_video',id,revision:1})).status,409);
 assert.equal((await h.run({action:'archive_video',id,revision:2})).status,200);
 assert.equal((await h.run(null)).data.rows.length,0);assert.equal(h.db.get(id).archived_at,new Date(clock).toISOString());assert.equal(h.db.get(id).published_at,null);
 assert.ok(h.calls.every(x=>x.opts.method!=='DELETE'));assert.equal(h.db.get(id).blog_layout.blocks[0].asset,video);
});
test('video lifecycle remains gated; anonymous, cross-origin and revoked editors fail closed',async()=>{
 const gated=harness({config:{ROOTED_VIDEO_LIFECYCLE_ENABLED:'false'}});
 assert.equal((await gated.run({action:'archive_video',id,revision:1})).status,404);
 assert.equal((await harness({cookie:false}).run(input)).status,401);
 assert.equal((await harness().run(input,undefined,'https://unrelated.test')).status,403);
 assert.equal((await harness({actor:other,role:'support',member:false}).run(input)).status,401);
 const t=harness();assert.equal((await t.run(null,{tab:'session'})).data.videoLifecycle,true);
});
test('cover upload sends only to exact isolated signed destination with no client auth headers',async()=>{
 const file=new File(['jpeg fixture'],'cover.jpg',{type:'image/jpeg'});
 const url=project+'/storage/v1/object/upload/sign/rooted-preview-blog-media/'+poster+'?token=fixture';
 let sent=0;const request=async(got,options)=>{assert.equal(got,url);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.headers['x-upsert'],'false');sent++;return Response.json({ok:true});};
 assert.equal(await uploadPrivateCover(file,'test',async(_q,b)=>{assert.equal(b.mime,'image/jpeg');return {url,asset:poster};},request),poster);
 await assert.rejects(uploadPrivateCover(file,'test',async()=>({asset:poster,url:url.replace('vepavlocemglitiwnlai','lnrmepkyvhxordxmaohp')}),request),/verified/);
 assert.equal(sent,1);
});
test('authenticated hosted-handler fixture saves and reopens the selected platform preset without altering original asset',async()=>{
 const t=harness();const selected=videoDraftLayout(video,{...settings,preset:'tiktok-video'});
 const r=await t.run({...input,blog_layout:selected});assert.equal(r.status,201);assert.equal(r.data.draft.blog_layout.videoSettings.preset,'tiktok-video');
 const rows=(await t.run(null)).data.rows;assert.equal(rows[0].blog_layout.videoSettings.preset,'tiktok-video');assert.equal(rows[0].blog_layout.blocks[0].asset,video);
 const forged={...selected,videoSettings:{...selected.videoSettings,preset:'youtube-wide'}};
 assert.equal((await harness().run({...input,blog_layout:forged})).status,400);
});
