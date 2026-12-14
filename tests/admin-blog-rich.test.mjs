import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeBlogLayout,renderBlogPost} from '../assets/blog-layout.mjs';
import {createHandler} from '../api/admin-records.mjs';
const uid='11111111-1111-4111-8111-111111111111',file=uid+'/22222222-2222-4222-8222-222222222222.gif';
const origin='https://vepavlocemglitiwnlai.supabase.co';
const layout={font:'editorial',color:'plum',theme:'night',blocks:[{type:'banner',asset:file,alt:'Decorative image'},{type:'video',url:'https://example.com/clip.mp4',caption:'Watch this'},{type:'audio',url:'https://example.com/mood.mp3'}]};
const post={title:'A < test',body:'Modeled body',blog_layout:layout};
test('rich design and uploaded asset survive canonical normalization',()=>{const x=normalizeBlogLayout(layout);assert.equal(x.theme,'night');assert.equal(x.blocks[0].asset,file);assert.equal(x.blocks[2].type,'audio');});
test('explicit alt, protocol, type and safe styling constraints are enforced',()=>{for(const blocks of [[{type:'photo',url:'https://x.test/a.jpg'}],[{type:'video',url:'javascript:boom()'}],[{type:'audio',asset:file}],[{type:'photo',alt:'x',url:'https://bob:secret@x.test/a.jpg'}]])assert.equal(normalizeBlogLayout({...layout,blocks}),null);assert.equal(normalizeBlogLayout({...layout,color:'red;background:url()'}),null);});
test('article escapes text and embedded audio/video require an explicit play action',()=>{const x=renderBlogPost(post);assert.match(x,/A &lt; test/);assert.match(x,/<video controls/);assert.match(x,/<audio controls/);assert.match(x,/tab=blog_media/);assert.ok(!x.includes('autoplay'));});
test('email renders media links, no embedded audio/video or sending control',()=>{const x=renderBlogPost(post,{email:true});assert.doesNotMatch(x,/<(audio|video)/);assert.match(x,/Watch this/);assert.match(x,/No subscribers have been contacted/);});
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'dev/admin-auth-isolated',ROOTED_ADMIN_ENABLED:'true',ROOTED_PREVIEW_AUTH_URL:origin,ROOTED_PREVIEW_PUBLISHABLE_KEY:'sb_publishable_test',ROOTED_PREVIEW_USER_IDS:uid};
function setup(opts={}){const calls=[];const fn=createHandler({env:{...env,...opts.env},request:async(url,o)=>{
 calls.push({url,o});
 if(url.includes('/auth/v1/user'))return Response.json({id:uid,email_confirmed_at:'2026-01-01',app_metadata:{rooted_admin_role:'owner'}});
 if(url.includes('user_roles'))return Response.json([{role:'admin'}]);
 if(url.includes('/object/upload/sign/'))return Response.json({url:opts.malicious?'https://bad.test/?token=x':url.split('/storage/v1')[1]+'?token=synthetic'});
 if(url.includes('/object/sign/'))return Response.json({signedURL:url.split('/storage/v1')[1]+'?token=synthetic'});
 if(url.includes('studio_blog_preview_posts'))return Response.json([]);
 if(url.includes('studio_drafts'))return Response.json([{id:uid,revision:2}]);
 throw Error('unexpected route');
 }});return {calls,async run({body,query,anon=false}){const out={headers:{}};await fn({method:body?'POST':'GET',body,query,headers:{host:'test.example',origin:'https://test.example','content-type':'application/json',cookie:anon?'':'__Host-rooted-studio=a.b.c'}},{setHeader(k,v){out.headers[k]=v},status(n){out.status=n;return this;},json(v){out.body=v},end(){}});return out}};
}
test('scoped upload grant verifies size, MIME, principal and response destination',async()=>{const t=setup();assert.equal((await t.run({body:{action:'prepare_blog_upload',mime:'image/svg+xml',size:200}})).status,400);assert.equal((await t.run({body:{action:'prepare_blog_upload',mime:'video/mp4',size:21000000}})).status,400);
 const okay=await t.run({body:{action:'prepare_blog_upload',mime:'image/gif',size:200}});assert.equal(okay.status,200);assert.ok(okay.body.asset.startsWith(uid+'/'));assert.match(okay.body.asset,/\.gif$/);assert.equal(new URL(okay.body.url).origin,origin);
 const bad=await setup({malicious:true}).run({body:{action:'prepare_blog_upload',mime:'image/gif',size:200}});assert.equal(bad.status,503);});
test('media download and test blog require Studio session; route uses only isolated project',async()=>{const t=setup();assert.equal((await t.run({query:{tab:'blog_media',asset:file},anon:true})).status,401);assert.equal((await t.run({query:{tab:'published_preview_site'},anon:true})).status,401);assert.equal((await t.run({query:{tab:'blog_media',asset:'../unsafe.gif'}})).status,404);const m=await t.run({query:{tab:'blog_media',asset:file}});assert.equal(m.status,302);assert.equal(new URL(m.headers.Location).origin,origin);assert.equal((await t.run({query:{tab:'published_preview_site'}})).status,200);});
test('a draft cannot reference an upload path belonging to another author',async()=>{const t=setup();const bad={...layout,blocks:[{type:'photo',alt:'x',asset:'33333333-3333-4333-8333-333333333333/'+file.split('/')[1]}]};const r=await t.run({body:{action:'save_draft',kind:'blog',title:'Title',body:'Fixture',blog_layout:bad}});assert.equal(r.status,400);assert.ok(!t.calls.some(x=>x.url.includes('studio_drafts')));});
test('a generated cover poster must belong to the same draft owner',async()=>{
 const asset=file.replace(/\.gif$/,'.jpg'),other='33333333-3333-4333-8333-333333333333/'+asset.split('/')[1],t=setup();
 const body={action:'save_draft',kind:'blog',title:'Poster test',body:'Fixture',blog_layout:{...layout,hero:{index:1,posterAsset:other}}};
 assert.equal((await t.run({body})).status,400);assert.ok(!t.calls.some(x=>x.url.includes('studio_drafts')));
 body.blog_layout.hero.posterAsset=asset;assert.equal((await t.run({body})).status,201);
});
test('cover download retains the protected signed route and server-chosen filename',async()=>{
 const t=setup();const anon=await t.run({query:{tab:'blog_media',asset:file,download:'1'},anon:true});assert.equal(anon.status,401);
 const result=await t.run({query:{tab:'blog_media',asset:file,download:'1'}});assert.equal(result.status,302);
 const url=new URL(result.headers.Location);assert.equal(url.origin,origin);assert.equal(url.searchParams.get('download'),'rooted-share.gif');assert.equal(url.searchParams.get('token'),'synthetic');
 const normal=await t.run({query:{tab:'blog_media',asset:file,download:'arbitrary.exe'}});assert.equal(new URL(normal.headers.Location).searchParams.has('download'),false);
});
