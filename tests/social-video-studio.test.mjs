import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/admin-records.mjs';
import {channels,defaultSocialChoices,validatePlan,hasProtectedLink,stripProtectedLinks} from '../assets/social-studio.mjs';
import {socialIcon} from '../assets/social-brand-icons.mjs';
import {playableVideoUrl,videoRatios} from '../assets/studio-video-player.mjs';
import {videoDraftLayout,uploadPrivateVideo} from '../assets/video-studio.mjs';
const user='11111111-1111-4111-8111-111111111111',other='33333333-3333-4333-8333-333333333333',draft='22222222-2222-4222-8222-222222222222';
const asset=user+'/'+draft+'.mp4',host='preview.example.test';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/rooted-social-video-studio',ROOTED_ADMIN_ENABLED:'true',ROOTED_PREVIEW_AUTH_URL:'https://vepavlocemglitiwnlai.supabase.co',ROOTED_PREVIEW_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_PREVIEW_USER_IDS:user,ROOTED_VIDEO_EDIT_ENABLED:'true'};
function setup({options={},cookie=true,rows=[{id:draft,revision:2,media_url:null}]}={}){
 const calls=[];const route=createHandler({env:{...env,...options},request:async(url,req)=>{calls.push({url,req});if(url.endsWith('/user'))return Response.json({id:user,email_confirmed_at:'2026-01-01',app_metadata:{rooted_admin_role:'owner'}});if(url.includes('user_roles'))return Response.json([{role:'admin'}]);if(url.includes('studio_drafts'))return Response.json(rows);throw Error('unexpected route');}});
 return {calls,async run(body,query={tab:'session'}){const out={};await route({method:body?'POST':'GET',body,query,headers:{host,origin:'https://'+host,'content-type':'application/json',cookie:cookie?'__Host-rooted-studio=a.b.c':''}},{setHeader(){},status(n){out.status=n;return this;},json(data){out.data=data;}});return out;}};
}
test('social planner limits account authorization to Facebook and Instagram, supports manual channels, and rejects invalid plans',()=>{
 assert.deepEqual(channels.filter(c=>!c.manual).map(c=>c.id).sort(),['facebook','instagram']);
 assert.deepEqual(channels.map(c=>c.id),['tiktok','instagram','facebook','x','youtube','threads','linkedin','pinterest','snapchat']);
 assert.deepEqual(defaultSocialChoices,['tiktok','instagram','facebook']);
 for(const c of channels){assert.match(socialIcon(c.id),/<svg[^>]+viewBox="0 0 24 24"/);assert.equal(validatePlan({caption:'hello',choices:[c.id],overrides:{},planned:''}),'');}
 assert.equal(socialIcon('<script>'),'');assert.equal(socialIcon('constructor'),'');
 assert.deepEqual(channels.filter(c=>c.manual).map(c=>c.id),['tiktok','x','youtube','threads','linkedin','pinterest','snapchat']);
 assert.equal(validatePlan({caption:'Manual only',choices:['tiktok','youtube'],overrides:{},planned:''}),'');
 const plan={caption:'hello',choices:['facebook'],overrides:{},planned:''};
 assert.equal(validatePlan(plan),'');assert.match(validatePlan({...plan,choices:[]}),/channel/);assert.match(validatePlan({...plan,planned:'2020-01-01'}),/future/);
 assert.ok(hasProtectedLink('https://preview.vercel.app/post'));assert.ok(hasProtectedLink('https://example.com/file?token=abc'));
 assert.match(validatePlan({...plan,overrides:{facebook:'https://preview.vercel.app/draft'}}),/private/);
 assert.equal(stripProtectedLinks('See https://preview.vercel.app/draft today'),'See [private link removed] today');
});
test('video sources allow direct HTTPS MP4/WebM only and framing ratios are well defined',()=>{
 assert.equal(playableVideoUrl('https://example.com/video.mp4?x=1'),'https://example.com/video.mp4?x=1');
 for(const bad of ['javascript:alert(1)','http://example.com/a.mp4','https://u:p@example.com/a.mp4','https://example.com/video.html'])assert.equal(playableVideoUrl(bad),null);
 assert.equal(videoRatios['9:16'],'9 / 16');assert.equal(videoDraftLayout(asset).blocks[0].asset,asset);
});
test('new branch is isolated; it rejects missing preview config and never uses production project',async()=>{
 const t=setup();assert.equal((await t.run()).data.scope,'test');assert.ok(t.calls.every(x=>x.url.startsWith('https://vepavlocemglitiwnlai.supabase.co/')));
 assert.equal((await setup({options:{VERCEL_ENV:'production'}}).run()).status,503);
 assert.equal((await setup({options:{ROOTED_PREVIEW_AUTH_URL:'https://lnrmepkyvhxordxmaohp.supabase.co'}}).run()).status,503);
});
test('private video draft save binds asset to authenticated author, without publishing',async()=>{
 const make=layout=>({action:'save_draft',kind:'video',title:'Video',body:'Private',blog_layout:layout});
 const t=setup();assert.equal((await t.run(make(videoDraftLayout(asset)))).status,201);
 const data=JSON.parse(t.calls.at(-1).req.body);assert.equal(data.blog_layout.blocks[0].asset,asset);assert.ok(!('published_at' in data));
 const cross=setup();assert.equal((await cross.run(make(videoDraftLayout(other+'/'+draft+'.mp4')))).status,400);assert.ok(!cross.calls.some(x=>x.url.includes('studio_drafts')));
 assert.equal((await setup({cookie:false}).run(make(videoDraftLayout(asset)))).status,401);
});
test('video update is feature-gated, author/revision scoped, refuses stale and media-link mutation',async()=>{
 const b={action:'update_video',id:draft,revision:1,title:'Updated',body:'Private',blog_layout:videoDraftLayout(asset)};
 assert.equal((await setup({options:{ROOTED_VIDEO_EDIT_ENABLED:'false'}}).run(b)).status,404);
 const t=setup();assert.equal((await t.run(b)).status,200);assert.match(t.calls.at(-1).url,/author_id=eq\..*&kind=eq.video&revision=eq.1&archived_at=is.null&published_at=is.null/);
 assert.deepEqual(JSON.parse(t.calls.at(-1).req.body),{title:'Updated',body:'Private',blog_layout:videoDraftLayout(asset),revision:2});
 assert.equal((await setup({rows:[]}).run(b)).status,409);
 assert.equal((await setup().run({...b,media_url:'https://example.com/changed.mp4'})).status,422);
 const list=setup();await list.run(null,{tab:'drafts',kind:'video'});assert.match(list.calls.at(-1).url,/kind=eq.video&author_id=eq\./);
});
test('private uploads validate the exact isolated signed path and refuse altered destinations',async()=>{
 const file=new File(['video'],'test.mp4',{type:'video/mp4'});
 const url='https://vepavlocemglitiwnlai.supabase.co/storage/v1/object/upload/sign/rooted-preview-blog-media/'+asset+'?token=fixture';
 let sent=0;const request=async(got,opts)=>{assert.equal(got,url);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');sent++;return {ok:true};};
 assert.equal(await uploadPrivateVideo(file,'test',async()=>({asset,url}),request),asset);
 await assert.rejects(uploadPrivateVideo(file,'test',async()=>({asset,url:url.replace('vepavlocemglitiwnlai','evil')}),request),/verified/);
 assert.equal(sent,1);
});

test('account connection endpoints remain disabled without provider configuration, and require authenticated access',async()=>{
 const h=setup();const result=await h.run(null,{tab:'social_status'});
 assert.equal(result.status,200);assert.equal(result.data.publishing,false);assert.ok(result.data.accounts.every(x=>x.configured===false));
 assert.equal((await h.run({action:'social_begin',provider:'facebook'})).status,409);
 assert.equal((await setup({cookie:false}).run({action:'social_begin',provider:'facebook'})).status,401);
 assert.equal((await setup({cookie:false}).run({action:'social_finish',code:'abc',state:'wrong'})).status,401);
});
