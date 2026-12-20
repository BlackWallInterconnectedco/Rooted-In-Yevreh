import test from 'node:test';import assert from 'node:assert/strict';
import {reviewSchedule,scheduleLabel} from '../assets/editorial-schedule.mjs';
import {captureBlogVideoStill,renderBlogFeed,blogWritingColors,renderBlogGlassBackdrop,bindBlogMotion,bindBlogGlassMotion,clearBlogMotion,BLOG_TEMPLATES,blogTemplate,blogTemplateDefaults,storyParagraphs,storyPositionAt,normalizeBlogLayout,renderBlogPost} from '../assets/blog-layout.mjs';
import {readFileSync} from 'node:fs';const html=readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
const script=html.slice(html.indexOf('async function persistentEditor()'),html.indexOf("document.addEventListener('click'",html.indexOf('async function persistentEditor()')));
test('Rooted templates round-trip as finished layouts and support a blank design',()=>{assert.equal(BLOG_TEMPLATES.length,5);for(const t of BLOG_TEMPLATES){const n=normalizeBlogLayout(blogTemplateDefaults(t.id));assert.equal(n.template,t.id);assert.equal(n.templateCover,Boolean(t.art));const output=renderBlogPost({title:'Example',body:'Words',blog_layout:n});if(t.art)assert.ok(output.includes(t.art));else assert.doesNotMatch(output,/<header/);} });
test('custom uploaded cover overrides starter art and newsletter still uses no background video',()=>{const b=blogTemplateDefaults('reflection');b.blocks=[{type:'video',url:'https://example.test/cover.mp4'}];b.hero={index:0,ratio:'wide',kicker:'Original'};const p={title:'Test',body:'Copy',blog_layout:b};const article=renderBlogPost(p);assert.match(article,/data-blog-motion/);assert.doesNotMatch(article,/faith_in_the_everyday/);assert.doesNotMatch(renderBlogPost(p,{email:true}),/<video/);});
function harness(posts=[],search='',entry='Creator Studio'){
 const els=new Map(),requests=[],routes=[];
 const Q=k=>{if(!els.has(k))els.set(k,{id:k.replace(/^#/,''),hidden:false,disabled:false,files:[],value:'',textContent:'',innerHTML:'',dataset:{},querySelector:Q,querySelectorAll:()=>[],addEventListener(n,fn){this["on"+n]=fn;},replaceChildren(){this.innerHTML='';},setAttribute(){},focus(){},click(){this.onclick?.()},reset(){}});return els.get(k)};
 const doc={querySelector:Q,getElementById:id=>Q('#'+id)};
 class WebForm{constructor(){} append(){} *[Symbol.iterator](){yield ['title',Q('[name=title]').value];yield ['body',Q('[name=body]').value];}}
 const api=async(q,b)=>{requests.push(b??q);if(b?.action==='save_draft')return {draft:{id:'draft-1',revision:1}};if(b?.action==='update_post'){const d=posts.find(p=>p.id===b.id);if(!d||d.revision!==b.revision)throw Object.assign(new Error('Stale post'),{status:409});Object.assign(d,{title:b.title,body:b.body,blog_layout:JSON.parse(JSON.stringify(b.blog_layout)),revision:b.revision+1});return {id:d.id,revision:d.revision};}if(b?.action==='update_blog')return {id:b.id,revision:b.revision+1};if(b?.action==='publish_blog')return {id:b.id,revision:b.revision+1};return {rows:q?.tab==='preview_blog'?posts.map(d=>({published_at:'2026-01-01T00:00:00.000Z',...d})):[]}};
 const exec=new Function('document','api','FormData','renderBlogPost','clearBlogMotion','bindBlogMotion','location','view','esc','normalizeBlogLayout','blogWritingColors','BLOG_TEMPLATES','blogTemplate','blogTemplateDefaults','window','storyParagraphs','storyPositionAt','renderBlogGlassBackdrop','bindBlogGlassMotion','getComputedStyle','reviewSchedule','scheduleLabel','entry','routes',`let active=entry,role='owner',generation=0;const button=(label,tab)=>'<button>'+label+'</button>';const open=tab=>routes.push(tab);${script};return persistentEditor();`);
 const run=exec(doc,api,WebForm,renderBlogPost,()=>{},()=>{},{origin:'https://preview.example.com',search},Q('#view'),String,normalizeBlogLayout,blogWritingColors,BLOG_TEMPLATES,blogTemplate,blogTemplateDefaults,{confirm:()=>true},storyParagraphs,storyPositionAt,renderBlogGlassBackdrop,bindBlogGlassMotion,()=>({paddingLeft:"24",paddingRight:"24"}),reviewSchedule,scheduleLabel,entry,routes);
 return {Q,run,requests,routes};
}
test('template gallery opens first, then preset canvas, preview, and back preserve text',async()=>{const t=harness();await t.run;assert.equal(t.Q('#blogCompose').hidden,true);assert.equal(t.Q('#templateGallery').hidden,false);assert.match(t.Q('#templateCards').innerHTML,/Sunday Reflection/);t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});assert.equal(t.Q('#blogCompose').hidden,false);assert.match(t.Q('#canvasBackground').innerHTML,/faith_in_the_everyday/);t.Q('[name=title]').value='Existing words';t.Q('[name=body]').value='Keep this';t.Q('#showSite').onclick();assert.equal(t.Q('#blogReview').hidden,false);assert.match(t.Q('#articlePreview').innerHTML,/Existing words/);t.Q('#backToWriting').onclick();assert.equal(t.Q('[name=body]').value,'Keep this');assert.equal(t.Q('#blogCompose').hidden,false);});
test('save retains the selected preset and live copy; preview publish first saves the selected design',async()=>{const t=harness();await t.run;t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'scripture'}})}});t.Q('[name=title]').value='Keep the title';t.Q('[name=body]').value='Keep the copy';await t.Q('#savedDraft').onsubmit({preventDefault(){}});assert.equal(t.Q('[name=title]').value,'Keep the title');assert.equal(t.requests.find(x=>x.action==='save_draft').blog_layout.template,'scripture');t.Q('#showSite').onclick();await t.Q('#publishFromReview').onclick();assert.equal(t.requests.find(x=>x.action==='publish_blog').revision,1);assert.equal(t.requests.find(x=>x.action==='publish_blog').body,'Keep the copy');assert.equal(t.Q('#blogPublishedPane').hidden,false);});
test('a single sharp backdrop spans the post and glass only covers title and story',()=>{
 const layout={...blogTemplateDefaults('reflection'),glass:true,blocks:[{type:'video',url:'https://example.test/cover.mp4'},{type:'photo',url:'https://example.test/still.png',alt:'Cover still'}],hero:{index:0,poster:1,ratio:'portrait'}};
 const normalized=normalizeBlogLayout(layout);assert.equal(normalizeBlogLayout(normalized).glass,true);assert.equal(normalized.hero.ratio,'portrait');
 const post={title:'Look upward',body:'A paragraph worth reading.',blog_layout:normalized};
 const page=renderBlogPost(post);
 const [before,after]=page.split('<section aria-label="Story"');
 assert.match(before,/data-blog-glass-layer.*data-blog-motion muted loop playsinline/);assert.doesNotMatch(before,/backdrop-filter|<h1/);
 assert.equal((page.match(/cover\.mp4/g)||[]).length,1);
 assert.match(before,/data-blog-motion-toggle/);assert.match(after,/data-blog-glass-panel.*backdrop-filter:blur\(20px\).*<h1[^>]*>Look upward<\/h1>.*A paragraph worth reading/);
 assert.equal((page.match(/<h1\b/g)||[]).length,1);
 const email=renderBlogPost(post,{email:true});assert.doesNotMatch(email,/<video|data-blog-glass/);assert.match(email,/still\.png/);
 assert.doesNotMatch(renderBlogPost({...post,blog_layout:{...layout,glass:false}}),/data-blog-glass/);
 assert.doesNotMatch(renderBlogPost({...post,blog_layout:{...layout,glass:'true'}}),/data-blog-glass/);
 const still=renderBlogPost({...post,blog_layout:{...layout,hero:{index:1}}});assert.match(still,/data-blog-glass-layer.*still\.png/);assert.doesNotMatch(still,/data-blog-glass-video|data-blog-motion /);assert.match(still,/data-blog-glass-panel/);
});
test('glass motion follows the one cover control, keeps silent and pauses on cleanup',()=>{
 class Media extends EventTarget{constructor(){super();this.paused=true;this.readyState=4;this.currentTime=0;}play(){this.paused=false;this.dispatchEvent(new Event('playing'));return Promise.resolve();}pause(){this.paused=true;this.dispatchEvent(new Event('pause'));}}
 const cover=new Media(),mirror=new Media(),root={};bindBlogGlassMotion(root,cover,mirror);
 assert.equal(mirror.paused,true);cover.currentTime=4;cover.play();assert.equal(mirror.currentTime,4);assert.equal(mirror.paused,false);assert.equal(mirror.muted,true);assert.equal(mirror.loop,true);
 cover.pause();assert.equal(mirror.paused,true);cover.play();assert.equal(mirror.paused,false);
 clearBlogMotion(root);assert.equal(mirror.paused,true);cover.play();assert.equal(mirror.paused,true);
});
test('the composer checkbox previews and saves glass with an existing Rooted cover',async()=>{const t=harness();await t.run;t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});t.Q('[name=title]').value='Clear cover';t.Q('[name=body]').value='Frosted story';t.Q('#storyGlass').onchange({target:{checked:true}});assert.match(t.Q('#canvasGlassLayer').innerHTML,/faith_in_the_everyday/);t.Q('#showSite').onclick();assert.match(t.Q('#articlePreview').innerHTML,/data-blog-glass/);t.Q('#backToWriting').onclick();await t.Q('#savedDraft').onsubmit({preventDefault(){}});assert.equal(t.requests.find(x=>x.action==='save_draft').blog_layout.glass,true);t.Q('#storyGlass').onchange({target:{checked:false}});assert.equal(t.Q('#canvasGlassLayer').innerHTML,'');});
test('the full-bleed backdrop uses the article control and respects reduced motion',()=>{
 const before=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:true,addEventListener(){}});
 const control={setAttribute(){}},article={querySelector:s=>s==='[data-blog-motion-toggle]'?control:null};
 const video={dataset:{},paused:true,parentElement:{querySelector:()=>null},closest:()=>article,addEventListener(){},pause(){this.paused=true;},play(){assert.equal(this.muted,true);this.paused=false;return Promise.resolve();}};
 const root={querySelectorAll:()=>[video]};try{bindBlogMotion(root);assert.equal(video.paused,true);control.onclick();assert.equal(video.paused,false);assert.equal(video.loop,true);control.onclick();assert.equal(video.paused,true);}finally{clearBlogMotion(root);globalThis.matchMedia=before;}
});
test('independent writing colors, zero-percent tint, and no border survive normalization and render without fading the letters',()=>{
 const layout={...blogTemplateDefaults('reflection'),glass:true,writing:{title:'#DFCCAA',body:'#123456',opacity:0,border:'none'}};
 const normal=normalizeBlogLayout(layout);assert.deepEqual(normalizeBlogLayout(normal).writing,{title:'#dfccaa',body:'#123456',opacity:0,border:'none'});
 const out=renderBlogPost({title:'A sharp title',body:'A readable story',blog_layout:normal});assert.match(out,/data-blog-glass-panel.*background:rgba\(255,249,237,0\).*backdrop-filter:blur\(20px\).*border:0/);assert.match(out,/<h1 style="color:#dfccaa/);assert.match(out,/color:#123456;line-height/);assert.doesNotMatch(out,/[;"]opacity:/);
 const invalid=normalizeBlogLayout({...layout,writing:{title:'red;opacity:0',body:'#12x456',opacity:101,border:'other'}});assert.equal(invalid.writing,undefined);
 const outline=renderBlogPost({title:'A sharp title',body:'A readable story',blog_layout:{...layout,writing:{...layout.writing,border:'line',opacity:45}}});assert.match(outline,/background:rgba\(255,249,237,0.45\).*border:1px solid/);
});
test('Text & Glass controls apply and save title, body, opacity, and border independently',async()=>{
 const t=harness();await t.run;t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});t.Q('[name=title]').value='Title';t.Q('[name=body]').value='Story';
 t.Q('#storyGlass').onchange({target:{checked:true}});t.Q('#writingTitleColor').oninput({target:{value:'#ffffff'}});t.Q('#writingBodyColor').oninput({target:{value:'#888888'}});t.Q('#writingOpacity').oninput({target:{value:'42'}});t.Q('#writingBorder').onchange({target:{value:'none'}});
 assert.equal(t.Q('#writingOpacityReadout').textContent,'42%');assert.equal(t.Q('#canvasStage').dataset.writingBorder,'none');
 t.Q('#showSite').onclick();assert.match(t.Q('#articlePreview').innerHTML,/0\.42\).*border:0.*color:#ffffff/);t.Q('#backToWriting').onclick();
 await t.Q('#savedDraft').onsubmit({preventDefault(){}});assert.deepEqual(t.requests.find(x=>x.action==='save_draft').blog_layout.writing,{title:'#ffffff',body:'#888888',opacity:42,border:'none'});
 t.Q('#resetWritingStyle').onclick();assert.equal(t.Q('#canvasStage').dataset.writingBorder,'');
});
test('all cover ratios get distinct real glass apertures without constraining the story',()=>{
 const ratios={wide:'16 / 9',editorial:'4 / 3',square:'1 / 1',portrait:'4 / 5'};
 for(const [key,ratio] of Object.entries(ratios)){
  const design={...blogTemplateDefaults('reflection'),glass:true,blocks:[{type:'video',url:'https://example.test/cover.mp4'}],hero:{index:0,ratio:key},writing:{title:'#ffffff',opacity:42,border:'none'}};
  const out=renderBlogPost({title:'Title',body:'First paragraph.\n\nFinal paragraph.',blog_layout:normalizeBlogLayout(design)});
  const opening=out.slice(out.indexOf('data-glass-cover-window='),out.indexOf('<section aria-label="Story"'));
  assert.ok(opening.includes('data-glass-cover-window="'+key+'"'));assert.ok(opening.includes('aspect-ratio:'+ratio));
  assert.match(out,/<section[^>]+data-blog-glass-panel[^>]+0\.42.*border:0.*First paragraph\..*Final paragraph\./);
  assert.equal((out.match(/cover\.mp4/g)||[]).length,1);
 }
 assert.match(html,/data-glass=true\] \.root-blog-canvas\{[^}]*max-height:none/);
});
test('the template cover ratio changes in full Glass, previews, and persists on save',async()=>{
 const t=harness();await t.run;t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});t.Q('#storyGlass').onchange({target:{checked:true}});
 assert.equal(t.Q('#coverRatio').disabled,false);t.Q('#coverRatio').oninput({target:{value:'portrait'}});
 assert.equal(t.Q('#liveBlogCanvas').dataset.ratio,'portrait');t.Q('[name=title]').value='Test title';t.Q('[name=body]').value='Test story';t.Q('#showSite').onclick();
 assert.match(t.Q('#articlePreview').innerHTML,/data-glass-cover-window="portrait"[^>]*aspect-ratio:4 \/ 5/);
 t.Q('#backToWriting').onclick();await t.Q('#savedDraft').onsubmit({preventDefault(){}});assert.equal(t.requests.find(x=>x.action==='save_draft').blog_layout.templateRatio,'portrait');
});
test('editor, preview, and a saved test post share the same default and explicitly selected ink',async()=>{
 const t=harness();await t.run;t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});t.Q('#storyGlass').onchange({target:{checked:true}});
 const title=t.Q('#writingTitleColor'),bodyColor=t.Q('#writingBodyColor');assert.equal(title.value,'#7a521f');assert.equal(bodyColor.value,'#28262a');
 t.Q('[name=title]').value='Color check';t.Q('[name=body]').value='Exact ink';
 t.Q('#showSite').onclick();assert.match(t.Q('#articlePreview').innerHTML,/color:#28262a;line-height.*<h1 style="color:#7a521f/);t.Q('#backToWriting').onclick();
 title.oninput({target:{value:'#ffffff'}});bodyColor.oninput({target:{value:'#ffddaa'}});t.Q('#showSite').onclick();assert.match(t.Q('#articlePreview').innerHTML,/color:#ffddaa;line-height.*<h1 style="color:#ffffff/);t.Q('#backToWriting').onclick();
 await t.Q('#savedDraft').onsubmit({preventDefault(){}});const layout=t.requests.find(x=>x.action==='save_draft').blog_layout;
 const testPost=renderBlogPost({title:'Color check',body:'Exact ink',blog_layout:JSON.parse(JSON.stringify(layout))});
 assert.match(testPost,/color:#ffddaa;line-height.*<h1 style="color:#ffffff/);
});
test('Test posts gallery shows a paused cover thumbnail and links to the exact authorized post',async()=>{
 const post={id:'6b1a59e0-1122-43f0-819f-9303b0071122',title:'A & B',body:'A teaser <script> stays readable.',blog_layout:{...blogTemplateDefaults('reflection'),glass:true,blocks:[{type:'video',url:'https://example.test/cover.mp4'}],hero:{index:0}}};
 const t=harness([post]);await t.run;await t.Q('#goTestPosts').onclick();
 const card=t.Q('#testPosts').innerHTML;assert.match(card,/data-test-post-card.*href="\/blog\/#6b1a59e0-1122-43f0-819f-9303b0071122"/);
 assert.match(card,/<video aria-hidden="true" muted playsinline preload="metadata" data-still-src="https:\/\/example.test\/cover.mp4#t=0.1"/);
 assert.match(card,/A &amp; B/);assert.match(card,/&lt;script&gt;/);assert.doesNotMatch(card,/autoplay|data-blog-motion|<script>/);
 const poster=renderBlogPost({...post,blog_layout:{...post.blog_layout,blocks:[...post.blog_layout.blocks,{type:'photo',alt:'Poster',url:'https://example.test/poster.png'}],hero:{index:0,poster:1}}},{thumbnail:true});assert.match(poster,/<img src="https:\/\/example.test\/poster.png"/);assert.doesNotMatch(poster,/<video/);
});
test('reader deep-links to the selected post while retaining its neighbors and long text',()=>{
 const layout={...blogTemplateDefaults('reflection'),glass:true,writing:{title:'#eeddcc',body:'#ffffff',border:'none'}};
 const posts=[{id:'newest',title:'Newest',body:'First entry'},{id:'chosen',title:'Chosen <title>',body:('Read this paragraph.\n\n').repeat(40)+'Last line of chosen article.',blog_layout:layout},{id:'older',title:'Older',body:'Next entry',blog_layout:{...layout,glass:false}}];
 const feed=renderBlogFeed(posts,'#chosen');assert.equal(feed.initial,1);assert.match(feed.html,/data-reader-post="0".*data-reader-post="1".*Last line of chosen article\..*data-reader-post="2"/s);
 assert.match(feed.html,/Chosen &lt;title&gt;/);assert.match(feed.html,/color:#eeddcc/);const older=feed.html.slice(feed.html.indexOf('data-reader-post="2"'));assert.match(older,/data-immersive-post/);assert.doesNotMatch(older,/backdrop-filter/);
 assert.deepEqual(renderBlogFeed(posts,'#missing'),{html:'',initial:-1,missing:true});assert.equal(renderBlogFeed(posts,'#%--').missing,true);assert.equal(renderBlogFeed(posts).initial,0);
});
test('the isolated reader preserves natural long scrolling and plays only the active frame',async()=>{
 const reader=readFileSync(new URL('../blog/index.html',import.meta.url),'utf8');
 assert.match(reader,/scroll-snap-type:y proximity/);assert.match(reader,/\.reader-frame\{[^}]*min-height:100svh/);assert.doesNotMatch(reader,/scroll-snap-type:y mandatory/);
 const module=reader.match(/<script type="module">\s*import[^\n]+\n([\s\S]*?)<\/script>/)[1];
 const posts=['first','selected','last'].map(id=>({id,title:id,body:'body'}));
 const events={},elements=new Map(),frames=[],moviePlays=[],moviePauses=[];let position=-1;
 const movies=[];const movie=i=>{const events={};return movies[i]={preload:'none',readyState:0,events,addEventListener(n,fn){(events[n]??=[]).push(fn);},setAttribute(n){this[n]=true;},getAttribute(n){return n==='poster'&&i===1?'same-video.jpg':null;},fire(n){for(const fn of events[n]??[])fn();},play(){moviePlays.push(i);return Promise.resolve();},pause(){moviePauses.push(i);}};};
 for(let i=0;i<posts.length;i++){const m=movie(i);frames.push({querySelector:s=>s.startsWith('video')?m:null,querySelectorAll:()=>[m],scrollIntoView:()=>{position=i;},focus(){},getBoundingClientRect:()=>({top:(i-position)*800,bottom:(i-position+1)*800})});}
 const view={querySelectorAll:s=>s==='.reader-frame'?frames:[]};elements.set('#posts',view);
 const document={visibilityState:'visible',querySelector(s){if(!elements.has(s))elements.set(s,{hidden:false,textContent:''});return elements.get(s);},documentElement:{classList:{add(){}}},addEventListener(n,fn){events[n]=fn;}};
 let limited=false;
 const run=new Function('document','fetch','renderBlogFeed','bindBlogMotion','location','addEventListener','matchMedia','requestAnimationFrame','innerHeight','navigator','return (async()=>{'+module+'})()');
 await run(document,async()=>({status:200,ok:true,json:async()=>({rows:posts})}),renderBlogFeed,(pane,opts)=>{limited=opts.autoplay===false;},{hash:'#selected'},(n,fn)=>{events[n]=fn;},()=>({matches:false}),fn=>fn(),800,{connection:{saveData:false}});
 assert.equal(limited,true);assert.equal(position,1);assert.deepEqual(moviePlays,[1]);assert.equal(movies[1].preload,'auto');assert.equal(movies[2].preload,'none');movies[1].fire('loadeddata');assert.equal(movies[1]['data-reader-frame-ready'],undefined);movies[1].fire('playing');assert.equal(movies[1]['data-reader-frame-ready'],true);assert.equal(movies[2].preload,'metadata');assert.equal(movies[0].preload,'none');
 elements.get('#next').onclick();events.scroll();assert.equal(position,2);assert.deepEqual(moviePlays,[1,2]);assert.deepEqual(moviePauses,[1]);
});
test('the selected frame prioritizes its own saved still and never substitutes unrelated artwork',()=>{
 const make=(id,art)=>({id,title:id,body:'Test',blog_layout:{...blogTemplateDefaults('blank'),glass:true,blocks:[art],hero:{index:0}}});
 const id='11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.mp4';
 const feed=renderBlogFeed([make('behind',{type:'photo',alt:'Cover',url:'https://example.test/behind.png'}),{...make('active',{type:'video',asset:id}),blog_layout:{...make('active',{type:'video',asset:id}).blog_layout,hero:{index:0,posterAsset:id.replace(/mp4$/,'jpg')}}},make('ahead',{type:'video',url:'https://example.test/ahead.mp4'})],'#active').html;
 const [,behind,active,ahead]=feed.split('<section class="reader-frame"');
 assert.match(behind,/behind\.png.*loading="lazy"/);
 assert.match(active,/22222222-2222-4222-8222-222222222222\.jpg.*loading="eager" fetchpriority="high"/);
 assert.match(active,/data-blog-motion muted loop playsinline preload="metadata".*\/api\/admin-records/);
 assert.match(ahead,/preload="none".*ahead\.mp4/);assert.doesNotMatch(ahead,/fetchpriority="high"|autoplay|rooted_in_purpose_blog_card/);assert.match(renderBlogPost({...make('video',{type:'video',asset:id}),blog_layout:{...make('video',{type:'video',asset:id}).blog_layout,hero:{index:0,posterAsset:id.replace(/mp4$/,'jpg')}}},{thumbnail:true}),/<img[^>]*22222222-2222-4222-8222-222222222222\.jpg/);
});
test('title and story positions are independent in editor, preview, card, and the full test post',async()=>{
 const t=harness();await t.run;t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});t.Q('#storyGlass').onchange({target:{checked:true}});t.Q('[name=title]').value='Title on the right';t.Q('[name=body]').value='Story in the center.\n\nSecond paragraph.';
 const css={};t.Q('#canvasStage').style={setProperty:(key,value)=>{css[key]=value;}};
 t.Q('#writingTitlePosition').onchange({target:{value:'right'}});t.Q('#writingBodyPosition').onchange({target:{value:'center'}});
 assert.equal(css['--title-alignment'],'right');assert.equal(css['--body-alignment'],'center');
 t.Q('#showSite').onclick();assert.match(t.Q('#articlePreview').innerHTML,/<h1[^>]*text-align:right[^>]*>Title on the right<\/h1><p style="text-align:center;">Story in the center\.<\/p><p style="text-align:center;">Second paragraph/);
 t.Q('#backToWriting').onclick();await t.Q('#savedDraft').onsubmit({preventDefault(){}});
 const saved=t.requests.find(x=>x.action==='save_draft').blog_layout;assert.deepEqual(saved.writing,{titleAlign:'right',bodyAlign:'center'});
 assert.equal(normalizeBlogLayout({...saved,writing:{titleAlign:'right;opacity:0',bodyAlign:'center'}}).writing.titleAlign,undefined);
 const post={id:'alignment-test',title:'Title on the right',body:'Story in the center.',blog_layout:saved};
 assert.match(renderBlogFeed([post],'#alignment-test').html,/<h1[^>]*text-align:right[^>]*>.*<p style="text-align:center;">Story in the center\./);
 assert.match(renderBlogPost(post,{thumbnail:true}),/<h3[^>]*text-align:right[^>]*>.*<p[^>]*text-align:center/);
});
test('thumbnail capture draws a frame from the selected local video, at a bounded size',async()=>{
 let frameSource,frameTime,movie;const doc={createElement(type){
  if(type==='canvas')return this.canvas={width:0,height:0,getContext(){return {drawImage:(v)=>{frameSource=v.src;frameTime=v.currentTime;}};},toBlob(cb,mime){cb(new Blob(['fixture image'],{type:mime}));}};
  const listeners={};let time=0;
  return movie={videoWidth:1920,videoHeight:1080,duration:10,src:'',addEventListener(n,fn){listeners[n]=fn;},removeAttribute(){this.src='';},
   load(){if(this.src)queueMicrotask(()=>listeners.loadeddata?.());},get currentTime(){return time;},set currentTime(v){time=v;queueMicrotask(()=>listeners.seeked?.());}};
 }};
 const still=await captureBlogVideoStill('blob:selected-clip',doc,200);assert.equal(still.type,'image/jpeg');assert.equal(frameSource,'blob:selected-clip');assert.equal(frameTime,.12);assert.equal(doc.canvas.width,640);assert.equal(doc.canvas.height,360);assert.equal(movie.src,'');
 assert.equal(await captureBlogVideoStill('https://example.test/file.mp4',doc,200),null);
});
test('the whole glass writing box can move independently while long copy remains in the reading flow',async()=>{
 const t=harness();await t.run;t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});t.Q('#storyGlass').onchange({target:{checked:true}});
 const panel=t.Q('#canvasStage'),grip=t.Q('#writingBoxGrip');panel.clientWidth=448;grip.setPointerCapture=()=>{};
 t.Q('#writingBoxX').oninput({target:{value:'75'}});t.Q('#writingBoxY').oninput({target:{value:'50'}});assert.equal(panel.dataset.boxPositioned,'true');
 assert.equal(t.Q('#writingBoxXValue').textContent,'75%');assert.equal(t.Q('#writingBoxYValue').textContent,'50%');
 grip.onpointerdown({pointerId:1,isPrimary:true,button:0,clientX:160,clientY:240});grip.onpointermove({pointerId:1,clientX:144,clientY:195});grip.onpointerup({pointerId:1});
 assert.equal(t.Q('#writingBoxXValue').textContent,'50%');assert.equal(t.Q('#writingBoxYValue').textContent,'30%');
 t.Q('#writingTitlePosition').onchange({target:{value:'right'}});t.Q('[name=title]').value='Separate title';t.Q('[name=body]').value=('Paragraph.\n\n').repeat(30)+'Last line stays visible.';t.Q('#showSite').onclick();
 assert.match(t.Q('#articlePreview').innerHTML,/data-panel-x="50" data-panel-y="30"[^>]*margin-inline-start:calc\(\(100% - min\(84%,680px\)\) \* 0\.5\).*text-align:right.*Last line stays visible\./);
 assert.match(t.Q('#articlePreview').innerHTML,/width:calc\(min\(100%,544px\) \* 0\.3\)/);t.Q('#backToWriting').onclick();
 await t.Q('#savedDraft').onsubmit({preventDefault(){}});const saved=t.requests.find(x=>x.action==='save_draft').blog_layout;
 assert.deepEqual(normalizeBlogLayout(saved).writing.panel,{x:50,y:30});assert.equal(saved.writing.titleAlign,'right');assert.match(renderBlogFeed([{id:'box',title:'Title',body:'Body',blog_layout:saved}],'#box').html,/data-panel-x="50" data-panel-y="30"/);
 assert.equal(normalizeBlogLayout({...saved,writing:{panel:{x:101,y:20}}}).writing,undefined);
 t.Q('#resetWritingBox').onclick();assert.equal(panel.dataset.boxPositioned,'false');assert.equal(t.Q('#writingTitlePosition').value,'right');
});
test('shape presets and custom dimensions are independent of the box position and cover ratio',async()=>{
 const t=harness();await t.run;t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});t.Q('#storyGlass').onchange({target:{checked:true}});t.Q('#coverRatio').oninput({target:{value:'wide'}});
 const panel=t.Q('#canvasStage'),css={};panel.style={setProperty:(k,v)=>{css[k]=v;},removeProperty:k=>{delete css[k];}};
 const preset=t.Q('#writingBoxPreset');
 for(const [choice,width,ratio] of [['wide',86,1.8],['square',65,1],['portrait',44,.65]]){preset.onchange({target:{value:choice}});assert.match(css['--box-width'],new RegExp(width+'%'));assert.equal(css['--box-aspect'],String(ratio));assert.equal(panel.dataset.boxShaped,'true');}
 t.Q('#writingBoxWidth').oninput({target:{value:'48'}});t.Q('#writingBoxRatio').oninput({target:{value:'75'}});t.Q('#writingBoxX').oninput({target:{value:'100'}});t.Q('#writingBoxY').oninput({target:{value:'30'}});
 assert.equal(preset.value,'custom');assert.equal(css['--box-x'],'1');assert.equal(css['--box-aspect'],'0.75');
 t.Q('[name=title]').value='Portrait panel';t.Q('[name=body]').value=('More text.\n\n').repeat(40)+'End remains readable.';t.Q('#showSite').onclick();
 const preview=t.Q('#articlePreview').innerHTML;assert.match(preview,/data-glass-cover-window="wide"[^>]*aspect-ratio:16 \/ 9/);
 assert.match(preview,/data-panel-x="100" data-panel-y="30"[^>]*width:clamp\(min\(100%,210px\),48%,100%\);margin-inline-start:calc.*aspect-ratio:0.75;height:auto;min-height:min-content.*End remains readable\./);
 t.Q('#backToWriting').onclick();await t.Q('#savedDraft').onsubmit({preventDefault(){}});
 const saved=t.requests.find(x=>x.action==='save_draft').blog_layout;assert.deepEqual(saved.writing.boxShape,{width:48,ratio:75});assert.deepEqual(saved.writing.panel,{x:100,y:30});assert.equal(saved.templateRatio,'wide');
 preset.onchange({target:{value:'auto'}});assert.equal(panel.dataset.boxShaped,'false');assert.equal(panel.dataset.boxPositioned,'true');assert.equal(t.Q('#writingBoxX').value,'100');
 assert.equal(normalizeBlogLayout({...saved,writing:{boxShape:{width:101,ratio:3}}}).writing,undefined);
});
test('social preparation gives four editable captions and never exports protected links to a platform',async()=>{
 const layout={...blogTemplateDefaults('blank'),blocks:[{type:'video',asset:'11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.mp4'}],hero:{index:0}};
 const post={id:'sample',title:'Rooted & growing',body:'A new reflection https://private-preview.vercel.app/blog/#sample and <script> never runs.',blog_layout:layout};
 const output=renderBlogPost(post,{social:true});for(const key of ['tiktok','instagram','facebook','x'])assert.match(output,new RegExp('data-social-channel="'+key+'"'));
 assert.equal((output.match(/data-social-caption/g)||[]).length,4);assert.match(output,/Download cover video/);assert.match(output,/download=1/);assert.match(output,/A new reflection and &lt;script&gt;/);
 assert.doesNotMatch(output,/private-preview\.vercel\.app|oauth|autoplay|<script>/i);
 const external=Array.from(output.matchAll(/href="(https:[^"]+)"/g),m=>m[1]);assert.deepEqual(external,['https://www.tiktok.com/','https://www.instagram.com/','https://www.facebook.com/','https://x.com/']);
 const t=harness([post]);await t.run;await t.Q('#goTestPosts').onclick();assert.match(t.Q('#testSocialKit').innerHTML,/Rooted &amp; growing/);
 t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});t.Q('[name=title]').value='A draft';t.Q('[name=body]').value='Copy only';t.Q('#showSite').onclick();assert.match(t.Q('#draftSocialKit').innerHTML,/A draft/);
 t.Q('#switchPreview').onclick();assert.equal(t.Q('#draftSocialBox').hidden,true);
});

test('test posts expose edit/remove, while scheduled posts appear under Drafts and can be canceled',async()=>{
 const posted={id:'6b1a59e0-1122-43f0-819f-9303b0071122',title:'Posted',body:'Before',revision:3};
 const due=new Date(Date.now()+86400000).toISOString();
 const scheduled={...posted,id:'6b1a59e0-1122-43f0-819f-9303b0071123',title:'Scheduled',published_at:due};
 const t=harness([posted,scheduled]);await t.run;await t.Q('#goTestPosts').onclick();
 assert.match(t.Q('#testPosts').innerHTML,/data-draft-action="edit".*data-draft-action="remove"/);
 assert.doesNotMatch(t.Q('#testPosts').innerHTML,/9303b0071123/);
 assert.match(t.Q('#scheduledList').innerHTML,/Scheduled.*data-draft-action="unschedule"/);
 const hit=(id,draftAction)=>({target:{closest:()=>({dataset:{id,draftAction}})}});
 await t.Q('#testPosts').onclick(hit(posted.id,'edit'));
 t.Q('[name=body]').value='After';
 await t.Q('#savedDraft').onsubmit({preventDefault(){}});
 assert.equal(t.Q('#blogCompose').hidden,false);
 assert.match(t.Q('#draftStatus').textContent,/Changes saved/);
 assert.ok(t.requests.some(r=>r.action==='update_post'&&r.body==='After'&&r.revision===3));
 assert.match(t.Q('#testPosts').innerHTML,/After/);
 t.Q('#showSite').onclick();assert.equal(t.Q('#scheduleControls').hidden,true);
 await t.Q('#testPosts').onclick(hit(posted.id,'remove'));
 assert.ok(t.requests.some(r=>r.action==='remove_post'&&r.id===posted.id));
 await t.Q('#scheduledList').onclick(hit(scheduled.id,'unschedule'));
 assert.ok(t.requests.some(r=>r.action==='cancel_schedule'&&r.id===scheduled.id));
});
test('Creator Studio has one Video post entry, Quote still starts in the canvas, and video-story design is retained',async()=>{
 const t=harness();await t.run;t.Q('#createQuote').onclick();assert.equal(t.Q('#blogCompose').hidden,false);
 assert.equal(t.Q('#draftFormHeading').textContent,'Create a quote post');
 t.Q('#createVideo').onclick();assert.deepEqual(t.routes,['Video Post']);
 assert.doesNotMatch(t.Q('#view').innerHTML,/Video Studio/);
 const story=harness([],'','Video story');await story.run;assert.equal(story.Q('#draftFormHeading').textContent,'Create a video post');
 assert.equal(story.Q('#blogCompose').hidden,false);assert.match(story.Q('#canvasBackground').innerHTML,/behind_the_mic/);
});
test('reader offers direct links to Studio and Dashboard',()=>{
 const reader=readFileSync(new URL('../blog/index.html',import.meta.url),'utf8');
 assert.match(reader,/href="\/admin\/\?view=studio&amp;section=posts">Creator Studio/);assert.match(reader,/href="\/admin\/">Dashboard/);
});

test('save in editor and in review preserves the same post ID and updated design after returning from reader',async()=>{
 const id='6b1a59e0-1122-43f0-819f-9303b0071122',post={id,title:'Before',body:'Previous story',revision:3};
 const t=harness([post]);await t.run;await t.Q('#goTestPosts').onclick();const edit={target:{closest:()=>({dataset:{id,draftAction:'edit'}})}};
 await t.Q('#testPosts').onclick(edit);
 t.Q('[name=title]').value='Updated title';t.Q('[name=body]').value='Updated story';
 t.Q('#writingTitleColor').oninput({target:{value:'#123abc'}});
 await t.Q('#savedDraft').onsubmit({preventDefault(){}});
 assert.equal(post.revision,4);assert.equal(post.blog_layout.writing.title,'#123abc');
 const returned=harness([post],'?view=studio&section=posts');await returned.run;
 assert.equal(returned.Q('#blogPublishedPane').hidden,false);
 await returned.Q('#testPosts').onclick(edit);
 assert.equal(returned.Q('[name=title]').value,'Updated title');assert.equal(returned.Q('[name=body]').value,'Updated story');
 assert.equal(returned.Q('#writingTitleColor').value,'#123abc');
 returned.Q('[name=body]').value='Second saved version';returned.Q('#showSite').onclick();await returned.Q('#publishFromReview').onclick();
 assert.equal(post.id,id);assert.equal(post.revision,5);assert.equal(post.body,'Second saved version');
 assert.match(returned.Q('#draftStatus').textContent,/Changes saved/);
});

test('template entry and typing do not load the saved lists or redraw the cover',async()=>{
 const t=harness();await t.run;assert.equal(t.requests.length,0);
 t.Q('#templateCards').onclick({target:{closest:()=>({dataset:{blogTemplate:'reflection'}})}});
 const bg=t.Q('#canvasBackground'),stage=t.Q('#canvasStage'),cover=bg.innerHTML;
 let styleWrites=0;stage.style={setProperty(){styleWrites++;},removeProperty(){styleWrites++;}};
 for(const headline of ['New','New headline']){t.Q('[name=title]').value=headline;t.Q('[name=title]').oninput();}
 assert.equal(t.Q('#canvasHeadline').textContent,'New headline');assert.equal(bg.innerHTML,cover);assert.equal(styleWrites,0);
 t.Q('[name=body]').value='A paragraph';t.Q('[name=body]').oninput();assert.equal(t.requests.length,0);
 await t.Q('#goTestPosts').onclick();assert.deepEqual(t.requests.map(r=>r.tab),['preview_blog']);
 await t.Q('#goDrafts').onclick();assert.deepEqual(t.requests.map(r=>r.tab),['preview_blog','drafts','preview_blog']);
});

test('both admin navigation implementations keep Social Studio separate and select Creator Studio for video routes',()=>{
 const react=readFileSync(new URL('../assets/admin-react-start.mjs',import.meta.url),'utf8');
 for(const source of [html,react]){
  const declarations=source.match(/const tabs=\[[^\n]+\];\nconst creatorTabs=new Set\([^\n]+\);/)[0];
  const openFunction=source.slice(source.indexOf('function open(tab){'),source.indexOf('async function settings(){'));
  const run=new Function(`${declarations}
    let live=true,role='owner',generation=0,active='',publicBlogAvailable=true,memberPublishingAvailable=true;
    const ownerTabs=new Set(['Social Studio']),nav={},notice={};
    const cleanupAddon=()=>{},cleanupView=()=>{},render=()=>{};
    ${openFunction}
    return {tabs,open,nav,get active(){return active;},editor(){role='editor';}};
  `)();
  assert.ok(run.tabs.includes('Creator Studio'));assert.ok(run.tabs.includes('Social Studio'));assert.ok(!run.tabs.includes('Videos'));assert.ok(!run.tabs.includes('Video Post'));
  run.open('Video Post');assert.equal(run.active,'Video Post');assert.match(run.nav.innerHTML,/data-go="Creator Studio" aria-current="page"/);assert.doesNotMatch(run.nav.innerHTML,/data-go="Social Studio" aria-current/);
  run.open('Video story');assert.equal(run.active,'Video story');assert.match(run.nav.innerHTML,/data-go="Creator Studio" aria-current="page"/);
  run.open('Social Studio');assert.match(run.nav.innerHTML,/data-go="Social Studio" aria-current="page"/);
  run.editor();run.open('Creator Studio');run.open('Social Studio');assert.equal(run.active,'Creator Studio');
  run.open('Videos');assert.equal(run.active,'Video Post');
 }
 const editor=readFileSync(new URL('../assets/admin-react-editor.mjs',import.meta.url),'utf8');
 assert.match(editor,/id="createVideo">Video post/);assert.match(editor,/open\('Video Post'\)/);assert.doesNotMatch(editor,/button\('Video Studio','Videos'\)/);
 const fixture=readFileSync(new URL('./fixtures/studios-preview.html',import.meta.url),'utf8');
 assert.match(fixture,/open\('Creator Studio'\);\s*<\/script>/);assert.match(fixture,/import \{openEditor\}/);assert.doesNotMatch(fixture,/>Videos<\/button>/);
});
