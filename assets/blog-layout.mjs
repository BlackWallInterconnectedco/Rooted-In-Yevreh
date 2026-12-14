
const FONTS={classic:'Georgia,Times New Roman,serif',modern:'Arial,Helvetica,sans-serif',editorial:'Palatino Linotype,Book Antiqua,Georgia,serif'};
const COLORS={navy:'#142b55',gold:'#7a521f',plum:'#653453',green:'#245647'};
const HERO_RATIOS={wide:'16 / 9',editorial:'4 / 3',square:'1 / 1',portrait:'4 / 5'};
const GLASS_COVER_WIDTHS={wide:544,editorial:560,square:520,portrait:480};
const HERO_ALIGN={center:'center',top:'center top',bottom:'center bottom',left:'left center',right:'right center'};
const HERO_FRAMES={none:'0',line:'1px solid #b7924e',double:'4px double #b7924e'};

export const BLOG_TEMPLATES=Object.freeze([
 Object.freeze({id:'reflection',name:'Sunday Reflection',mood:'Warm ivory · classic serif',sample:'Grace in the ordinary',kicker:'A SUNDAY REFLECTION',font:'classic',theme:'paper',color:'gold',frame:'line',art:'/faith_in_the_everyday_blog_card.webp'}),
 Object.freeze({id:'scripture',name:'Scripture Study',mood:'Royal navy · editorial serif',sample:'A word for the week',kicker:'SCRIPTURE STUDY',font:'editorial',theme:'night',color:'gold',frame:'double',art:'/Rooted-in-Yevreh-Inspiration-Assets-WEBP/rooted-in-inspiration/golden_tree_of_wisdom_and_light.webp'}),
 Object.freeze({id:'story',name:'Story & Testimony',mood:'Warm ivory · deep green',sample:'Rooted in purpose',kicker:'STORY & TESTIMONY',font:'editorial',theme:'paper',color:'green',frame:'none',art:'/rooted_in_purpose_blog_card.webp'}),
 Object.freeze({id:'studio',name:'From the Studio',mood:'Evening navy · clean sans',sample:'Behind the microphone',kicker:'FROM THE STUDIO',font:'modern',theme:'night',color:'navy',frame:'line',art:'/behind_the_mic_podcast_reflections.webp'}),
 Object.freeze({id:'blank',name:'Start from scratch',mood:'A blank writing canvas',sample:'Your story',kicker:'',font:'classic',theme:'paper',color:'navy',frame:'none',art:null}),
]);
export function blogTemplate(id){return BLOG_TEMPLATES.find(t=>t.id===id)??null;}
export function blogTemplateDefaults(id){
 const t=blogTemplate(id);if(!t)return null;
 return {template:t.id,templateCover:!!t.art,font:t.font,theme:t.theme,color:t.color,blocks:[]};
}

const TYPES=new Set(['paragraph','heading','quote','photo','video','banner','audio']);
export const blogAssetPattern=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:png|jpg|gif|webp|mp4|webm|mp3|ogg|wav|m4a)$/i;
export const blogAssetType=(asset,t)=>t==='photo'||t==='banner'?/\.(?:png|jpg|gif|webp)$/i.test(asset):t==='video'?/\.(?:mp4|webm)$/i.test(asset):/\.(?:mp3|ogg|wav|m4a)$/i.test(asset);
const nightColors={navy:'#bbd5ff',gold:'#f0ce81',plum:'#fac9ec',green:'#b3ebce'};
export const escBlog=x=>String(x??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const txt=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function blogURL(value){
 const v=txt(value,1600);
 try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
const WRITING_ALIGN=new Set(['left','center','right']);
const textHex=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v.toLowerCase():null;
function textDesign(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const title=textHex(input.title),body=textHex(input.body),opacity=Number.isInteger(input.opacity)&&input.opacity>=0&&input.opacity<=100?input.opacity:null;
 const border=['none','line'].includes(input.border)?input.border:null;
 const titleAlign=WRITING_ALIGN.has(input.titleAlign)?input.titleAlign:null,bodyAlign=WRITING_ALIGN.has(input.bodyAlign)?input.bodyAlign:null;
 const panel=input.panel&&Number.isInteger(input.panel.x)&&input.panel.x>=0&&input.panel.x<=100&&Number.isInteger(input.panel.y)&&input.panel.y>=0&&input.panel.y<=100?{x:input.panel.x,y:input.panel.y}:null;
 const boxShape={};
 if(Number.isInteger(input.boxShape?.width)&&input.boxShape.width>=30&&input.boxShape.width<=100)boxShape.width=input.boxShape.width;
 if(Number.isInteger(input.boxShape?.ratio)&&input.boxShape.ratio>=50&&input.boxShape.ratio<=250)boxShape.ratio=input.boxShape.ratio;
 const out={...(Object.keys(boxShape).length?{boxShape}:{}),...(panel?{panel}:{}),...(titleAlign?{titleAlign}:{}),...(bodyAlign?{bodyAlign}:{}),...(title?{title}:{}),...(body?{body}:{}),...(opacity!==null?{opacity}:{}),...(border?{border}:{})};
 return Object.keys(out).length?out:null;
}
const STORY_ALIGN=new Set(['left','center','right','full']);
export const storyParagraphs=text=>String(text??'').split(/\r?\n[ \t]*\r?\n+/).map(x=>x.trim()).filter(Boolean);
export function storyPositionAt(text,caret){
 const story=String(text??'');const pos=Number.isSafeInteger(caret)?Math.max(0,Math.min(story.length,caret)):story.length;
 return Math.min(200,storyParagraphs(story.slice(0,pos)).length);
}
export function normalizeBlogLayout(value){
 if(value===undefined||value===null)return {font:'classic',color:'navy',theme:'paper',blocks:[]};
 if(typeof value!=='object'||Array.isArray(value)||!Object.hasOwn(FONTS,value.font)||!Object.hasOwn(COLORS,value.color)||!Array.isArray(value.blocks)||value.blocks.length>10)return null;
 const blocks=[];
 for(const b of value.blocks){
  if(!b||typeof b!=='object'||!TYPES.has(b.type))return null;
  if(['photo','banner','audio','video'].includes(b.type)){
   const asset=typeof b.asset==='string'&&blogAssetPattern.test(b.asset)&&blogAssetType(b.asset,b.type)?b.asset:null;
   const url=asset?null:blogURL(b.url),caption=txt(b.caption,240),alt=txt(b.alt,180),picture=['photo','banner'].includes(b.type);
   if((!url&&!asset)||(picture&&!alt))return null;
   blocks.push({type:b.type,...(asset?{asset}:{url}),caption,...(picture?{alt}:{}),...(Number.isSafeInteger(b.anchor)&&b.anchor>=0&&b.anchor<=200?{anchor:b.anchor}:{}),...(STORY_ALIGN.has(b.alignment)?{alignment:b.alignment}:{})});
  }else{
   const text=txt(b.text,b.type==='heading'?120:1800);if(!text)return null;
   blocks.push({type:b.type,text});
  }
 }
 const h=value.hero;
 let hero=null;
 if(h&&typeof h==='object'&&Number.isSafeInteger(h.index)&&['photo','banner','video'].includes(blocks[h.index]?.type)){
  const fallback=Number.isSafeInteger(h.poster)&&['photo','banner'].includes(blocks[h.poster]?.type)&&h.poster!==h.index?h.poster:null;
  const posterAsset=blocks[h.index].type==='video'&&typeof h.posterAsset==='string'&&blogAssetPattern.test(h.posterAsset)&&blogAssetType(h.posterAsset,'photo')?h.posterAsset:null;
  hero={index:h.index,poster:fallback,...(posterAsset?{posterAsset}:{}),ratio:Object.hasOwn(HERO_RATIOS,h.ratio)?h.ratio:'wide',
   align:Object.hasOwn(HERO_ALIGN,h.align)?h.align:'center',fit:h.fit==='contain'?'contain':'cover',
   frame:Object.hasOwn(HERO_FRAMES,h.frame)?h.frame:'none',kicker:txt(h.kicker,80),
   shade:h.shade==='soft'?'soft':'strong',credit:txt(h.credit,120)};
 }
 const template=blogTemplate(value.template),writing=textDesign(value.writing);return {font:value.font,color:value.color,theme:value.theme==='night'?'night':'paper',...(value.glass===true?{glass:true}:{}),...(writing?{writing}:{}),blocks,...(template?{template:template.id,templateCover:Boolean(template.art&&value.templateCover!==false),...(template.art&&Object.hasOwn(HERO_RATIOS,value.templateRatio)?{templateRatio:value.templateRatio}:{})}:{}),...(hero?{hero}:{})};
}
export function blogWritingColors(layout,{email=false,cover=false}={}){
 const dark=!email&&layout.theme==='night',writing=email?{}:(layout.writing??{});
 const palette=dark?nightColors:COLORS,accent=Object.hasOwn(palette,layout.color)?palette[layout.color]:palette.navy;
 return {accent,title:textHex(writing.title)||(cover?'#fff6e7':accent),body:textHex(writing.body)||(dark?'#fff6e8':'#28262a')};
}
const nl=s=>escBlog(s).replace(/\r?\n/g,'<br>');
const mediaSource=b=>b?.asset?'/api/admin-records?tab=blog_media&asset='+encodeURIComponent(b.asset):b?.url??'';
export function renderBlogGlassBackdrop(still,video,{sticky=false,primary=false,position='center',priority=null}={}){
 if(!still&&!video)return '';
 const full='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:'+(Object.values(HERO_ALIGN).includes(position)?position:'center')+';pointer-events:none';
 return '<div aria-hidden="true" data-blog-glass-layer style="position:absolute;inset:0;overflow:clip;pointer-events:none"><div style="'+(sticky?'position:sticky;top:0;height:100svh;min-height:420px':'position:absolute;inset:0')+'">'+
  (still?'<img src="'+escBlog(still)+'" alt="" referrerpolicy="no-referrer"'+(priority===true?' loading="eager" fetchpriority="high"':priority===false?' loading="lazy"':'')+' style="'+full+'">':'')+
  (video?'<video '+(primary?'data-blog-motion':'data-blog-glass-video')+' muted loop playsinline preload="'+(priority===true?'metadata':'none')+'" src="'+escBlog(video)+'"'+(still?' poster="'+escBlog(still)+'"':'')+' style="'+full+'"></video>':'')+'</div></div>';
}
export function bindBlogGlassMotion(root,primary,mirror){
 if(!primary||!mirror)return;
 const signal=motionSignal(root);
 mirror.defaultMuted=true;mirror.muted=true;mirror.loop=true;mirror.playsInline=true;
 const sync=()=>{if(mirror.readyState>0&&Number.isFinite(primary.currentTime)&&Math.abs(mirror.currentTime-primary.currentTime)>.25)mirror.currentTime=primary.currentTime;};
 const start=()=>{if(primary.paused||primary.ended)return;sync();if(mirror.paused)mirror.play().catch(()=>{});};
 const stop=()=>{mirror.pause();};
 primary.addEventListener('playing',start,{signal});primary.addEventListener('pause',stop,{signal});primary.addEventListener('waiting',stop,{signal});
 primary.addEventListener('seeked',sync,{signal});primary.addEventListener('timeupdate',sync,{signal});
 mirror.addEventListener('loadedmetadata',sync,{signal});
 signal.addEventListener('abort',stop,{once:true});
 if(!primary.paused&&primary.readyState>=3)start();
}
const posterBlock=(data,h)=>data.blocks[h?.poster]??(h?.posterAsset?{asset:h.posterAsset,alt:''}:null);
export function captureBlogVideoStill(localURL,doc=globalThis.document,timeout=3200){
 if(typeof localURL!=='string'||!localURL.startsWith('blob:')||typeof doc?.createElement!=='function')return Promise.resolve(null);
 return new Promise(resolve=>{
  const movie=doc.createElement('video');movie.muted=true;movie.playsInline=true;movie.preload='auto';
  let finished=false;const finish=blob=>{if(finished)return;finished=true;clearTimeout(timer);movie.removeAttribute('src');movie.load();resolve(blob??null);};
  const timer=setTimeout(()=>finish(null),timeout);
  const draw=()=>{if(finished||!movie.videoWidth||!movie.videoHeight)return;try{
   const frame=doc.createElement('canvas'),scale=Math.min(1,640/Math.max(movie.videoWidth,movie.videoHeight));
   frame.width=Math.max(1,Math.round(movie.videoWidth*scale));frame.height=Math.max(1,Math.round(movie.videoHeight*scale));
   frame.getContext('2d').drawImage(movie,0,0,frame.width,frame.height);frame.toBlob(finish,'image/jpeg',.80);
  }catch{finish(null);}};
  movie.addEventListener('loadeddata',()=>{try{const t=Number.isFinite(movie.duration)?Math.min(.12,movie.duration/2):0;if(t>0&&Math.abs(movie.currentTime-t)>.02)movie.currentTime=t;else draw();}catch{draw();}},{once:true});
  movie.addEventListener('seeked',draw,{once:true});movie.addEventListener('error',()=>finish(null),{once:true});
  movie.src=localURL;movie.load();
 });
}
function renderHero(post,data,{email,href,newsletter}){
 const template=blogTemplate(data.template);
 const starter=(!data.hero&&data.templateCover&&template?.art)?template:null;
 const h=data.hero??(starter?{ratio:data.templateRatio||'wide',align:'center',fit:'cover',frame:starter.frame,kicker:starter.kicker,shade:'strong',credit:''}:null);
 if(!h)return '';
 const b=starter?{type:'photo',url:starter.art,alt:''}:data.blocks[h.index],video=b.type==='video';
 const safeVideo=video&&(b.asset||/\.(mp4|webm)$/i.test(new URL(b.url).pathname));
 const pic=video?posterBlock(data,h):b;
 const pos=HERO_ALIGN[h.align],aspect=HERO_RATIOS[h.ratio],frame=HERO_FRAMES[h.frame];
 if(email){
  const source=newsletter?(starter?'https://rootedinyevreh.com'+starter.art:null):mediaSource(pic);
  return (source?'<img src="'+escBlog(source)+'" alt="'+escBlog(pic.alt||'')+'" width="560" style="width:100%;max-width:560px;display:block;height:auto">':'')+
   (video&&!newsletter?'<p><a href="'+escBlog(blogURL(href)||mediaSource(b))+'">See the video cover on the test blog</a></p>':'');
 }
 const crop='position:absolute;inset:0;width:100%;height:100%;object-fit:'+h.fit+';object-position:'+pos;
 const backdrop=pic?'<img src="'+escBlog(mediaSource(pic))+'" alt="'+escBlog(pic.alt||'')+'" style="'+crop+'" referrerpolicy="no-referrer">':'';
 const movie=safeVideo?'<video data-blog-motion muted loop playsinline preload="none" aria-hidden="true" style="'+crop+'" src="'+escBlog(mediaSource(b))+'"'+(pic?' poster="'+escBlog(mediaSource(pic))+'"':'')+'></video>':'';
 const controls=safeVideo?'<button type="button" data-blog-motion-toggle aria-label="Play background video" style="position:absolute;right:12px;top:12px;z-index:2;border:1px solid #fff6e7;border-radius:5px;background:#101b2e;color:#fff6e7;padding:8px 12px">Play background</button>':'';
 return '<header style="position:relative;overflow:hidden;isolation:isolate;aspect-ratio:'+aspect+';min-height:'+'210px'+';border:'+frame+';border-radius:12px;background:#101b2e;display:flex;align-items:flex-end;color:#fff6e7;'+'margin-bottom:20px'+'">'+backdrop+movie+
  '<div aria-hidden="true" style="position:absolute;inset:0;background:linear-gradient(0deg,'+(h.shade==='soft'?'#070b16dc,#07102036':'#070b16f3,#07102070')+')"></div>'+controls+
  '<div style="position:relative;padding:clamp(16px,5vw,40px);width:100%;overflow-wrap:anywhere">'+(h.kicker?'<p style="font:600 12px Arial,sans-serif;letter-spacing:.12em;color:#ffdda1">'+escBlog(h.kicker)+'</p>':'')+
  '<h1 style="font-size:clamp(26px,5vw,48px);line-height:1.12;margin:0;color:'+blogWritingColors(data,{cover:true}).title+(data.writing?.titleAlign?';text-align:'+data.writing.titleAlign:'')+'">'+nl(post.title)+'</h1>'+
  (h.credit?'<p style="font:13px Arial,sans-serif;margin:10px 0 0;color:#fff3db">'+escBlog(h.credit)+'</p>':'')+
  (video&&!safeVideo?'<p><a style="color:#ffdda1" href="'+escBlog(mediaSource(b))+'" rel="noopener noreferrer">Open cover video</a></p>':'')+'</div></header>';
}
export function bindBlogMotion(root,{autoplay=true}={}){
 for(const video of root.querySelectorAll('video[data-blog-motion]')){
  if(video.dataset.bound)continue;video.dataset.bound='true';
  const btn=video.parentElement.querySelector('[data-blog-motion-toggle]')??video.closest?.('article')?.querySelector('[data-blog-motion-toggle]');if(!btn)continue;
  video.muted=true;video.playsInline=true;video.loop=true;
  const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const update=()=>{const playing=!video.paused;btn.textContent=playing?'Pause background':'Play background';btn.setAttribute('aria-label',playing?'Pause background video':'Play background video');};
  video.addEventListener('pause',update);video.addEventListener('play',update);
  const reduce=()=>{if(reduced?.matches)video.pause();};
  reduced?.addEventListener('change',reduce,{signal:motionSignal(root)});
  btn.onclick=()=>{if(video.paused)video.play().catch(update);else video.pause();};
  const mirror=video.closest?.('article')?.querySelector('[data-blog-glass-video]');
  bindBlogGlassMotion(root,video,mirror);
  if(autoplay&&!reduced?.matches)video.play().catch(update);
 }
}
const motionControllers=new WeakMap();
function motionSignal(root){let control=motionControllers.get(root);if(!control){control=new AbortController();motionControllers.set(root,control);}return control.signal;}
export function clearBlogMotion(root){motionControllers.get(root)?.abort();motionControllers.delete(root);}

function renderBlogCard(post,data){
 const preset=blogTemplate(data.template),hero=data.hero,cover=data.blocks[hero?.index],poster=posterBlock(data,hero);
 const video=cover?.type==='video'&&(cover.asset||/\.(mp4|webm)$/i.test(new URL(cover.url).pathname))?mediaSource(cover):null;
 const still=cover?.type==='video'?mediaSource(poster):cover?mediaSource(cover):(data.templateCover?preset?.art:null);
 const art=Boolean(still||video),dark=data.theme==='night',glass=data.glass&&art;
 const ink=blogWritingColors(data,{cover:art&&!glass}),alpha=(data.writing?.opacity??(dark?70:76))/100;
 const panel=glass?'background:rgba('+(dark?'12,28,52':'255,249,237')+','+alpha+');backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);':art?'background:linear-gradient(0deg,rgba(9,21,43,.94),rgba(9,21,43,.52));':'';
 const crop='position:absolute;inset:0;width:100%;height:100%;object-fit:'+(hero?.fit==='contain'?'contain':'cover')+';object-position:'+(HERO_ALIGN[hero?.align]||'center');
 const media=still?'<img src="'+escBlog(still)+'" alt="" loading="lazy" referrerpolicy="no-referrer" style="'+crop+'">':
  video?'<video aria-hidden="true" muted playsinline preload="metadata" data-still-src="'+escBlog(video.split('#')[0]+'#t=0.1')+'" style="'+crop+'"></video>':'';
 const plain=String(post.body??'').replace(/\s+/g,' ').trim(),excerpt=plain.length>140?plain.slice(0,137).trimEnd()+'…':plain;
 const title=String(post.title||'Untitled post');
 const link='/blog/#'+encodeURIComponent(String(post.id??''));
 return '<article data-test-post-card style="display:block;position:relative;overflow:hidden;isolation:isolate;border:1px solid #8b744a;border-radius:12px;background:'+(art||dark?'#142543':'#fff9ed')+'">'+
  '<a href="'+escBlog(link)+'" target="_blank" rel="noopener" aria-label="'+escBlog('Open test post: '+title)+'" style="display:grid;align-content:end;min-height:clamp(155px,34vw,270px);position:relative;text-decoration:none;color:inherit">'+media+
  '<div style="position:relative;'+panel+'padding:clamp(14px,4vw,24px);font-family:'+FONTS[data.font]+';overflow-wrap:anywhere">'+
  '<h3 style="margin:0 0 6px;color:'+ink.title+(data.writing?.titleAlign?';text-align:'+data.writing.titleAlign:'')+';font-size:clamp(19px,4vw,28px);line-height:1.15">'+escBlog(title)+'</h3>'+
  (excerpt?'<p style="margin:0 0 9px;color:'+(art&&!glass?(data.writing?.body||'#fff6e8'):ink.body)+(data.writing?.bodyAlign?';text-align:'+data.writing.bodyAlign:'')+';font-size:14px">'+escBlog(excerpt)+'</p>':'')+
  '<span style="font:600 13px system-ui;color:'+(art&&!glass?'#f1cf81':ink.accent)+';text-decoration:underline">Open full test post</span></div></a></article>';
}

export function renderBlogFeed(posts,fragment=''){
 const rows=Array.isArray(posts)?posts.filter(p=>p&&typeof p.id==='string'&&p.id):[];
 let wanted='';try{wanted=decodeURIComponent(String(fragment).replace(/^#/,'')).trim();}catch{wanted=String(fragment).slice(1);}
 const initial=wanted?rows.findIndex(p=>p.id===wanted):0;
 if(!rows.length||initial<0)return {html:'',initial:-1,missing:Boolean(wanted)};
 const html=rows.map((p,i)=>'<section class="reader-frame" data-reader-post="'+i+'" aria-label="'+escBlog(String(p.title||'Untitled post'))+'" tabindex="-1">'+renderBlogPost(p,{immersive:true,priority:i===initial})+'</section>').join('');
 return {html,initial,missing:false};
}
const SOCIAL_CHANNELS=[
 ['tiktok','TikTok','https://www.tiktok.com/','Use the video or photo, then review the post in TikTok.'],
 ['instagram','Instagram','https://www.instagram.com/','Upload the cover as a photo, or use the video for a Reel.'],
 ['facebook','Facebook','https://www.facebook.com/','Choose the Page or profile you want before publishing.'],
 ['x','X (Twitter)','https://x.com/','Review the shorter caption and attach your cover if you want.'],
];
const socialExcerpt=(s,n)=>{
 const safe=String(s??'').replace(/(?:https?:\/\/|www\.)[^\s<>]+|[a-z0-9.-]+\.vercel\.app(?:[^\s<>]*)|\/api\/admin-records[^\s<>]*/gi,'').replace(/\s+/g,' ').trim();
 const chars=Array.from(safe);return chars.length>n?chars.slice(0,n-1).join('').trimEnd()+'…':safe;
};
function renderBlogSocial(post,data){
 const hero=data.blocks[data.hero?.index],poster=posterBlock(data,data.hero);
 const picture=hero?.type==='video'?poster:hero;
 const fallback=data.templateCover?blogTemplate(data.template)?.art:null;
 const assetLink=(item,label)=>{
  const src=mediaSource(item);if(!src)return '';
  const dest=item.asset?src+'&download=1':src;
  const sameOrigin=src.startsWith('/');
  return '<a class="secondary" href="'+escBlog(dest)+'" target="_blank" rel="noopener noreferrer" '+(sameOrigin?'download':'')+'>'+escBlog(sameOrigin?'Download '+label:'Open '+label+' source')+'</a>';
 };
 const title=socialExcerpt(post.title,96),body=socialExcerpt(post.body,260),shortBody=socialExcerpt(post.body,110);
 const downloads=(hero?.type==='video'?assetLink(hero,'cover video'):'')+
  (picture?assetLink(picture,hero?.type==='video'?'video still':'cover image'):fallback?assetLink({url:fallback},'template still'):'');
 return '<div data-social-kit><p class="note">Prepare a manual share. No accounts are connected and nothing is posted by Blog Studio. Protected preview links are left out.</p>'+
  '<label>Platform<select data-social-picker>'+SOCIAL_CHANNELS.map(([id,name])=>'<option value="'+id+'">'+escBlog(name)+'</option>').join('')+'</select></label>'+
  '<div class="stack social-actions">'+(downloads||'<span class="muted">No cover attached. You can still copy a caption.</span>')+'</div>'+
  SOCIAL_CHANNELS.map(([id,name,url,tip],index)=>'<section data-social-channel="'+id+'" '+(index?'hidden':'')+'><p class="muted">'+escBlog(tip)+'</p>'+
   '<label>Caption for '+escBlog(name)+'<textarea rows="4" data-social-caption spellcheck="true">'+escBlog([title,id==='x'?shortBody:body].filter(Boolean).join('\n\n'))+'</textarea></label>'+
   '<div class="stack social-actions"><button type="button" class="secondary" data-social-action="copy">Copy caption</button><button type="button" class="secondary" data-social-action="share" hidden>Share caption from device</button>'+
   '<a class="action" href="'+escBlog(url)+'" target="_blank" rel="noopener noreferrer">Open '+escBlog(name)+'</a></div></section>').join('')+
  '<p role="status" data-social-status></p></div>';
}
export function renderBlogPost(post,{email=false,href=null,thumbnail=false,immersive=false,priority=false,social=false,newsletter=false}={}){
 const data=normalizeBlogLayout(post.blog_layout)??normalizeBlogLayout(null);
 if(social&&!email)return renderBlogSocial(post,data);
 if(thumbnail&&!email)return renderBlogCard(post,data);
 const dark=!email&&data.theme==='night',writing=email?{}:(data.writing??{});
 const ink=blogWritingColors(data,{email}),accent=ink.accent;
 const text='color:'+ink.body+';line-height:1.65;font-size:16px',font=FONTS[data.font],surface=dark?'#142543':'#fff9ed';
 const alignBody=writing.bodyAlign?'text-align:'+writing.bodyAlign+';':'';
 const renderBlock=(b,i)=>{
  if(data.hero&&(i===data.hero.index||i===data.hero.poster))return '';
  if(b.type==='heading')return '<h2 style="'+alignBody+'color:'+accent+';line-height:1.2;margin:24px 0 8px">'+nl(b.text)+'</h2>';
  if(b.type==='quote')return '<blockquote style="'+alignBody+'margin:20px 0;padding:10px 16px;border-left:3px solid '+accent+';font-style:italic">'+nl(b.text)+'</blockquote>';
  if(b.type==='paragraph')return (alignBody?'<p style="'+alignBody+'">':'<p>')+nl(b.text)+'</p>';
  const src=b.asset?'/api/admin-records?tab=blog_media&asset='+encodeURIComponent(b.asset):b.url;
  if(b.type==='photo'||b.type==='banner')return '<figure style="margin:20px 0"><img src="'+escBlog(src)+'" alt="'+escBlog(b.alt)+'" width="560" style="width:100%;max-width:560px;height:auto;border-radius:8px" loading="lazy" referrerpolicy="no-referrer">'+(b.caption?'<figcaption>'+nl(b.caption)+'</figcaption>':'')+'</figure>';
  const playable=b.asset||/\.(mp4|webm|mp3|ogg|wav|m4a)$/i.test(new URL(b.url).pathname);
  const link='<a href="'+escBlog(src)+'" rel="noopener noreferrer" style="color:'+accent+'">'+(b.caption?escBlog(b.caption):b.type==='audio'?'Listen to audio':'Watch video')+'</a>';
  if(b.type==='audio')return '<figure style="margin:20px 0">'+(!email&&playable?'<audio controls preload="none" style="width:100%" src="'+escBlog(src)+'"></audio><figcaption>'+link+'</figcaption>':link)+'</figure>';
  const inline=!email&&playable;
  return '<figure style="margin:20px 0">'+(inline?'<video controls preload="none" playsinline style="width:100%;max-width:560px" src="'+escBlog(src)+'"></video><figcaption>'+link+'</figcaption>':link)+'</figure>';
 };
 const paragraphs=storyParagraphs(post.body),slots=Array.from({length:paragraphs.length+1},()=>[]);
 const trailing=[];
 for(const [i,block] of data.blocks.entries()){
  const item=renderBlock(block,i);if(!item)continue;
  const placement=block.alignment;
  const sides={left:'margin:12px auto 12px 0;max-width:75%',center:'margin:12px auto;max-width:78%',right:'margin:12px 0 12px auto;max-width:75%',full:'margin:12px 0;width:100%'};
  const rendered=(!email&&Object.hasOwn(sides,placement)?'<div style="'+sides[placement]+'">'+item+'</div>':item);
  if(Number.isSafeInteger(block.anchor))slots[Math.min(block.anchor,paragraphs.length)].push(rendered);
  else trailing.push(rendered);
 }
 const storyBody=slots[0].join('')+paragraphs.map((p,i)=>(alignBody?'<p style="'+alignBody+'">':'<p>')+nl(p)+'</p>'+slots[i+1].join('')).join('')+trailing.join('');
 const title='<h1 style="color:'+ink.title+(writing.titleAlign?';text-align:'+writing.titleAlign:'')+';line-height:1.15;margin:8px 0 16px">'+nl(post.title)+'</h1>';
 const hero=renderHero(post,data,{email,href,newsletter});
 const story='<div style="font-family:'+font+';'+text+'">'+hero+((email||!hero)?title:'')+storyBody+'</div>';
 if(!email&&(data.glass||immersive)&&hero){
  const cover=data.blocks[data.hero?.index],poster=posterBlock(data,data.hero);
  const still=cover?.type==='video'?mediaSource(poster):cover?mediaSource(cover):blogTemplate(data.template)?.art;
  const video=cover?.type==='video'&&(cover.asset||/\.(mp4|webm)$/i.test(new URL(cover.url).pathname))?mediaSource(cover):null;
  const layer=renderBlogGlassBackdrop(still,video,{sticky:true,primary:true,position:HERO_ALIGN[data.hero?.align],priority:immersive?priority:null});
  if(layer){
   const alpha=writing.opacity===undefined?(dark?.70:.76):writing.opacity/100;
   const tint=data.glass?'rgba('+(dark?'12,28,52':'255,249,237')+','+alpha+')':surface,edge=writing.border==='line'?'border:1px solid rgba(218,188,122,.7);':writing.border==='none'?'border:0;':'';
   const ratio=data.hero?.ratio||data.templateRatio||'wide';
   const panel=data.glass?writing.panel:null,shape=data.glass?writing.boxShape:null;
   const width=shape?.width?'clamp(min(100%,210px),'+shape.width+'%,100%)':'min(84%,680px)';
   const boxPosition=panel?'width:'+width+';margin-inline-start:calc((100% - '+width+') * '+panel.x/100+');':shape?.width?'width:'+width+';margin:0 auto;':'max-width:680px;margin:0 auto;';
   const boxAspect=shape?.ratio?'aspect-ratio:'+shape.ratio/100+';height:auto;min-height:min-content;':'';
   const opening=panel?'width:calc(min(100%,'+GLASS_COVER_WIDTHS[ratio]+'px) * '+panel.y/100+');min-height:56px;':'width:100%;max-width:'+GLASS_COVER_WIDTHS[ratio]+'px;';
   const frame=HERO_FRAMES[data.hero?.frame]||'0';
   const control=video?'<button type="button" data-blog-motion-toggle aria-label="Play background video" style="position:absolute;right:16px;top:16px;z-index:3;border:1px solid #fff6e7;border-radius:30px;background:rgba(15,27,48,.84);color:#fff6e7;padding:8px 12px">Play background</button>':'';
   const kicker=data.hero?.kicker||blogTemplate(data.template)?.kicker;
   return '<article '+(data.glass?'data-blog-glass ':'')+(immersive?'data-immersive-post ':'')+'style="position:relative;isolation:isolate;min-height:85svh;overflow:clip;background:'+surface+';border-radius:12px;border:'+frame+';overflow-wrap:anywhere">'+layer+control+
    '<div style="position:relative;padding:0 clamp(16px,6vw,70px) clamp(24px,7vh,64px);font-family:'+font+';'+text+'">'+
    '<div data-glass-cover-window="'+ratio+'" aria-hidden="true" style="'+opening+'aspect-ratio:'+HERO_RATIOS[ratio]+';margin:0 auto;pointer-events:none"></div>'+
    '<section aria-label="Story" data-blog-glass-panel '+(panel?'data-panel-x="'+panel.x+'" data-panel-y="'+panel.y+'" ':'')+'style="'+boxPosition+boxAspect+'box-sizing:border-box;background:'+tint+';'+(data.glass?'backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);':'')+edge+'padding:clamp(20px,5vw,46px)">'+
    (kicker?'<p style="color:'+accent+';font-size:12px;letter-spacing:.12em;font-weight:700">'+nl(kicker)+'</p>':'')+title+storyBody+
    (data.hero?.credit?'<small>'+nl(data.hero.credit)+'</small>':'')+'</section></div></article>';
  }
 }
 if(!email)return '<article style="background:'+surface+';padding:clamp(14px,4vw,32px);border-radius:12px;overflow-wrap:anywhere'+(writing.border==='line'?';border:1px solid #b7924e':writing.border==='none'?';border:0':'')+'">'+story+'</article>';
 const url=newsletter?null:blogURL(href);
 const banner='<p style="font-family:Arial,sans-serif;color:#755119;font-weight:bold;letter-spacing:1px">ROOTED IN YEVREH · HE WILL CREATE</p>';
 return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5ead7"><tr><td align="center"><table role="presentation" width="100%" cellpadding="24" cellspacing="0" style="max-width:620px;background:#fff9ed"><tr><td>'+banner+story+(url?'<p><a style="color:'+accent+'" href="'+escBlog(url)+'">Read on the website</a></p>':'')+'<p style="color:#514d4b;font:13px Arial,sans-serif">Email preview only. No subscribers have been contacted.</p></td></tr></table></td></tr></table>';
}
