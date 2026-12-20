import {newsletterExample,newsletterPreview} from '/assets/newsletter-preview.mjs';
import {editorialTimeZone,reviewSchedule,scheduleLabel} from '/assets/editorial-schedule.mjs';
import {captureBlogVideoStill,normalizeBlogLayout,blogWritingColors,renderBlogPost,bindBlogMotion,clearBlogMotion,bindBlogGlassMotion,renderBlogGlassBackdrop,BLOG_TEMPLATES,blogTemplate,blogTemplateDefaults,storyParagraphs,storyPositionAt} from "/assets/blog-layout.mjs";
export async function openEditor({view,tab,initialVideoStory=false,run,currentGeneration,role,api,esc,button,open,studioScope,onCleanup}){
 const kind=({'Creator Studio':'blog','Videos':'video','Podcast':'podcast','Website profile':'profile'})[tab],blog=kind==='blog';
 let drafts=[],postsForManagement=[],listReady=false,postsReady=false,listEpoch=0,postEpoch=0,placementTimer,editing=null,busy=false,layout=normalizeBlogLayout(null),blogStage=blog?'gallery':'compose',reviewEmail=false,uncertain=false,pendingBackdrop=null,localBackdrop=null,bodyMediaAnchor=null,dragItem=null,publishedCardObserver=null;
 const designUI=blog?'<div id="blogDesign"><div class="blog-simple-tools"><label class="blog-file secondary" hidden>Replace background<input id="coverFile" type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm"></label><label class="blog-file secondary">Add to story<input id="storyFile" type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,audio/mpeg,audio/ogg,audio/wav,audio/mp4"></label><button type="button" class="secondary" id="styleToggle" aria-expanded="false" aria-controls="blogOptions">Style</button></div><p class="note">Click in your story first to place media after that paragraph. You can move it after adding it.</p><div id="storyPlacement" class="story-placement" aria-label="Media placement in your story" hidden></div><p id="coverStatus" class="note"></p><div id="quickCover"></div><details id="blogOptions" class="blog-options"><summary>More writing and media tools</summary><div class="cover-fields"><label>Font style<select id="postFont"><option value="classic">Classic serif</option><option value="modern">Clean sans-serif</option><option value="editorial">Editorial serif</option></select></label><label>Theme<select id="postTheme"><option value="paper">Warm ivory</option><option value="night">Evening navy</option></select></label><label>Accent color<select id="postColor"><option value="navy">Royal navy</option><option value="gold">Antique gold</option><option value="plum">Plum</option><option value="green">Deep green</option></select></label></div><details id="blogCover"><summary>Cover settings</summary><div class="cover-fields"><label>Cover media<select id="coverMedia"></select></label><label>Video fallback still<select id="coverPoster"></select></label><label>Framing<select id="coverFit"><option value="cover">Fill the frame</option><option value="contain">Fit whole image</option></select></label><label>Focal point<select id="coverAlign"><option value="center">Center</option><option value="top">Top</option><option value="bottom">Bottom</option><option value="left">Left</option><option value="right">Right</option></select></label><label>Border<select id="coverFrame"><option value="none">None</option><option value="line">Gold line</option><option value="double">Double gold</option></select></label><label>Overlay<select id="coverShade"><option value="strong">Rich contrast</option><option value="soft">Soft light</option></select></label><label>Cover eyebrow<input id="coverKicker" maxlength="80" placeholder="E.g. A Sunday reflection"></label><label>Credit (optional)<input id="coverCredit" maxlength="120"></label></div></details><div class="stack" id="blockActions"><button type="button" class="secondary" data-add-block="paragraph">Paragraph</button><button type="button" class="secondary" data-add-block="heading">Heading</button><button type="button" class="secondary" data-add-block="quote">Quote</button><button type="button" class="secondary" data-add-block="photo">Photo link</button><button type="button" class="secondary" data-add-block="video">Video link</button><button type="button" class="secondary" data-add-block="banner">Banner link</button><button type="button" class="secondary" data-add-block="audio">Audio link</button></div><p class="note">Use files up to 20 MB. Share only media you have permission to use.</p></details><div id="contentBlocks" tabindex="-1"></div></div>':'';
 view.innerHTML='<h1>'+esc(blog?'Creator Studio':tab)+'</h1>'+(blog?'':'<div class="stack">'+button('Back to Creator Studio','Creator Studio')+'</div>')+'<div class="'+(blog?'blog-studio-layout':'two')+'">'+(blog?'<nav class="stack root-blog-nav" aria-label="Blog Studio views"><button type="button" class="secondary" id="goTemplates">Templates</button><button type="button" class="secondary" id="goDrafts">Drafts</button><button type="button" class="secondary" id="goTestPosts">Test posts</button></nav>':'')+'<form class="panel editor" id="savedDraft">'+(blog?'<section id="templateGallery"><p class="eyebrow">Creator Studio</p><h2>What are you creating?</h2><div class="stack"><button type="button" class="secondary" id="createVideo">Video post</button><button type="button" class="secondary" id="createQuote">Quote post</button>'+button('Podcast drafts','Podcast')+button('Profile drafts','Website profile')+'</div><h3>Blog templates</h3><p class="muted">Pick a design, replace the background, and make the story yours.</p><div class="root-template-grid" id="templateCards"></div></section>':'')+'<div id="blogCompose" '+(blog?'hidden':'')+'><h2 id="draftFormHeading">'+(blog?'Customize your design':'Create private draft')+'</h2>'+(blog?'<div class="canvas-stage" id="canvasStage"><div id="canvasGlassLayer" aria-hidden="true"></div><section class="root-blog-canvas" id="liveBlogCanvas" aria-label="Your design canvas"><div id="canvasBackground" aria-hidden="true"></div><div class="root-blog-canvas-copy"><small id="canvasEyebrow">ROOTED IN YEVREH</small><h3 id="canvasHeadline">Your headline</h3></div></section><div class="canvas-cover-tools"><label class="canvas-background-button blog-file secondary">Upload background<input id="stageBackgroundFile" type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm"></label><label>Aspect ratio<select id="coverRatio"><option value="wide">Wide · 16:9</option><option value="editorial">Editorial · 4:3</option><option value="square">Square · 1:1</option><option value="portrait">Portrait · 4:5</option></select></label><button type="button" class="secondary" id="toggleCanvasVideo" hidden>Play background</button><label class="canvas-glass-option"><input type="checkbox" id="storyGlass"> Glass background</label></div><div class="canvas-writing"><button type="button" class="secondary box-drag-grip" id="writingBoxGrip" hidden aria-label="Move the writing box; use the sliders for keyboard control">Move writing box</button><div class="writing-positions"><label>Title position<select id="writingTitlePosition"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label><label>Story position<select id="writingBodyPosition"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label></div>':'')+'<label>Title<input name="title" required maxlength="120" '+(blog?'placeholder="Give your post a title"':'')+'></label><label>'+(blog?'Your story':'Content or notes')+'<textarea name="body" required maxlength="10000" '+(blog?'placeholder="Start writing…"':'')+'></textarea></label>'+(blog?'</div></div><details class="box-controls" id="writingBoxControls" hidden><summary>Writing box position</summary><div class="cover-fields"><label>Left to right <output id="writingBoxXValue" for="writingBoxX">50%</output><input type="range" id="writingBoxX" min="0" max="100" step="1"></label><label>Top to bottom <output id="writingBoxYValue" for="writingBoxY">100%</output><input type="range" id="writingBoxY" min="0" max="100" step="1"></label></div><button type="button" class="secondary" id="resetWritingBox">Reset box position</button><hr><div class="cover-fields"><label>Box shape<select id="writingBoxPreset"><option value="auto">Automatic</option><option value="wide">Wide rectangle</option><option value="square">Square</option><option value="portrait">Tall rectangle</option><option value="custom">Custom</option></select></label><label>Box width <output id="writingBoxWidthValue" for="writingBoxWidth">84%</output><input type="range" id="writingBoxWidth" min="30" max="100" step="1"></label><label>Box proportions <output id="writingBoxRatioValue" for="writingBoxRatio">Fits the writing</output><input type="range" id="writingBoxRatio" min="50" max="250" step="1" aria-label="Box proportions, from tall to wide"></label></div><p class="note">Box shape is separate from the cover. Longer text can make the box taller.</p></details><details class="writing-style"><summary>Text &amp; Glass</summary><div class="cover-fields"><label>Title color<input type="color" id="writingTitleColor"></label><label>Body color<input type="color" id="writingBodyColor"></label><label>Glass opacity <output id="writingOpacityReadout" for="writingOpacity">70%</output><input id="writingOpacity" type="range" min="0" max="100" step="1"></label><label>Writing border<select id="writingBorder"><option value="">Theme default</option><option value="none">No border</option><option value="line">Gold outline</option></select></label></div><button type="button" class="secondary" id="resetWritingStyle">Reset text &amp; glass</button></details>':'')+(['video','podcast'].includes(kind)?'<label>Media link (optional)<input name="media_url" type="url" maxlength="2048"></label>':'')+designUI+'<div class="stack blog-save-actions">'+(blog?'<button type="button" class="secondary" id="showSite">Preview</button>':'')+'<button id="saveDraftButton" type="submit" class="action" disabled>Save draft</button><button type="button" class="secondary" id="cancelEdit" hidden>Cancel edit</button></div></div>'+(blog?'<section id="blogReview" hidden><div class="stack"><button type="button" class="secondary" id="backToWriting">Back to writing</button><button type="button" class="secondary" id="switchPreview">Email preview</button><button type="button" class="action" id="publishFromReview" hidden>Publish now</button><button type="button" class="secondary" id="removeFromReview">Remove</button></div><div id="scheduleControls" class="stack" hidden><label>Publish date and time <span id="scheduleZone"></span><input type="datetime-local" id="scheduleAt"></label><button class="secondary" type="button" id="scheduleFromReview">Schedule test post</button></div><details id="draftSocialBox" class="social-kit-wrap"><summary>Prepare social share</summary><div id="draftSocialKit"></div></details><div id="articlePreview" aria-live="polite"></div></section>':'')+'<p id="draftStatus" role="status"></p><p class="note">'+(blog?(globalThis.location?.hostname==='rootedinyevreh.com'?'Drafts are private. To publish, save the draft and open Publishing.':'Drafts stay private until explicitly published. Publishing here is for the test preview only.'):'Saved drafts are private. Publishing is not enabled for this section.')+'</p></form><section class="panel" id="blogSavedPane" '+(blog?'hidden':'')+'><h2>My saved drafts</h2><div id="savedList" aria-live="polite">Loading…</div>'+(blog?'<section id="scheduledSection" hidden><h2>Scheduled test posts</h2><div id="scheduledList"></div></section>':'')+'</section>'+(blog?'<section class="panel" id="blogPublishedPane" hidden><h2>Published in test preview</h2><p class="note">Only visible after secure sign-in. Select a still preview to open that post.</p><div id="testPosts" class="test-post-cards" aria-live="polite">Loading…</div><details id="publishedSocialBox" class="social-kit-wrap" hidden><summary>Prepare social share from a test post</summary><label>Choose a test post<select id="socialTestPost"></select></label><div id="testSocialKit"></div></details><p><a href="/blog/" target="_blank" rel="noopener">Open the test blog</a></p></section>':'')+'</div>';
 const form=document.querySelector('#savedDraft'),list=document.querySelector('#savedList'),btn=form.querySelector('#saveDraftButton'),cancel=document.querySelector('#cancelEdit'),heading=document.querySelector('#draftFormHeading'),status=document.querySelector('#draftStatus'),published=document.querySelector('#testPosts');
 const title=form.querySelector('[name=title]'),body=form.querySelector('[name=body]');

 const blocks=document.querySelector('#contentBlocks'),font=document.querySelector('#postFont'),color=document.querySelector('#postColor'),theme=document.querySelector('#postTheme'),preview=document.querySelector('#articlePreview');

 const composer=document.querySelector('#blogCompose'),review=document.querySelector('#blogReview'),coverStatus=document.querySelector('#coverStatus');
 const quickCover=document.querySelector('#quickCover');
 const cover=document.querySelector('#blogCover'),coverMedia=document.querySelector('#coverMedia'),coverPoster=document.querySelector('#coverPoster');

 const scheduleControls=document.querySelector('#scheduleControls'),scheduleAt=document.querySelector('#scheduleAt'),scheduleButton=document.querySelector('#scheduleFromReview'),removeReview=document.querySelector('#removeFromReview'),scheduledList=document.querySelector('#scheduledList');
 const gallery=document.querySelector('#templateGallery'),savedPane=document.querySelector('#blogSavedPane'),publishedPane=document.querySelector('#blogPublishedPane'),templates=document.querySelector('#templateCards'),canvas=document.querySelector('#liveBlogCanvas'),canvasBg=document.querySelector('#canvasBackground'),canvasKicker=document.querySelector('#canvasEyebrow'),canvasHeadline=document.querySelector('#canvasHeadline'),publishButton=document.querySelector('#publishFromReview');
  const shapePresets={wide:{width:86,ratio:180},square:{width:65,ratio:100},portrait:{width:44,ratio:65}};
 function mountSocial(target,post){
  target.innerHTML=renderBlogPost(post,{social:true});
  const kit=target.querySelector('[data-social-kit]'),picker=kit?.querySelector('[data-social-picker]'),status=kit?.querySelector('[data-social-status]');
  if(!picker||!status)return;
  function pick(){
   for(const pane of kit.querySelectorAll('[data-social-channel]'))pane.hidden=pane.dataset.socialChannel!==picker.value;
   status.textContent='';
  }
  picker.onchange=pick;
  for(const button of kit.querySelectorAll('button[data-social-action]')){
   if(button.dataset.socialAction==='share')button.hidden=typeof navigator.share!=='function';
   button.onclick=async()=>{
    const caption=button.closest('[data-social-channel]').querySelector('[data-social-caption]');
    if(!caption.value.trim()){status.textContent='Write a caption first.';return;}
    if(button.dataset.socialAction==='share'){
     try{await navigator.share({text:caption.value});status.textContent='Share sheet closed. Check the destination app for the result.';}catch(e){if(e.name!=='AbortError')status.textContent='Device sharing is unavailable. You can copy the caption instead.';}
    }else{
     try{await navigator.clipboard.writeText(caption.value);status.textContent='Caption copied.';}
     catch{caption.focus();caption.select();status.textContent='Caption selected. Use your device’s Copy command.';}
    }
   };
  }
  pick();
 }
 const labelOf=()=>blogTemplate(layout.template)?.name||'Custom design';
 function stage(value){
  if(!blog)return;blogStage=value;gallery.hidden=value!=='gallery';composer.hidden=value!=='compose';review.hidden=value!=='review';
  savedPane.hidden=value!=='drafts';publishedPane.hidden=value!=='published';
  for(const [id,step] of [['goTemplates','gallery'],['goDrafts','drafts'],['goTestPosts','published']])document.querySelector('#'+id).setAttribute('aria-pressed',String(step===value));
  if(value!=='review')clearPreview();
  if(value==='compose'){drawCanvas();playCanvasVideo();}else canvasBg?.querySelector('video')?.pause?.();
  if(publishButton){
   publishButton.hidden=globalThis.location?.hostname==='rootedinyevreh.com'||value!=='review'||reviewEmail||role!=='owner'||uncertain;
   const isPublished=editing?.published_at&&Date.parse(editing.published_at)<=Date.now();
   publishButton.textContent=isPublished?'Update test post':'Publish now';
   scheduleControls.hidden=publishButton.hidden||Boolean(isPublished);
   removeReview.hidden=value!=='review'||(editing?.published_at&&role!=='owner')||uncertain;
  }
 }
 function playCanvasVideo(){
  const v=canvasBg?.querySelector('video');
  if(!v||typeof v.play!=='function'||blogStage!=='compose'||(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
  v.defaultMuted=true;v.muted=true;v.play().catch(()=>{});
 }
 function releaseLocalBackdrop(){if(localBackdrop){URL.revokeObjectURL(localBackdrop.url);localBackdrop=null;}}
 if(blog&&typeof MutationObserver==='function'){
  const watcher=new MutationObserver(()=>{if(!canvas.isConnected){watcher.disconnect();clearTimeout(placementTimer);publishedCardObserver?.disconnect();const layer=canvas.parentElement?.querySelector('#canvasGlassLayer');if(layer)clearBlogMotion(layer);releaseLocalBackdrop();}});
  watcher.observe(view,{childList:true});
 }
 function drawCanvas(){
  if(!canvas)return;
  const glassLayer=document.getElementById('canvasGlassLayer'),writing=document.getElementById('canvasStage'),glassOption=document.getElementById('storyGlass');
  const preset=blogTemplate(layout.template),hero=layout.hero, selected=layout.blocks[hero?.index];
  const fallback=layout.blocks[hero?.poster]??(hero?.posterAsset?{asset:hero.posterAsset}:null);const media=selected||null;
  const getSrc=b=>b?.asset?'/api/admin-records?tab=blog_media&asset='+encodeURIComponent(b.asset):(/^https:\/\//i.test(b?.url||'')?b.url:null);
  const pic=media?.type==='video'?getSrc(fallback):getSrc(media);
  const staged=pendingBackdrop||(localBackdrop?.asset&&localBackdrop.asset===selected?.asset?localBackdrop:null);
  const bg=staged?(staged.video?null:staged.url):pic??(!hero&&layout.templateCover?preset?.art:null);
  const playable=media?.type==='video'&&(media.asset||/\.(mp4|webm)(?:[?#]|$)/i.test(media.url||''));const vid=staged?(staged.video?staged.url:null):(playable?getSrc(media):null);
  const signature=[vid,bg,hero?.align,pendingBackdrop?'cover':hero?.fit].join('|');
  const changed=canvasBg.dataset.signature!==signature;
  if(changed){
   canvasBg.dataset.signature=signature;
   const positions={center:'center',top:'center top',bottom:'center bottom',left:'left center',right:'right center'};
   const pos=positions[hero?.align]||'center',fit=!pendingBackdrop&&hero?.fit==='contain'?'contain':'cover';
   const style='object-fit:'+fit+';object-position:'+pos;
   canvasBg.innerHTML=(bg?'<img src="'+esc(bg)+'" alt="" referrerpolicy="no-referrer" style="'+style+'">':'')+(vid?'<video muted loop playsinline preload="metadata" data-blog-motion src="'+esc(vid)+'" '+(bg?'poster="'+esc(bg)+'"':'')+' style="'+style+'"></video>':'');
   const toggle=document.getElementById('toggleCanvasVideo'),v=canvasBg.querySelector('video');
   toggle.hidden=!vid;
   if(vid&&typeof v?.play==='function'){
    const update=()=>{toggle.textContent=v.paused?'Play background':'Pause background';};
    v.addEventListener('play',update);v.addEventListener('pause',update);
    toggle.onclick=()=>{if(v.paused){v.defaultMuted=true;v.muted=true;v.play().catch(update);}else v.pause();};
    update();playCanvasVideo();
   }else toggle.onclick=null;
  }
  const glass=Boolean(layout.glass&&(vid||bg)),glassSig=glass?[vid,bg,hero?.align].join('|'):'';
  if(changed||glassLayer.dataset.source!==glassSig){
   clearBlogMotion(glassLayer);glassLayer.dataset.source=glassSig;
   glassLayer.innerHTML=glass?renderBlogGlassBackdrop(bg,vid,{position:({top:'center top',bottom:'center bottom',left:'left center',right:'right center'})[hero?.align]}):'';
   if(glass&&vid)bindBlogGlassMotion(glassLayer,canvasBg.querySelector('video'),glassLayer.querySelector('video'));
  }
  writing.dataset.glass=String(glass);glassOption.checked=Boolean(layout.glass);
  const looks=layout.writing??{},colorTitle=document.getElementById('writingTitleColor'),colorBody=document.getElementById('writingBodyColor'),opacityField=document.getElementById('writingOpacity');
  const tint=looks.opacity??(layout.theme==='night'?70:76);
  const coverInk=blogWritingColors(layout,{cover:true}),ink=blogWritingColors(layout,{cover:!glass&&Boolean(vid||bg)});
  colorTitle.value=ink.title;colorBody.value=ink.body;opacityField.value=String(tint);
  document.getElementById('writingOpacityReadout').textContent=tint+'%';document.getElementById('writingBorder').value=looks.border||'';
  writing.dataset.writingBorder=looks.border||'';writing.dataset.writingTheme=layout.theme;writing.dataset.coverTitle=String(!glass&&Boolean(vid||bg));
  writing.style?.setProperty('--writing-title',ink.title);
  writing.style?.setProperty('--writing-cover-title',coverInk.title);
  writing.style?.setProperty('--writing-body',ink.body);
  writing.style?.setProperty('--writing-alpha',String(tint/100));
  document.getElementById('writingTitlePosition').value=looks.titleAlign||'left';document.getElementById('writingBodyPosition').value=looks.bodyAlign||'left';
  const panel=looks.panel??{x:50,y:100};
  writing.dataset.boxPositioned=String(glass&&Boolean(looks.panel));writing.style?.setProperty('--box-x',String(panel.x/100));writing.style?.setProperty('--box-y',String(panel.y/100));
  document.getElementById('writingBoxGrip').hidden=!glass;document.getElementById('writingBoxControls').hidden=!glass;
  document.getElementById('writingBoxX').value=String(panel.x);document.getElementById('writingBoxY').value=String(panel.y);
  document.getElementById('writingBoxXValue').textContent=panel.x+'%';document.getElementById('writingBoxYValue').textContent=panel.y+'%';
  const shape=looks.boxShape??{},presetName=Object.keys(shapePresets).find(k=>shapePresets[k].width===shape.width&&shapePresets[k].ratio===shape.ratio);
  writing.dataset.boxShaped=String(glass&&Boolean(shape.width||shape.ratio));
  if(shape.width)writing.style?.setProperty('--box-width','clamp(min(100%,210px),'+shape.width+'%,100%)');else writing.style?.removeProperty?.('--box-width');
  if(shape.ratio)writing.style?.setProperty('--box-aspect',String(shape.ratio/100));else writing.style?.removeProperty?.('--box-aspect');
  const widthControl=document.getElementById('writingBoxWidth'),ratioControl=document.getElementById('writingBoxRatio');
  widthControl.value=String(shape.width??84);ratioControl.value=String(shape.ratio??100);
  document.getElementById('writingBoxPreset').value=presetName||((shape.width||shape.ratio)?'custom':'auto');
  document.getElementById('writingBoxWidthValue').textContent=shape.width?shape.width+'%':'Automatic';
  document.getElementById('writingBoxRatioValue').textContent=shape.ratio?(shape.ratio/100).toFixed(2)+' : 1':'Fits the writing';
  writing.style?.setProperty('--title-alignment',looks.titleAlign||'left');writing.style?.setProperty('--body-alignment',looks.bodyAlign||'left');
  canvas.dataset.theme=layout.theme;canvas.dataset.frame=hero?.frame||preset?.frame||'none';canvas.dataset.ratio=hero?.ratio||layout.templateRatio||'wide';canvas.dataset.font=layout.font;
  canvasKicker.textContent=hero?.kicker||preset?.kicker||'ROOTED IN YEVREH';
  drawHeadline();
 }
 function drawHeadline(){if(canvasHeadline)canvasHeadline.textContent=title.value.trim()||blogTemplate(layout.template)?.sample||'Your headline';}
 function bindTemplateChoices(){
  if(!blog)return;
  templates.innerHTML=BLOG_TEMPLATES.map(t=>'<button type="button" data-blog-template="'+esc(t.id)+'" class="root-template-card">'+
   '<span class="root-template-image" data-template-theme="'+esc(t.theme)+'">'+(t.art?'<img loading="lazy" src="'+esc(t.art)+'" alt="">':'')+'<span><small>'+esc(t.kicker||'ROOTED IN YEVREH')+'</small><strong>'+esc(t.sample)+'</strong></span></span>'+
   '<span class="root-template-meta"><b>'+esc(t.name)+'</b><small>'+esc(t.mood)+'</small></span></button>').join('');
  templates.onclick=e=>{const b=e.target.closest('button[data-blog-template]');if(!b||busy)return;const preset=blogTemplateDefaults(b.dataset.blogTemplate);if(!preset)return;layout={...preset,blocks:layout.blocks,...(layout.writing?{writing:layout.writing}:{}),...(layout.templateRatio?{templateRatio:layout.templateRatio}:{}),...(layout.glass?{glass:true}:{}),...(layout.hero?{hero:layout.hero}:{})};uncertain=false;drawBlocks();stage('compose');heading.textContent='Customize · '+labelOf();describe('');title.focus();};
  const starter=kind=>{
   if(busy)return;
   if((title.value||body.value)&&!window.confirm('Start a new design? Unsaved changes to this one will be lost.'))return;
   endEdit();
   layout=blogTemplateDefaults(kind==='quote'?'reflection':'studio')||normalizeBlogLayout(null);
   drawBlocks();stage('compose');
   heading.textContent=kind==='quote'?'Create a quote post':'Create a video post';
   title.placeholder=kind==='quote'?'Give your quote a title':'Give your video a title';
   body.placeholder=kind==='quote'?'Write your quote…':'Add a caption or story…';
   title.focus();
   if(kind==='video')document.querySelector('#stageBackgroundFile').focus();
  };
  document.querySelector('#createVideo').onclick=()=>{if(!busy&&(!(title.value||body.value)||window.confirm('Open Video post? Unsaved changes to this design will be lost.')))open('Video Post');};
  document.querySelector('#createQuote').onclick=()=>starter('quote');
  document.querySelector('#scheduleZone').textContent='('+Intl.DateTimeFormat().resolvedOptions().timeZone+')';
  document.querySelector('#goTemplates').onclick=()=>{if(!busy)stage('gallery');};
  document.querySelector('#goDrafts').onclick=()=>{if(!busy){stage('drafts');return refresh({showDrafts:true,showPosts:true});}};
  document.querySelector('#goTestPosts').hidden=globalThis.location?.hostname==='rootedinyevreh.com';
  document.querySelector('#goTestPosts').onclick=()=>{if(!busy){stage('published');return refresh({showDrafts:false,showPosts:true});}};
  title.addEventListener('input',drawHeadline);
  return ()=>starter('video');
 }

 const storyPlacement=document.querySelector('#storyPlacement');
 const isStoryMedia=(item,i)=>item&&i!==layout.hero?.index&&i!==layout.hero?.poster&&['photo','video','banner','audio'].includes(item.type);
 function drawStoryPlacement(){
  clearTimeout(placementTimer);
  if(!storyPlacement)return;
  const found=layout.blocks.map((item,i)=>({item,i})).filter(({item,i})=>isStoryMedia(item,i));
  storyPlacement.hidden=!found.length;if(!found.length){if(storyPlacement.innerHTML)storyPlacement.replaceChildren();return;}
  const ps=storyParagraphs(body.value);
  const clamp=n=>Math.min(Math.max(0,Number.isSafeInteger(n)?n:ps.length),ps.length);
  const positions=Array.from({length:ps.length+1},(_,k)=>k===0?'Before first paragraph':'After paragraph '+k);
  const names={photo:'Photo or GIF',video:'Video',banner:'Banner',audio:'Audio'};
  const choices=(labels,value)=>labels.map(([x,y])=>'<option value="'+esc(x)+'" '+(String(value)===String(x)?'selected':'')+'>'+esc(y)+'</option>').join('');
  const row=({item,i})=>'<div class="story-media-item" draggable="true" data-drag-story="'+i+'"><strong>'+esc(names[item.type])+'</strong>'+
   (item.caption||item.alt?'<small>'+esc((item.caption||item.alt).slice(0,110))+'</small>':'')+
   '<label>Position<select data-story-anchor="'+i+'">'+choices(positions.map((p,n)=>[n,p]),clamp(item.anchor))+'</select></label>'+
   '<label>Alignment<select data-story-align="'+i+'">'+choices([['full','Full width'],['left','Left'],['center','Center'],['right','Right']],item.alignment||'full')+'</select></label>'+
   '<div class="stack"><button type="button" class="secondary" data-story-step="-1" data-index="'+i+'" '+(!clamp(item.anchor)?'disabled':'')+'>Earlier</button><button type="button" class="secondary" data-story-step="1" data-index="'+i+'" '+(clamp(item.anchor)>=ps.length?'disabled':'')+'>Later</button></div></div>';
  storyPlacement.innerHTML='<h3>Media in your story</h3><p class="note">Drag media to a paragraph, or use Position and Alignment. Preview shows the reader layout.</p>'+positions.map((p,n)=>'<div class="story-slot" data-drop-after="'+n+'"><small>'+esc(p)+'</small>'+(n?'<p>'+esc(ps[n-1].slice(0,145))+'</p>':'')+found.filter(({item})=>clamp(item.anchor)===n).map(row).join('')+'</div>').join('');
 }
 function placeStory(index,anchor){
  if(busy||!isStoryMedia(layout.blocks[index],index)||!Number.isSafeInteger(anchor)||anchor<0||anchor>storyParagraphs(body.value).length)return;
  layout.blocks[index].anchor=anchor;clearPreview();drawStoryPlacement();describe(anchor?'Media moved after paragraph '+anchor+'.':'Media moved before the first paragraph.');
 }
 const coverKeys={ratio:'coverRatio',fit:'coverFit',align:'coverAlign',frame:'coverFrame',shade:'coverShade',kicker:'coverKicker',credit:'coverCredit'};
 const coverDefaults={ratio:'wide',fit:'cover',align:'center',frame:'none',shade:'strong',kicker:'',credit:''};
 function clearPreview(){if(preview){clearBlogMotion(preview);preview.replaceChildren();}}
 function syncCover(){
  if(!cover)return;
  const covers=layout.blocks.map((b,i)=>({b,i})).filter(({b})=>['photo','banner','video'].includes(b.type)&&(b.asset||b.url));
  const opts=rows=>rows.map(({b,i})=>'<option value="'+i+'">'+blockNames[b.type]+' '+(i+1)+'</option>').join('');
  coverMedia.innerHTML='<option value="">No cover</option>'+opts(covers);
  coverPoster.innerHTML='<option value="">No fallback still</option>'+opts(covers.filter(({b,i})=>i!==layout.hero?.index&&['photo','banner'].includes(b.type)));
  coverMedia.value=String(layout.hero?.index??'');coverPoster.value=String(layout.hero?.poster??'');
  coverPoster.disabled=layout.blocks[layout.hero?.index]?.type!=='video';
  for(const [k,id] of Object.entries(coverKeys)){const el=document.getElementById(id);el.value=layout.hero?.[k]??(k==='ratio'?layout.templateRatio:undefined)??coverDefaults[k];el.disabled=!layout.hero&&!(k==='ratio'&&layout.templateCover);}
  const selected=layout.blocks[layout.hero?.index],starter=layout.templateCover&&blogTemplate(layout.template)?.art;coverStatus.textContent=selected?(selected.type==='video'?'Silent video cover added.':'Photo cover added.'):starter?'Template background is ready.':'';
  quickCover.innerHTML=(selected||starter)?'<button type="button" class="secondary" id="removeQuickCover">Remove cover</button>':'';
  const remove=document.querySelector('#removeQuickCover');if(remove)remove.onclick=()=>{if(busy)return;const i=layout.hero?.index;if(i!==undefined)layout.blocks.splice(i,1);releaseLocalBackdrop();delete layout.hero;layout.templateCover=false;drawBlocks();describe('Cover removed from this draft.');};
 }
 const blockNames={paragraph:'Paragraph',heading:'Heading',quote:'Quote',photo:'Photo or GIF',video:'Video',banner:'Banner image',audio:'Music or audio'};
 const blockInput=(label,key,value,i,options='')=>'<label>'+label+'<input data-key="'+key+'" data-row="'+i+'" value="'+esc(value)+'" '+options+'></label>';
 function drawBlocks(){
  if(!blog)return;
  font.value=layout.font;color.value=layout.color;theme.value=layout.theme;clearPreview();
  blocks.innerHTML=layout.blocks.map((b,i)=>{
   const media=['photo','video','banner','audio'].includes(b.type), picture=['photo','banner'].includes(b.type), accept=picture?'image/jpeg,image/png,image/gif,image/webp':b.type==='video'?'video/mp4,video/webm':'audio/mpeg,audio/ogg,audio/wav,audio/mp4';
   return '<details class="blog-block" '+((b.asset||b.url)?'':'open')+'><summary>'+blockNames[b.type]+' '+(i+1)+(layout.hero?.index===i?' · Cover':'')+'</summary>'+
    (media?'<label>Upload file<input type="file" data-upload-row="'+i+'" accept="'+accept+'"></label>'+(b.asset?'<p>File uploaded. <button class="secondary" type="button" data-move="clear-asset" data-row="'+i+'">Use a link instead</button></p>':blockInput('Or use an HTTPS link','url',b.url??'',i,'type="url" maxlength="1600"'))+(picture?blockInput('Image description','alt',b.alt??'',i,'maxlength="180"'):'')+blockInput('Caption (optional)','caption',b.caption??'',i,'maxlength="240"'):
     '<label>Text<textarea data-key="text" data-row="'+i+'" maxlength="'+(b.type==='heading'?120:1800)+'">'+esc(b.text??'')+'</textarea></label>')+
     '<div class="stack"><button type="button" class="secondary" data-move="up" data-row="'+i+'" '+(!i?'disabled':'')+'>Move up</button><button type="button" class="secondary" data-move="down" data-row="'+i+'" '+(i===layout.blocks.length-1?'disabled':'')+'>Move down</button><button type="button" class="secondary" data-move="remove" data-row="'+i+'">Remove block</button></div></details>';
  }).join('');syncCover();drawCanvas();drawStoryPlacement();
 }
 function readyLayout(){return blog?normalizeBlogLayout(layout):null;}
 if(blog){
  font.onchange=()=>{layout.font=font.value;clearPreview();};color.onchange=()=>{layout.color=color.value;drawCanvas();clearPreview();};theme.onchange=()=>{layout.theme=theme.value;drawCanvas();clearPreview();};
  const options=document.querySelector('#blogOptions'),style=document.querySelector('#styleToggle');
  style.onclick=()=>{options.open=!options.open;};options.ontoggle=()=>style.setAttribute('aria-expanded',String(options.open));
  coverMedia.onchange=()=>{if(coverMedia.value==='')delete layout.hero;else layout.hero={...coverDefaults,ratio:layout.templateRatio||coverDefaults.ratio,...layout.hero,index:Number(coverMedia.value),poster:null,posterAsset:null};syncCover();drawCanvas();clearPreview();};
  coverPoster.onchange=()=>{if(layout.hero)layout.hero.poster=coverPoster.value===''?null:Number(coverPoster.value);drawCanvas();clearPreview();};
  for(const [k,id] of Object.entries(coverKeys))document.getElementById(id).oninput=e=>{if(k==='ratio'&&!['wide','editorial','square','portrait'].includes(e.target.value))return;if(layout.hero)layout.hero[k]=e.target.value;else if(k==='ratio'&&layout.templateCover)layout.templateRatio=e.target.value;drawCanvas();clearPreview();};
  blocks.oninput=e=>{const item=layout.blocks[Number(e.target.dataset.row)],key=e.target.dataset.key;if(item&&['url','alt','caption','text'].includes(key)){item[key]=e.target.value;if(key==='url')syncCover();clearPreview();}};
  blocks.onclick=e=>{const b=e.target.closest('button[data-move]');if(!b||busy)return;const i=Number(b.dataset.row),dest=b.dataset.move==='up'?i-1:i+1;if(!layout.blocks[i])return;const coverBlock=layout.blocks[layout.hero?.index],posterBlock=layout.blocks[layout.hero?.poster];if(b.dataset.move==='remove')layout.blocks.splice(i,1);else if(b.dataset.move==='clear-asset')delete layout.blocks[i].asset;else if(dest>=0&&dest<layout.blocks.length)[layout.blocks[i],layout.blocks[dest]]=[layout.blocks[dest],layout.blocks[i]];if(layout.hero){const pos=layout.blocks.indexOf(coverBlock);if(pos<0||(!coverBlock.asset&&!coverBlock.url))delete layout.hero;else{layout.hero.index=pos;const alt=layout.blocks.indexOf(posterBlock);layout.hero.poster=alt<0?null:alt;}}drawBlocks();};
  document.querySelector('#blockActions').onclick=e=>{const b=e.target.closest('button[data-add-block]');if(!b||busy||!Object.hasOwn(blockNames,b.dataset.addBlock))return;if(layout.blocks.length>=10){describe('This preview supports up to 10 content blocks.');return;}layout.blocks.push({type:b.dataset.addBlock});drawBlocks();blocks.querySelector('details:last-child input,details:last-child textarea')?.focus();};


  const setWriting=(key,value)=>{layout.writing={...layout.writing,[key]:value};drawCanvas();clearPreview();};
  document.getElementById('writingTitleColor').oninput=e=>{if(/^#[a-f0-9]{6}$/i.test(e.target.value))setWriting('title',e.target.value);};
  document.getElementById('writingBodyColor').oninput=e=>{if(/^#[a-f0-9]{6}$/i.test(e.target.value))setWriting('body',e.target.value);};
  document.getElementById('writingOpacity').oninput=e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=0&&n<=100)setWriting('opacity',n);};
  document.getElementById('writingBorder').onchange=e=>{if(['','none','line'].includes(e.target.value))setWriting('border',e.target.value);};
  for(const [field,key] of [['writingTitlePosition','titleAlign'],['writingBodyPosition','bodyAlign']])document.getElementById(field).onchange=e=>{if(['left','center','right'].includes(e.target.value))setWriting(key,e.target.value);};
  const boxGrip=document.getElementById('writingBoxGrip'),boxControls=document.getElementById('writingBoxControls');let boxDrag=null;
  const readBox=()=>layout.writing?.panel??{x:50,y:100},limitPct=n=>Math.min(100,Math.max(0,Math.round(n)));
  for(const [field,key] of [['writingBoxX','x'],['writingBoxY','y']])document.getElementById(field).oninput=e=>{if(!busy&&!boxGrip.hidden)setWriting('panel',{...readBox(),[key]:limitPct(Number(e.target.value))});};
  document.getElementById('resetWritingBox').onclick=()=>{if(!busy&&layout.writing?.panel){delete layout.writing.panel;drawCanvas();clearPreview();}};
  document.getElementById('writingBoxPreset').onchange=e=>{
   if(busy||boxGrip.hidden)return;
   if(e.target.value==='auto'){if(layout.writing)delete layout.writing.boxShape;drawCanvas();clearPreview();}
   else if(Object.hasOwn(shapePresets,e.target.value))setWriting('boxShape',{...shapePresets[e.target.value]});
  };
  for(const [id,key,min,max] of [['writingBoxWidth','width',30,100],['writingBoxRatio','ratio',50,250]])document.getElementById(id).oninput=e=>{
   const n=Number(e.target.value);if(!busy&&!boxGrip.hidden&&Number.isInteger(n)&&n>=min&&n<=max)setWriting('boxShape',{...layout.writing?.boxShape,[key]:n});
  };
  boxGrip.onclick=()=>{boxControls.open=true;document.getElementById('writingBoxX').focus();};
  boxGrip.onpointerdown=e=>{
   suppressBoxClick=false;if(busy||boxGrip.hidden||!e.isPrimary||e.button!==0)return;
   const shell=document.getElementById('canvasStage'),dim=getComputedStyle(shell),width=shell.clientWidth-parseFloat(dim.paddingLeft)-parseFloat(dim.paddingRight);
   const ratio=canvas.dataset.ratio||'wide',coverWidth=({wide:544,editorial:560,square:520,portrait:480})[ratio],coverRatio=({wide:16/9,editorial:4/3,square:1,portrait:4/5})[ratio];
   const chosenWidth=layout.writing?.boxShape?.width;const boxWidth=chosenWidth?Math.min(width,Math.max(210,width*chosenWidth/100)):Math.min(width*.84,680);
   boxDrag={id:e.pointerId,x:e.clientX,y:e.clientY,initial:readBox(),dx:Math.max(8,width-boxWidth),dy:Math.max(56,Math.min(width,coverWidth)/coverRatio),moved:false};
   boxGrip.setPointerCapture(e.pointerId);
  };
  boxGrip.onpointermove=e=>{
   if(!boxDrag||e.pointerId!==boxDrag.id||busy)return;
   const dx=e.clientX-boxDrag.x,dy=e.clientY-boxDrag.y;if(!boxDrag.moved&&Math.hypot(dx,dy)<4)return;
   boxDrag.moved=true;setWriting('panel',{x:limitPct(boxDrag.initial.x+dx*100/boxDrag.dx),y:limitPct(boxDrag.initial.y+dy*100/boxDrag.dy)});
  };
  let suppressBoxClick=false;
  boxGrip.addEventListener('click',e=>{if(suppressBoxClick&&e.detail){suppressBoxClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
  boxGrip.onpointerup=boxGrip.onpointercancel=boxGrip.onlostpointercapture=e=>{if(boxDrag?.id===e.pointerId){suppressBoxClick=boxDrag.moved;boxDrag=null;}};
  document.getElementById('resetWritingStyle').onclick=()=>{delete layout.writing;drawCanvas();clearPreview();};
  document.getElementById('storyGlass').onchange=e=>{layout.glass=e.target.checked;drawCanvas();clearPreview();};
  body.addEventListener('input',()=>{
   if(!layout.blocks.some(isStoryMedia))return;
   clearTimeout(placementTimer);
   placementTimer=setTimeout(()=>{if(run===currentGeneration()&&blogStage==='compose')drawStoryPlacement();},180);
  });
  body.addEventListener('blur',()=>{if(run===currentGeneration()&&blogStage==='compose'&&layout.blocks.some(isStoryMedia))drawStoryPlacement();});
  storyPlacement.onchange=e=>{
   const {storyAnchor,storyAlign}=e.target.dataset;
   if(storyAnchor!==undefined){const i=Number(storyAnchor);placeStory(i,Number(e.target.value));storyPlacement.querySelector('[data-story-anchor="'+i+'"]')?.focus();}
   if(storyAlign!==undefined&&isStoryMedia(layout.blocks[Number(storyAlign)],Number(storyAlign))&&['left','center','right','full'].includes(e.target.value)){layout.blocks[Number(storyAlign)].alignment=e.target.value;clearPreview();describe('Media alignment updated.');}
  };
  storyPlacement.onclick=e=>{const button=e.target.closest('button[data-story-step]');if(!button)return;
   const i=Number(button.dataset.index),n=storyParagraphs(body.value).length, p=Math.min(layout.blocks[i]?.anchor??n,n);
   placeStory(i,p+Number(button.dataset.storyStep));storyPlacement.querySelector('[data-story-anchor="'+i+'"]')?.focus();};
  storyPlacement.ondragstart=e=>{const item=e.target.closest('[data-drag-story]');if(!item||!e.dataTransfer)return;dragItem=Number(item.dataset.dragStory);e.dataTransfer.setData('text/plain','rooted-story-media');e.dataTransfer.effectAllowed='move';};
  storyPlacement.ondragover=e=>{if(dragItem===null||!e.target.closest('[data-drop-after]'))return;e.preventDefault();e.dataTransfer.dropEffect='move';};
  storyPlacement.ondrop=e=>{const slot=e.target.closest('[data-drop-after]');if(dragItem===null||!slot)return;e.preventDefault();placeStory(dragItem,Number(slot.dataset.dropAfter));dragItem=null;};
  storyPlacement.ondragend=()=>{dragItem=null;};
  const coverFile=document.querySelector('#coverFile'),stageFile=document.querySelector('#stageBackgroundFile'),storyFile=document.querySelector('#storyFile');
  async function putBlogMedia(file,name){
    const data=await api(null,{action:'prepare_blog_upload',mime:file.type,size:file.size});
    const url=new URL(data.url);
    if(url.origin!=='https://vepavlocemglitiwnlai.supabase.co'||!url.pathname.startsWith('/storage/v1/object/upload/sign/rooted-preview-blog-media/')||!url.searchParams.has('token'))throw Error('Private upload could not be verified.');
    const payload=new FormData();payload.append('cacheControl','60');payload.append('',file,name||file.name||'upload');
    const upload=await fetch(url.href,{method:'PUT',headers:{'x-upsert':'false'},body:payload,credentials:'omit',redirect:'error'});
    if(!upload.ok)throw Error('Upload failed. Try a supported file of 20 MB or less.');
   return data;
  }
  async function uploadFile(field,{item=null,asCover=false,storyAnchor=null}={}){
   const file=field.files?.[0];if(!file||busy)return;
   const chosen=file.type.startsWith('image/')?'photo':file.type.startsWith('video/')?'video':'audio';
   if(file.size>20971520||file.size<1||!file.type||!field.accept.split(',').includes(file.type)){describe('Choose a supported media file up to 20 MB.');field.value='';return;}
   const replacing=asCover?layout.hero?.index:null;
   if(!item&&replacing==null&&layout.blocks.length>=10){describe('Remove a media or text block before adding another.');field.value='';return;}
   let local=null;if(asCover){local=URL.createObjectURL(file);pendingBackdrop={url:local,video:chosen==='video'};drawCanvas();}setBusy(true);describe(asCover?'Cover shown. Uploading it privately…':'Uploading private media…');
   try{
    const stillTask=asCover&&chosen==='video'&&typeof captureBlogVideoStill==='function'?captureBlogVideoStill(local):null;
    const data=await putBlogMedia(file);
    let posterAsset=null;
    if(stillTask){
     const still=await stillTask;
     if(still&&run===currentGeneration())try{posterAsset=(await putBlogMedia(still,'video-poster.jpg')).asset;}catch{}
    }
    if(run!==currentGeneration())return;
    const alt=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim().slice(0,180);
    const next=item??{type:asCover&&chosen==='photo'?'banner':chosen,caption:''};
    next.asset=data.asset;delete next.url;if(!asCover&&Number.isSafeInteger(storyAnchor)){next.anchor=storyAnchor;next.alignment='full';}
    if(['photo','banner'].includes(next.type)&&!next.alt)next.alt=alt||(asCover?'Article cover':'Article photo');
    if(!item||asCover){const slot=replacing??layout.blocks.length;layout.blocks[slot]=next;if(asCover)layout.hero={...coverDefaults,ratio:layout.templateRatio||coverDefaults.ratio,...layout.hero,fit:'cover',index:slot,poster:null,posterAsset};}
    if(asCover){releaseLocalBackdrop();localBackdrop={...pendingBackdrop,asset:data.asset};pendingBackdrop=null;}
   drawBlocks();describe(asCover?'Background added. Change the aspect ratio or upload a replacement anytime.':'Media added privately. Save draft to keep it.');
   }catch(err){describe(err.message);}
   finally{field.value='';if(local){if(pendingBackdrop?.url===local){pendingBackdrop=null;if(run===currentGeneration())drawCanvas();}if(localBackdrop?.url!==local)URL.revokeObjectURL(local);}if(run===currentGeneration())setBusy(false);}
  }
  coverFile.onchange=()=>uploadFile(coverFile,{asCover:true});stageFile.onclick=()=>{stageFile.value='';};stageFile.onchange=()=>uploadFile(stageFile,{asCover:true});
  storyFile.onclick=()=>{bodyMediaAnchor=storyPositionAt(body.value,body.selectionEnd);};
  storyFile.onchange=()=>{const anchor=bodyMediaAnchor??storyPositionAt(body.value,body.selectionEnd);bodyMediaAnchor=null;return uploadFile(storyFile,{storyAnchor:anchor});};
  blocks.onchange=e=>{
   const field=e.target;if(!field.matches('[data-upload-row]'))return;
   const i=Number(field.dataset.uploadRow),item=layout.blocks[i];if(item)uploadFile(field,{item,asCover:i===layout.hero?.index});
  };
  const switcher=document.querySelector('#switchPreview'),back=document.querySelector('#backToWriting');
  const show=email=>{
   const norm=readyLayout();
   if(!norm){describe('Complete the unfinished text or media block first.');return;}
   reviewEmail=email;stage('review');clearPreview();
   switcher.textContent=email?'Article preview':'Email preview';
   preview.innerHTML=renderBlogPost({title:title.value||'Untitled post',body:body.value,blog_layout:norm},{email,href:location.origin+'/blog/'});
   document.querySelector('#draftSocialBox').hidden=email;
   if(!email){bindBlogMotion(preview);mountSocial(document.querySelector('#draftSocialKit'),{title:title.value,body:body.value,blog_layout:norm});}
   back.focus();describe(email?'Email preview only. No subscribers were contacted.':'Preview only. Nothing is published.');
  };
  back.onclick=()=>{stage('compose');document.querySelector('#showSite').focus();};
  document.querySelector('#showSite').onclick=()=>show(false);switcher.onclick=()=>show(!reviewEmail);
 }
 const describe=(msg)=>{if(run===currentGeneration())status.textContent=msg;};
 function endEdit(){releaseLocalBackdrop();editing=null;uncertain=false;if(blog){title.placeholder='Give your post a title';body.placeholder='Start writing…';stage('gallery');}else composer.hidden=false;form.reset();layout=normalizeBlogLayout(null);drawBlocks();heading.textContent=blog?'Write a post':'Create private draft';btn.textContent='Save draft';cancel.hidden=true;}
 function setBusy(value){busy=value;btn.disabled=value;cancel.disabled=value;if(blog){document.querySelector('#coverFile').disabled=value;document.querySelector('#stageBackgroundFile').disabled=value;if(publishButton){publishButton.disabled=value;scheduleButton.disabled=value;removeReview.disabled=value;}document.querySelector('#storyFile').disabled=value;document.querySelector('#showSite').disabled=value;}for(const pane of [list,published,scheduledList])pane?.querySelectorAll('button').forEach(b=>b.disabled=value);}
 function buttons(d){
  if(!blog)return '';
  const attrs=' data-id="'+esc(d.id)+'"';
  const other=d.published_at,scheduled=other&&Date.parse(other)>Date.now();
  return '<div class="stack"><button class="secondary" type="button" data-draft-action="edit"'+attrs+'>Edit</button><button class="secondary" type="button" data-draft-action="remove"'+attrs+'>Remove</button>'+(scheduled?'<button class="secondary" type="button" data-draft-action="unschedule"'+attrs+'>Return to drafts</button>':'')+(!other&&role==='owner'?'<button class="action" type="button" data-draft-action="review"'+attrs+'>Preview</button>':'')+'</div>';
 }
 function localDate(iso){
  const d=new Date(iso);
  if(!Number.isFinite(d.getTime()))return '';
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 }
 function loadEdit(d){
  releaseLocalBackdrop();editing=d;uncertain=false;title.value=d.title;body.value=d.body;
  layout=normalizeBlogLayout(d.blog_layout)??normalizeBlogLayout(null);drawBlocks();stage('compose');
  heading.textContent='Continue design · '+labelOf();btn.textContent=d.published_at?'Save post changes':'Save changes';
  scheduleAt.value=d.published_at&&Date.parse(d.published_at)>Date.now()?localDate(d.published_at):'';
  cancel.hidden=false;describe('Editing “'+d.title+'”.');title.focus();
 }
 async function refresh({showDrafts=!blog||listReady||blogStage==='drafts',showPosts=!!published&&(postsReady||blogStage==='drafts'||blogStage==='published')}={}){
  const tasks=[];
  if(showDrafts){
   const req=++listEpoch;
   tasks.push((async()=>{
    try{
     const data=await api({tab:'drafts',kind});if(run!==currentGeneration()||req!==listEpoch)return;
     drafts=data.rows;listReady=true;list.innerHTML=drafts.length?drafts.map(d=>'<article class="item"><div><strong>'+esc(d.title)+'</strong><p style="white-space:pre-wrap">'+esc(blog&&d.body.length>180?d.body.slice(0,180)+'…':d.body)+'</p><small>'+esc(d.media_url||'')+'</small>'+buttons(d)+'</div><span class="tag">Private draft</span></article>').join(''):'<p class="muted">No saved drafts yet.</p>';
     setBusy(busy);
    }catch(err){if(run===currentGeneration()&&req===listEpoch){list.textContent=err.message;throw err;}}
   })());
  }
  if(showPosts&&published){
   const req=++postEpoch;
   tasks.push((async()=>{
   try{const posts=await api({tab:'preview_blog'});if(run!==currentGeneration()||req!==postEpoch)return;postsReady=true;
    postsForManagement=posts.rows;
    const timestamp=Date.now(),posted=posts.rows.filter(d=>Date.parse(d.published_at)<=timestamp),scheduled=posts.rows.filter(d=>Date.parse(d.published_at)>timestamp);
    document.querySelector('#scheduledSection').hidden=!scheduled.length;
    scheduledList.innerHTML=scheduled.map(d=>'<article class="item"><div><strong>'+esc(d.title)+'</strong><p>Scheduled for '+esc(scheduleLabel(d.published_at))+'</p>'+buttons(d)+'</div></article>').join('');
    published.innerHTML=posted.length?posted.map(d=>'<div>'+renderBlogPost(d,{thumbnail:true})+buttons(d)+'</div>').join(''):'<p class="muted">No test posts have been published yet.</p>';
    const socialBox=document.querySelector('#publishedSocialBox'),postPicker=document.querySelector('#socialTestPost');
    socialBox.hidden=!posted.length;
    postPicker.innerHTML=posted.map((d,i)=>'<option value="'+i+'">'+esc(d.title)+'</option>').join('');
    postPicker.onchange=()=>{const chosen=posted[Number(postPicker.value)];if(chosen)mountSocial(document.querySelector('#testSocialKit'),chosen);};
    if(posted.length){postPicker.value='0';postPicker.onchange();}
    publishedCardObserver?.disconnect();
    const showStill=video=>{video.src=video.dataset.stillSrc;delete video.dataset.stillSrc;};
    const videos=published.querySelectorAll('video[data-still-src]');
    if(videos.length&&typeof IntersectionObserver==='function'){
     publishedCardObserver=new IntersectionObserver((entries,observer)=>{for(const {isIntersecting,target} of entries)if(isIntersecting){observer.unobserve(target);showStill(target);}});
     for(const video of videos)publishedCardObserver.observe(video);
    }else for(const video of videos)showStill(video);
    setBusy(busy);
   }catch(err){if(run===currentGeneration()&&req===postEpoch){published.textContent=err.message;}}
   })());
  }
  await Promise.allSettled(tasks);
 }
 const refreshAfterSave=async success=>{describe(success);try{await refresh();}catch{describe(success+' The list could not refresh. Reopen this section.');}};
 cancel.onclick=()=>{if(!busy)endEdit();};
 const startVideoStory=bindTemplateChoices();
 async function removeOrUnschedule(d,unschedule=false){
  if(d.published_at&&role!=='owner')return;
  const prompt=unschedule?'Cancel the schedule and return “'+d.title+'” to drafts?':d.published_at?'Remove “'+d.title+'” from the test blog or schedule? Its source will be archived.':'Remove “'+d.title+'” from your saved drafts? It will not be permanently deleted.';
  if(!window.confirm(prompt))return;
  setBusy(true);
  try{
   await api(null,{action:unschedule?'cancel_schedule':d.published_at?'remove_post':'remove_blog',id:d.id,revision:d.revision});
   if(run!==currentGeneration())return;
   if(editing?.id===d.id)endEdit();
   if(unschedule)stage('drafts');
   await refreshAfterSave(unschedule?'Schedule canceled. The post is back in Drafts.':d.published_at?'Post removed from the test blog or schedule.':'Draft removed from your list.');
  }catch(err){describe(err.message);}finally{if(run===currentGeneration())setBusy(false);}
 }
 async function handleSavedClick(e){
  const action=e.target.closest('button[data-draft-action]');if(!blog||busy||!action||run!==currentGeneration())return;
  const d=[...drafts,...postsForManagement].find(x=>String(x.id)===action.dataset.id);if(!d)return;
  if(['edit','review'].includes(action.dataset.draftAction)){
   loadEdit(d);if(action.dataset.draftAction==='review')document.querySelector('#showSite').click();
  }else if(action.dataset.draftAction==='remove'||action.dataset.draftAction==='unschedule')await removeOrUnschedule(d,action.dataset.draftAction==='unschedule');
 }
 for(const pane of [list,published,scheduledList])pane?.addEventListener('click',handleSavedClick);
 if(removeReview)removeReview.onclick=()=>{
  if(busy||uncertain)return;
  if(editing){const d=editing;return removeOrUnschedule({...d,title:title.value||'Untitled post'});}
  if(window.confirm('Discard this unsaved preview and return to Templates?')){endEdit();describe('Unsaved preview discarded.');}
 };

 async function persistCurrent(){
  const data=Object.fromEntries(new FormData(form)),design=readyLayout();
  if(!String(data.title||'').trim()||!String(data.body||'').trim()){describe('Add a title and write your story before saving.');return null;}
  if(blog&&!design){describe('Complete or remove unfinished content blocks before saving.');return null;}
  if(blog)data.blog_layout=design;
  const prior=editing;
  const result=await api(null,prior?{action:prior.published_at?'update_post':'update_blog',id:prior.id,revision:prior.revision,title:data.title,body:data.body,blog_layout:data.blog_layout}:{action:'save_draft',kind,...data});
  if(run!==currentGeneration())return null;
  if(blog){const id=prior?result.id:result.draft?.id,revision=prior?result.revision:result.draft?.revision;
   if(!id||!Number.isSafeInteger(revision)||(prior&&(id!==prior.id||revision!==prior.revision+1))){uncertain=true;throw Error('The save could not be confirmed. Reopen this post before trying again.');}
   editing={id,revision,published_at:prior?.published_at};heading.textContent='Customize · '+labelOf();btn.textContent=editing.published_at?'Save post changes':'Save changes';cancel.hidden=false;
  }else form.reset();
  return blog?editing:{ok:true};
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||btn.disabled||run!==currentGeneration())return;
  if(editing?.published_at&&Date.parse(editing.published_at)<=Date.now())return savePosted();
  setBusy(true);try{const saved=await persistCurrent();if(saved&&run===currentGeneration())await refreshAfterSave(saved.published_at?'Scheduled post updated.':'Private draft saved.');}
  catch(err){describe(err.message);}finally{if(run===currentGeneration())setBusy(false);}
 });
 async function savePosted(){
  if(busy||uncertain||role!=='owner'||run!==currentGeneration()||!editing?.published_at)return;
  if(!window.confirm('Save these changes to the protected test post? Nothing will go live or be emailed.'))return;
  setBusy(true);
  try{
   const saved=await persistCurrent();
   if(!saved||run!==currentGeneration())return;
   if(blogStage==='review')document.querySelector('#showSite').click();
   await refreshAfterSave('Changes saved to this test post.');
  }catch(err){
   if(!err.status||err.status===409||err.status>=500)uncertain=true;
   if(uncertain&&publishButton)publishButton.hidden=true;
   describe(uncertain?'The update could not be confirmed. Reopen this post from Test posts before trying again.':err.message);
  }finally{if(run===currentGeneration())setBusy(false);}
 }
 async function commitReview(schedule=false){
  if(busy||uncertain||role!=='owner'||run!==currentGeneration())return;
  const design=readyLayout(),nextTitle=title.value.trim(),nextBody=body.value.trim();
  if(!design||!nextTitle||!nextBody){describe('Add a title and story and finish all media before publishing.');return;}
  const when=schedule?reviewSchedule(scheduleAt.value):null;
  if(when?.error){describe(when.error);return;}
  const isPosted=editing?.published_at&&Date.parse(editing.published_at)<=Date.now();
  if(isPosted){if(schedule){describe('This test post is already published.');return;}return savePosted();}
  if(!window.confirm(schedule?'Schedule this test post for '+when.label+'? Nothing will go live or be emailed.':'Publish to the protected test blog now? Nothing will go live or be emailed.'))return;
  setBusy(true);let attempted=false;
  try{
   const saved=editing??await persistCurrent();if(!saved||run!==currentGeneration())return;
   attempted=true;
   await api(null,{action:schedule?'schedule_blog':'publish_blog',id:saved.id,revision:saved.revision,existingPost:Boolean(saved.published_at),title:nextTitle,body:nextBody,blog_layout:design,...(schedule?{publishAt:when.iso}:{})});
   if(run!==currentGeneration())return;endEdit();stage(schedule?'drafts':'published');
   await refreshAfterSave(schedule?'Test post scheduled for '+when.label+'.':'Published to the protected test blog.');
  }catch(err){
   if(attempted&&(!err.status||err.status===409||err.status>=500)){uncertain=true;stage('review');describe('Change could not be confirmed. Check Drafts and Test posts before trying again.');}
   else describe(err.message);
  }finally{if(run===currentGeneration())setBusy(false);}
 }
 if(publishButton){publishButton.onclick=()=>commitReview();scheduleButton.onclick=()=>commitReview(true);}
 onCleanup(()=>{clearTimeout(placementTimer);releaseLocalBackdrop();});
 drawBlocks();if(blog){if(initialVideoStory)startVideoStory();else stage(new URLSearchParams(location.search).get('section')==='posts'?'published':'gallery');}
 try{await refresh();}catch(err){if(run===currentGeneration()){list.textContent=err.message;describe('Drafts did not load. Reopen this section before editing.');return;}}
 if(run===currentGeneration())setBusy(false);
}
