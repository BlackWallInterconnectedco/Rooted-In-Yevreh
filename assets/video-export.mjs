import {patchRecordedWebm} from './webm-duration.mjs';
import {getSocialPreset} from './social-presets.mjs';
// Render a new local video rather than changing the source. No server, credentials or remote media are used.
export const exportSizes=Object.freeze({'16:9':[1280,720],'9:16':[720,1280],'1:1':[720,720],'4:5':[720,900]});
export const MAX_VIDEO_BYTES=20*1024*1024;
export function exportSettings({ratio,volume,start,end,duration,preset}){
 if(!Object.hasOwn(exportSizes,ratio)||!Number.isFinite(volume)||volume<0||volume>100||
  !Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(duration)||start<0||end<=start||end>duration+.05||
  end-start<.25||end-start>180)throw Error('Choose a valid range of 0.25–180 seconds and sound level from 0–100%.');
 const profile=preset==null?null:getSocialPreset(preset);
 if(preset!=null&&(!profile||profile.ratio!==ratio))throw Error('Choose a valid platform preset or custom aspect ratio.');
 return {width:profile?.width??exportSizes[ratio][0],height:profile?.height??exportSizes[ratio][1],volume:volume/100,start,end:Math.min(end,duration)};
}
export function fitVideo(width,height,sourceWidth,sourceHeight){
 if(![width,height,sourceWidth,sourceHeight].every(v=>Number.isFinite(v)&&v>0))throw Error('Video dimensions are unavailable.');
 const scale=Math.min(width/sourceWidth,height/sourceHeight),w=sourceWidth*scale,h=sourceHeight*scale;
 return {x:(width-w)/2,y:(height-h)/2,w,h};
}
// Render optional caption as content, not a playback control. Break long words to keep it within frame.
export function captionLines(text,measure,maxWidth,maxLines=4){
 const clean=String(text??'').trim().slice(0,240);if(!clean)return [];
 const lines=[];let line='';
 for(const word of clean.split(/\s+/)){
  const combined=line?line+' '+word:word;
  if(measure(combined)<=maxWidth){line=combined;continue;}
  if(line){lines.push(line);line='';}
  for(const c of Array.from(word)){if(line&&measure(line+c)>maxWidth){lines.push(line);line='';}line+=c;}
 }
 if(line)lines.push(line);
 if(lines.length>maxLines){const truncated=lines.slice(0,maxLines);let last=truncated[maxLines-1];while(last&&measure(last+'…')>maxWidth)last=last.slice(0,-1);truncated[maxLines-1]=last+'…';return truncated;}
 return lines;
}
function drawCaption(ctx,text,width,height){
 if(!text?.trim())return;
 const size=Math.max(18,Math.round(Math.min(width,height)*.043)),lineHeight=size*1.3;
 ctx.font='600 '+size+'px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 const lines=captionLines(text,s=>ctx.measureText(s).width,width*.82),padding=size*.5;
 if(!lines.length)return;const panelHeight=lines.length*lineHeight+padding*2,y=height-Math.max(size*2,height*.1)-panelHeight;
 ctx.fillStyle='rgba(5,11,23,.76)';ctx.fillRect(width*.06,y,width*.88,panelHeight);ctx.fillStyle='#fff';
 lines.forEach((line,i)=>ctx.fillText(line,width/2,y+padding+(i+.5)*lineHeight));
}
export function exportFormat(Recorder=globalThis.MediaRecorder){
 if(!Recorder?.isTypeSupported)return null;
 return ['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t=>Recorder.isTypeSupported(t))||null;
}
function waitFor(element,name,{signal,timeout=12000}={}){
 return new Promise((resolve,reject)=>{
  const done=(error)=>{clearTimeout(timer);element.removeEventListener(name,ok);element.removeEventListener('error',bad);signal?.removeEventListener('abort',abort);error?reject(error):resolve();};
  const ok=()=>done(),bad=()=>done(Error('The selected video could not be decoded.')),abort=()=>done(Error('Export canceled.'));
  const timer=setTimeout(()=>done(Error('Video preparation timed out.')),timeout);
  element.addEventListener(name,ok,{once:true});element.addEventListener('error',bad,{once:true});signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 });
}
export async function renderEditedVideo(file,settings,{signal,onProgress=()=>{}}={}){
 const type=exportFormat(),Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(!type||!Audio||!HTMLCanvasElement.prototype.captureStream)throw Error('This browser cannot export edited video. Try current desktop Chrome or Edge.');
 if(!(file instanceof Blob)||!['video/mp4','video/webm'].includes(file.type)||file.size<1||file.size>MAX_VIDEO_BYTES)throw Error('Choose a local MP4 or WebM up to 20 MB.');
 if(signal?.aborted)throw Error('Export canceled.');
 const src=URL.createObjectURL(file),video=document.createElement('video'),canvas=document.createElement('canvas');
 let audio,stream,recorder,animation,timeout,abort;
 try{
  // Resume audio within the user's export gesture; the destination is never connected to speakers.
  audio=new Audio();let audioTimer;try{await Promise.race([audio.resume(),new Promise((_,reject)=>{audioTimer=setTimeout(()=>reject(Error('Audio rendering could not start. Click Render edited copy again in an active browser tab.')),5000);})]);}finally{clearTimeout(audioTimer);}
  video.preload='auto';video.playsInline=true;video.src=src;
  if(video.readyState<1)await waitFor(video,'loadedmetadata',{signal});
  const {width,height,start,end,volume}=exportSettings({...settings,duration:video.duration});
  canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('Video canvas unavailable.');
  const box=fitVideo(width,height,video.videoWidth,video.videoHeight);
  const draw=()=>{ctx.fillStyle='#050b17';ctx.fillRect(0,0,width,height);ctx.drawImage(video,box.x,box.y,box.w,box.h);drawCaption(ctx,settings.caption,width,height);};
  if(Math.abs(video.currentTime-start)>.005){video.currentTime=start;await waitFor(video,'seeked',{signal});}
  if(video.readyState<2)await waitFor(video,'loadeddata',{signal});
  draw();
  stream=canvas.captureStream(30);
  const source=audio.createMediaElementSource(video),gain=audio.createGain(),dest=audio.createMediaStreamDestination();
  gain.gain.value=volume;source.connect(gain);gain.connect(dest);
  for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
  // Limit bitrate by requested clip length; size is checked again before returning.
  const seconds=end-start,bits=Math.min(2500000,Math.floor((MAX_VIDEO_BYTES-1000000)*8/seconds)-128000);
  recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:Math.max(200000,bits),audioBitsPerSecond:96000});
  const chunks=[];let bytes=0,failed=null,recordStarted=0,recordStopped=0;
  const blob=await new Promise((resolve,reject)=>{
   const fail=error=>{failed=error;video.pause();if(recorder.state!=='inactive')recorder.stop();else reject(error);};
   abort=()=>fail(Error('Export canceled.'));signal?.addEventListener('abort',abort,{once:true});
   recorder.ondataavailable=e=>{if(!e.data.size)return;bytes+=e.data.size;if(bytes>MAX_VIDEO_BYTES){fail(Error('Edited video exceeds 20 MB. Select a shorter range.'));return;}chunks.push(e.data);};
   recorder.onerror=()=>fail(Error('The browser could not encode this video.'));
   recorder.onstop=()=>{if(failed)reject(failed);else if(!bytes)reject(Error('No output was recorded.'));else resolve(new Blob(chunks,{type:type.startsWith('video/mp4')?'video/mp4':'video/webm'}));};
   timeout=setTimeout(()=>fail(Error('Export timed out. Keep this tab open while exporting.')),Math.ceil((seconds+30)*1000));
   const tick=()=>{if(failed||recorder.state==='inactive')return;try{draw();onProgress(Math.min(1,Math.max(0,(video.currentTime-start)/seconds)));if(video.currentTime>=end-.025||video.ended){video.pause();recordStopped=performance.now();recorder.stop();return;}animation=requestAnimationFrame(tick);}catch{fail(Error('Video rendering failed.'));}};
   if(signal?.aborted){reject(Error('Export canceled.'));return;}video.play().then(()=>{if(failed||signal?.aborted){fail(Error('Export canceled.'));return;}try{draw();recordStarted=performance.now();recorder.start(250);animation=requestAnimationFrame(tick);}catch{fail(Error('The browser could not start video encoding.'));}},()=>fail(Error('The browser would not play the selected video.')));
  });
  const ext=blob.type==='video/mp4'?'mp4':'webm';
  const output=ext==='webm'?patchRecordedWebm(new Uint8Array(await blob.arrayBuffer()),Math.max(.25,Math.min(seconds+.25,(recordStopped-recordStarted)/1000||seconds))):blob;
  if((output.size??output.length)>MAX_VIDEO_BYTES)throw Error('Edited video exceeds 20 MB. Select a shorter range.');
  onProgress(1);return new File([output],'rooted-edited-'+Date.now()+'.'+ext,{type:blob.type});
 }finally{clearTimeout(timeout);cancelAnimationFrame(animation);signal?.removeEventListener('abort',abort);video.pause();if(recorder&&recorder.state!=='inactive')recorder.stop();stream?.getTracks().forEach(t=>t.stop());await audio?.close().catch(()=>{});video.removeAttribute('src');video.load();URL.revokeObjectURL(src);}
}
