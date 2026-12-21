import {attachSoundVideo,playableVideoUrl,videoRatios} from './studio-video-player.mjs';
import {isVideoAsset,normalizeVideoSettings,defaultVideoSettings,videoDraftLayout} from './video-draft.mjs';
export {videoDraftLayout} from './video-draft.mjs';
import {renderEditedVideo,MAX_VIDEO_BYTES} from './video-export.mjs';
import {seedSocialStudio} from './social-studio.mjs';
import {socialPresets,getSocialPreset,presetDescription} from './social-presets.mjs';

const scopes={client:{origin:'https://lnrmepkyvhxordxmaohp.supabase.co',bucket:'rooted-client-blog-media'},test:{origin:'https://vepavlocemglitiwnlai.supabase.co',bucket:'rooted-preview-blog-media'}};
const validAsset=isVideoAsset;
const mediaURL=asset=>'/api/admin-records?tab=blog_media&asset='+encodeURIComponent(asset);
export async function uploadPrivateVideo(file,scope,api,request=fetch){return uploadPrivateAsset(file,scope,api,request,false);}
export async function uploadPrivateCover(file,scope,api,request=fetch){return uploadPrivateAsset(file,scope,api,request,true);}
async function uploadPrivateAsset(file,scope,api,request,cover){
 const target=scopes[scope];
 if(!target)throw Error('Private video upload is unavailable in this environment.');
 if(!file||!(cover?['image/jpeg','image/png','image/webp']:['video/mp4','video/webm']).includes(file.type)||file.size<1||file.size>20971520)throw Error(cover?'Choose a supported cover image.':'Choose MP4 or WebM up to 20 MB.');
 const data=await api(null,{action:'prepare_blog_upload',mime:file.type,size:file.size});
 let url;try{url=new URL(data.url);}catch{throw Error('Private upload address unavailable.');}
 if(!(cover?/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(data.asset||''):validAsset(data.asset))||url.origin!==target.origin||url.pathname!=='/storage/v1/object/upload/sign/'+target.bucket+'/'+data.asset||!url.searchParams.has('token')||url.username||url.password)throw Error('Private upload address could not be verified.');
 const payload=new FormData();payload.append('cacheControl','60');payload.append('',file,file.name);
 const result=await request(url.href,{method:'PUT',headers:{'x-upsert':'false'},body:payload,credentials:'omit',redirect:'error'});
 if(!result.ok)throw Error('Private upload failed. Try again.');
 return data.asset;
}
export function mountVideoStudio({view,api,esc,role,scope,canEdit=false,canArchive=false,open,isCurrent=()=>true,demoExportSource=null,uploadAsset=null,resolveAsset=mediaURL}){
 let player=null,localUrl=null,file=null,asset=null,editing=null,rows=[],stopped=false,busy=false,ratio='16:9',preset=null,previewStart=0,previewEnd=null,exported=null,exportJob=null,posterFile=null,posterAsset=null,posterUrl=null,createId=null,restoring=null;
 const present=()=>!stopped&&isCurrent();
 view.innerHTML='<div class="studio-addons"><div class="studio-actions"><button type="button" class="secondary" id="videoBack">← Creator Studio</button><button type="button" class="secondary" id="videoStory">Design a video story</button></div><h1>Video Post</h1><p class="studio-intro">Prepare a video post and review the clean playback experience.</p><div class="studio-grid"><section class="panel"><h2>Video preview</h2><div class="studio-video-preview" id="videoPreview"><div class="studio-video-empty">Choose a video file or paste a direct MP4 / WebM link.</div></div><p class="note">Only the sound button appears over the video. Tap the video or use Space / Enter to play and pause.</p><label class="studio-field">Upload video (MP4, WebM · 20 MB max)<input id="videoFile" type="file" accept="video/mp4,video/webm"></label><label class="studio-field">Or media link<input id="videoLink" type="url" maxlength="2048" placeholder="https://…"></label><div class="studio-actions"><button type="button" class="secondary" id="videoLoadLink">Preview link</button><button type="button" class="secondary" id="videoRemoveMedia">Remove selection</button></div><hr class="studio-divider"><h2>Preview settings</h2><label class="studio-field">Social media format<select id="videoPreset"><option value="">Custom framing</option></select></label><p class="note" id="videoPresetInfo" aria-live="polite"></p><div class="studio-video-settings"><label class="studio-field">Aspect ratio<select id="videoRatio"><option>16:9</option><option>9:16</option><option>1:1</option><option>4:5</option></select></label><label class="studio-field">Sound level <output id="videoVolumeValue">100%</output><input type="range" id="videoVolume" min="0" max="100" value="100"></label><label class="studio-field">Start (seconds)<input id="videoStart" type="number" min="0" step=".1" value="0" disabled></label><label class="studio-field">End (seconds)<input id="videoEnd" type="number" min="0" step=".1" disabled></label></div><button type="button" class="secondary" id="videoTrim" disabled>Preview selected range</button><label class="studio-field">On-video caption (optional)<input id="videoCaption" maxlength="240" placeholder="Add a short caption"></label><p class="note">The caption appears on the preview and is included in a rendered copy.</p><div class="studio-actions"><button type="button" class="secondary" id="videoCapture">Use current frame as cover</button><button type="button" class="secondary" id="videoClearCover" hidden>Remove cover</button></div><img class="studio-video-cover" id="videoCover" alt="Selected video cover" hidden><p class="note" id="videoCoverStatus" role="status"></p><p class="note">Preview your settings, then render a new edited video. Your source is kept unchanged. Export requires a local file or private saved video (up to 180 seconds per export).</p><div class="studio-actions"><button type="button" class="action" id="videoExport">Render edited copy</button><button type="button" class="secondary" id="videoCancelExport" hidden>Cancel export</button><button type="button" class="secondary" id="videoDownload" hidden>Download edited copy</button><button type="button" class="secondary" id="videoApply" hidden>Use edited copy in draft</button></div><p id="videoExportStatus" role="status"></p><p id="videoPreviewStatus" role="status"></p></section><div><section class="panel"><h2 id="videoHeading">Create private video draft</h2><form id="videoDraftForm"><label class="studio-field">Title<input id="videoTitle" maxlength="120" required placeholder="Give your video a title"></label><label class="studio-field">Description<textarea id="videoBody" maxlength="10000" rows="5" required placeholder="Tell your audience about this video…"></textarea></label><div class="studio-actions"><button type="submit" class="action" id="saveVideo">Save private draft</button><button type="button" class="secondary" id="newVideo">New draft</button>'+(role==='owner'?'<button type="button" class="secondary" id="videoSocial">Prepare social post</button>':'')+'</div><p role="status" id="videoSaveStatus"></p><p class="note">Saving keeps your media private. This does not publish to the website or a social platform.</p></form></section><section class="panel"><h2>My saved video drafts</h2><div id="videoSaved" class="studio-draft-list" aria-live="polite">Loading…</div></section></div></div></div>';
 const $=id=>view.querySelector('#'+id),field=$('videoFile'),link=$('videoLink'),status=$('videoPreviewStatus'),saveStatus=$('videoSaveStatus'),form=$('videoDraftForm'),start=$('videoStart'),end=$('videoEnd'),trim=$('videoTrim'),volume=$('videoVolume'),saved=$('videoSaved');
 $('videoPreset').innerHTML='<option value="">Custom framing</option>'+socialPresets.map(p=>'<option value="'+p.id+'">'+esc(p.label)+' · '+p.ratio+'</option>').join('');
 function paintPreset(){const p=getSocialPreset(preset);$('videoPreset').value=p?.id||'';$('videoPresetInfo').textContent=p?presetDescription(p)+' Browser export may be WebM; convert to MP4 if your destination requires it.':'Select a platform format or choose your own aspect ratio.';}
 function applyRatio(){if(player){player.frame.style.aspectRatio=videoRatios[ratio];player.frame.style.maxWidth=ratio==='9:16'?'320px':ratio==='4:5'?'440px':ratio==='1:1'?'480px':'720px';}}
 $('videoPreset').onchange=()=>{const p=getSocialPreset($('videoPreset').value);preset=p?.id||null;if(p){ratio=p.ratio;$('videoRatio').value=ratio;}clearExport();paintPreset();applyRatio();};
 paintPreset();
 function clearPlayer(){player?.dispose();player=null;if(localUrl){URL.revokeObjectURL(localUrl);localUrl=null;}start.disabled=true;end.disabled=true;trim.disabled=true;previewStart=0;previewEnd=null;start.value='0';end.value='';$('videoPreview').innerHTML='<div class="studio-video-empty">Choose a video file or paste a direct MP4 / WebM link.</div>';}
 function display(src,localFile=null){
  clearPlayer();if(localFile){localUrl=URL.createObjectURL(localFile);src=localUrl;}if(!src)return;
  player=attachSoundVideo($('videoPreview'),{src,ratio:videoRatios[ratio],autoplay:true,poster:posterUrl||(posterAsset?resolveAsset(posterAsset):undefined)});
  const overlay=document.createElement('div');overlay.className='studio-video-caption';player.frame.append(overlay);paintCaption();
  const v=player.video;v.volume=Number(volume.value)/100;player.frame.style.maxWidth=ratio==='9:16'?'320px':ratio==='4:5'?'440px':ratio==='1:1'?'480px':'720px';
  v.addEventListener('loadedmetadata',()=>{if(!Number.isFinite(v.duration)||v.duration<=0)return;start.disabled=end.disabled=trim.disabled=false;start.max=end.max=String(v.duration);end.value=String(v.duration);if(restoring){start.value=String(Math.min(restoring.start,Math.max(0,v.duration-.1)));if(restoring.end!==null&&restoring.end<=v.duration&&restoring.end>Number(start.value))end.value=String(restoring.end);restoring=null;}status.textContent='Video ready · '+Math.round(v.duration)+' seconds';});
  v.addEventListener('timeupdate',()=>{if(previewEnd!==null&&v.currentTime>=previewEnd){v.pause();v.currentTime=previewStart;previewEnd=null;}});
  v.addEventListener('error',()=>{status.textContent='This video could not be played here. Try MP4 or WebM, or confirm the link is accessible.';});
 }
 function setBusy(value){busy=value;for(const el of view.querySelectorAll('input,textarea,select,button')){if(el===start||el===end||el===trim){el.disabled=value||!Number.isFinite(player?.video.duration);continue;}el.disabled=value;} }
 function clearExport(){exported=null;$('videoDownload').hidden=$('videoApply').hidden=true;$('videoExportStatus').textContent='';}
 async function loadSavedMedia(id,signal){
  const r=await fetch(resolveAsset(id),{signal,credentials:'same-origin'});if(!r.ok)throw Error('Private video could not be loaded.');
  const blob=await r.blob(),type=id.toLowerCase().endsWith('.mp4')?'video/mp4':'video/webm';
  if(blob.type!==type||blob.size<1||blob.size>MAX_VIDEO_BYTES)throw Error('The stored file is not a supported video up to 20 MB.');
  return new File([blob],'rooted-video.'+id.split('.').at(-1),{type});
 }
 async function coverFromFrame(v){
  const at=v.currentTime;let source=v,url=null;
  try{
   if(asset&&!v.currentSrc.startsWith('blob:')){
    const f=await loadSavedMedia(asset),temp=document.createElement('video');url=URL.createObjectURL(f);source=temp;temp.preload='auto';temp.muted=true;temp.playsInline=true;
    const wait=(name)=>new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Cover preparation timed out.')),8000);temp.addEventListener(name,()=>{clearTimeout(timeout);resolve();},{once:true});temp.addEventListener('error',()=>{clearTimeout(timeout);reject(Error('Cover video not decodable.'));},{once:true});});
    const ready=wait('loadeddata');temp.src=url;await ready;
    if(at>.05&&at<temp.duration){const seek=wait('seeked');temp.currentTime=at;await seek;}
   }
   const c=document.createElement('canvas'),factor=Math.min(1,1280/source.videoWidth,1280/source.videoHeight);c.width=Math.max(1,Math.round(source.videoWidth*factor));c.height=Math.max(1,Math.round(source.videoHeight*factor));c.getContext('2d').drawImage(source,0,0,c.width,c.height);
   return await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.85));
  }finally{if(url){source.removeAttribute('src');source.load();URL.revokeObjectURL(url);}}
 }
 function paintCaption(){const node=player?.frame.querySelector('.studio-video-caption');if(node){node.textContent=$('videoCaption').value.trim();node.hidden=!node.textContent;}}
 function paintCover(){if(posterUrl)URL.revokeObjectURL(posterUrl);posterUrl=posterFile?URL.createObjectURL(posterFile):null;const src=posterUrl||(posterAsset?resolveAsset(posterAsset):null);$('videoCover').hidden=!src;$('videoClearCover').hidden=!src;if(src){$('videoCover').src=src;if(player)player.video.poster=src;}else{$('videoCover').removeAttribute('src');if(player)player.video.removeAttribute('poster');}}
 function resetCover(){posterFile=null;posterAsset=null;paintCover();$('videoCoverStatus').textContent='';}
 function clearMedia(){clearExport();resetCover();restoring=null;file=null;asset=null;field.value='';link.value='';clearPlayer();status.textContent='Video selection cleared.';}
 field.onchange=()=>{const f=field.files?.[0];if(!f)return;if(!['video/mp4','video/webm'].includes(f.type)||f.size<1||f.size>20971520){field.value='';status.textContent='Choose MP4 or WebM up to 20 MB.';return;}clearExport();resetCover();file=f;asset=null;link.value='';display(null,f);status.textContent='Local preview. The file is uploaded only when you save.';};
 function loadLink(){clearExport();const v=playableVideoUrl(link.value.trim());if(!v){status.textContent='Use a direct HTTPS MP4 or WebM link for in-page playback. Other valid HTTPS links can be saved for external viewing.';return;}file=null;asset=null;field.value='';display(v);}
 $('videoLoadLink').onclick=loadLink;link.oninput=()=>{clearExport();resetCover();file=null;asset=null;field.value='';clearPlayer();status.textContent='Select Preview link to load it.';};
 $('videoCaption').oninput=()=>{paintCaption();clearExport();};
 $('videoClearCover').onclick=resetCover;
 $('videoCapture').onclick=async()=>{
  const v=player?.video;if(busy||!v||v.readyState<2||!v.videoWidth){$('videoCoverStatus').textContent='Load a playable video first.';return;}
  const generation=v;setBusy(true);
  try{const blob=await coverFromFrame(v);if(!blob||!present()||player?.video!==generation)throw Error('Cover could not be captured.');
   posterFile=new File([blob],'rooted-cover.jpg',{type:'image/jpeg'});posterAsset=null;paintCover();$('videoCoverStatus').textContent='Cover captured. It remains private when saved.';
  }catch{$('videoCoverStatus').textContent='Cover capture requires a local or compatible private video. Download and select your own file first.';}finally{if(present())setBusy(false);}
 };
 $('videoRemoveMedia').onclick=clearMedia;$('videoRatio').onchange=()=>{ratio=$('videoRatio').value;preset=null;clearExport();paintPreset();applyRatio();};
 volume.oninput=()=>{clearExport();$('videoVolumeValue').textContent=volume.value+'%';if(player){player.video.volume=Number(volume.value)/100;player.video.muted=Number(volume.value)===0;}};
 start.oninput=end.oninput=clearExport;
 trim.onclick=()=>{const v=player?.video,s=Number(start.value),e=Number(end.value);if(!v||!Number.isFinite(v.duration)||!Number.isFinite(s)||!Number.isFinite(e)||s<0||e<=s||e>v.duration){status.textContent='Choose a start and end within the video.';return;}previewStart=s;previewEnd=e;v.currentTime=s;v.play().catch(()=>{status.textContent='Playback could not start. Tap the video.';});};
 $('videoExport').onclick=async()=>{
  const v=player?.video;if(busy||!v||!Number.isFinite(v.duration)||!end.value){$('videoExportStatus').textContent='Load a video before exporting.';return;}
  if(!file&&!asset&&!demoExportSource){$('videoExportStatus').textContent='For external links, download your own video and select the file before exporting.';return;}
  clearExport();const job=new AbortController();exportJob=job;setBusy(true);$('videoCancelExport').hidden=false;$('videoCancelExport').disabled=false;v.pause();
  const options={ratio,preset,volume:Number(volume.value),start:Number(start.value),end:Number(end.value),caption:$('videoCaption').value.trim()};
  try{
   let source=file;
   if(!source&&asset)source=await loadSavedMedia(asset,job.signal);
   if(!source&&demoExportSource)source=await demoExportSource(link.value,job.signal);
   if(!source)throw Error('Select a local video file.');
   exported=await renderEditedVideo(source,options,{signal:job.signal,onProgress:n=>{if(present())$('videoExportStatus').textContent='Rendering '+Math.round(n*100)+'% — keep this tab open.';}});
   if(!present())return;$('videoExportStatus').textContent='Edited '+(exported.type==='video/mp4'?'MP4':'WebM')+' ready. Download or use it in your draft.';$('videoDownload').hidden=$('videoApply').hidden=false;
  }catch(err){if(present())$('videoExportStatus').textContent=job.signal.aborted?'Export canceled.':err.message;}
  finally{if(exportJob===job)exportJob=null;if(present()){$('videoCancelExport').hidden=true;setBusy(false);}}
 };
 $('videoCancelExport').onclick=()=>exportJob?.abort();
 $('videoDownload').onclick=()=>{if(!exported)return;const u=URL.createObjectURL(exported),a=document.createElement('a');a.href=u;a.download=exported.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);};
 $('videoApply').onclick=()=>{if(!exported||busy)return;const copy=exported;clearExport();editing=null;createId=null;resetCover();$('videoCaption').value='';$('videoHeading').textContent='Create edited video draft';$('saveVideo').textContent='Save private draft';file=copy;asset=null;link.value='';field.value='';volume.value=100;$('videoRatio').value=ratio;$('videoVolumeValue').textContent='100%';display(null,copy);$('videoExportStatus').textContent='Edited copy selected. Save as a new draft to keep the original draft and file unchanged.';};
 function reset(){editing=null;createId=null;form.reset();$('videoCaption').value='';clearMedia();$('videoHeading').textContent='Create private video draft';$('saveVideo').textContent='Save private draft';volume.value=100;$('videoVolumeValue').textContent='100%';ratio='16:9';preset=null;$('videoRatio').value=ratio;paintPreset();saveStatus.textContent='';}
 function renderRows(){saved.innerHTML=rows.length?rows.map(d=>'<article class="studio-draft"><strong>'+esc(d.title)+'</strong><p>'+esc(d.body.slice(0,160))+'</p><small>Private draft</small><div class="studio-actions"><button type="button" class="secondary" data-video-edit="'+esc(d.id)+'">Open draft</button>'+(canArchive?'<button type="button" class="secondary" data-video-archive="'+esc(d.id)+'">Archive</button>':'')+'</div></article>').join(''):'<p class="muted">No saved video drafts yet.</p>';}
 async function refresh(){const result=await api({tab:'drafts',kind:'video'});if(!present())return;rows=result.rows||[];renderRows();}
 saved.onclick=async e=>{const archiveButton=e.target.closest('[data-video-archive]'),button=e.target.closest('[data-video-edit]');if(busy||(!button&&!archiveButton))return;const d=rows.find(x=>String(x.id)===(button?.dataset.videoEdit||archiveButton?.dataset.videoArchive));if(!d)return;
  if(archiveButton){if(!canArchive||!window.confirm('Archive this private video draft? Its original media is retained.'))return;setBusy(true);try{await api(null,{action:'archive_video',id:d.id,revision:d.revision});if(!present())return;if(editing?.id===d.id)reset();await refresh();saveStatus.textContent='Draft archived; original media retained.';}catch(err){if(present())saveStatus.textContent=err.message;}finally{if(present())setBusy(false);}return;}
  reset();editing=d;$('videoTitle').value=d.title;$('videoBody').value=d.body;link.value=d.media_url||'';asset=d.blog_layout?.blocks?.find(b=>b.type==='video'&&validAsset(b.asset))?.asset||null;
  const settings=normalizeVideoSettings(d.blog_layout?.videoSettings)||defaultVideoSettings();restoring=settings;ratio=settings.ratio;preset=settings.preset||null;$('videoRatio').value=ratio;paintPreset();volume.value=settings.volume;$('videoVolumeValue').textContent=settings.volume+'%';$('videoCaption').value=settings.caption;posterAsset=settings.posterAsset;paintCover();
  if(asset)display(resolveAsset(asset));else if(playableVideoUrl(link.value))display(playableVideoUrl(link.value));$('videoHeading').textContent='Edit private video draft';$('saveVideo').textContent=canEdit&&Number.isSafeInteger(d.revision)?'Save changes':'Save as new draft';saveStatus.textContent=canEdit?'Draft opened.':'Draft opened. In-place editing is awaiting database verification; saving creates a new draft.';};
 $('newVideo').onclick=()=>{if(!busy)reset();};
 $('videoBack').onclick=()=>{if(!busy)open('Creator Studio');};
 $('videoStory').onclick=()=>{if(!busy)open('Video story');};
 if($('videoSocial'))$('videoSocial').onclick=async()=>{if(busy)return;setBusy(true);try{const attachment=exported||file||(asset?await loadSavedMedia(asset):null);if(!present())return;seedSocialStudio({title:$('videoTitle').value,body:$('videoBody').value,file:attachment,preset});open('Social Studio');}catch(err){if(present())saveStatus.textContent=err.message;}finally{if(present())setBusy(false);}};
 form.onsubmit=async e=>{e.preventDefault();if(busy||!present())return;const title=$('videoTitle').value.trim(),body=$('videoBody').value.trim(),media_url=link.value.trim();if(!title||!body){saveStatus.textContent='Add a title and description.';return;}if(media_url){try{const u=new URL(media_url);if(u.protocol!=='https:'||u.username||u.password)throw Error();}catch{saveStatus.textContent='Use a valid HTTPS media link.';return;}}
  setBusy(true);saveStatus.textContent='Saving private draft…';
  try{if(file&&!asset){asset=await (uploadAsset?uploadAsset(file,false):uploadPrivateVideo(file,scope,api));if(!present())return;}if(posterFile&&!posterAsset){posterAsset=await (uploadAsset?uploadAsset(posterFile,true):uploadPrivateCover(posterFile,scope,api));if(!present())return;}
   const settings=normalizeVideoSettings({ratio,preset,volume:Number(volume.value),start:Number(start.value||0),end:end.value?Number(end.value):null,caption:$('videoCaption').value.trim(),posterAsset});
   if(!settings)throw Error('Check the video preview range, volume and caption.');
   const data={kind:'video',title,body,media_url,blog_layout:videoDraftLayout(asset,settings)};
   const updating=canEdit&&editing&&Number.isSafeInteger(editing.revision)&&(editing.media_url||'')===media_url;
   if(!updating&&canArchive&&!createId)createId=crypto.randomUUID();
   const result=await api(null,updating?{action:'update_video',id:editing.id,revision:editing.revision,...data}:{action:'save_draft',...(canArchive?{id:createId}:{}),...data});if(!present())return;
   if(result.draft)editing=result.draft;else if(result.id)editing={id:result.id,revision:result.revision,media_url:data.media_url||null};else throw Error('Save receipt unavailable. Refresh before trying again.');
   file=null;posterFile=null;createId=null;field.value='';$('videoHeading').textContent='Edit private video draft';$('saveVideo').textContent=canEdit?'Save changes':'Save as new draft';saveStatus.textContent='Private video draft saved.';try{await refresh();}catch{if(present())saveStatus.textContent='Saved. Reopen this section to refresh the draft list.';}
  }catch(err){if(present())saveStatus.textContent=err.message;}finally{if(present())setBusy(false);}
 };
 refresh().catch(err=>{if(present())saved.textContent=err.message;});
 return ()=>{stopped=true;exportJob?.abort();clearPlayer();if(posterUrl)URL.revokeObjectURL(posterUrl);};
}
