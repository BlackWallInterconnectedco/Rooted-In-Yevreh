// One visible playback control. Keyboard/tap playback remains accessible.
export function attachSoundVideo(root, {src, poster, autoplay=true, ratio='16 / 9'}={}) {
 const video=document.createElement('video'), sound=document.createElement('button');
 const frame=document.createElement('div');frame.className='rooted-video-frame';frame.style.cssText='position:relative;isolation:isolate;background:#050b17;border-radius:12px;overflow:hidden;width:100%;max-width:720px;aspect-ratio:'+ratio;
 video.src=src;video.playsInline=true;video.defaultMuted=true;video.muted=true;video.controls=false;
 video.disablePictureInPicture=true;video.disableRemotePlayback=true;video.setAttribute('controlslist','nodownload nofullscreen noremoteplayback noplaybackrate');
 video.preload='metadata';video.tabIndex=0;video.setAttribute('aria-label','Video. Press Space or Enter to pause or play.');video.style.cssText='display:block;width:100%;height:100%;object-fit:contain;cursor:pointer;';if(poster)video.poster=poster;
 sound.type='button';sound.className='rooted-video-sound';sound.style.cssText='position:absolute;right:12px;bottom:12px;z-index:2;display:grid;place-items:center;width:44px;height:44px;border:1px solid #d6b778;border-radius:50%;background:#08152ee8;color:#f5d89b;font:20px system-ui;cursor:pointer';
 const audioIcon=muted=>muted?'<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m16 9 6 6m0-6-6 6"/></svg>':'<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></svg>';
 const sync=()=>{const muted=video.muted||video.volume===0;sound.innerHTML=audioIcon(muted);sound.setAttribute('aria-label',muted?'Turn sound on':'Mute sound');sound.setAttribute('aria-pressed',String(!muted));sound.title=muted?'Turn sound on':'Mute sound';};
 const visible=()=>!document.hidden&&frame.isConnected;
 let userPaused=false, inView=false, destroyed=false;
 const tryPlay=()=>{if(!destroyed&&visible())video.play().catch(()=>{});};
 const toggle=()=>{if(video.paused){userPaused=false;tryPlay();}else{userPaused=true;video.pause();}};
 video.addEventListener('click',toggle);video.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();toggle();}});
 sound.addEventListener('click',()=>{const enable=video.muted||video.volume===0;if(enable&&video.volume===0)video.volume=1;video.muted=!enable;sync();if(enable&&video.paused){userPaused=false;tryPlay();}});
 video.addEventListener('volumechange',sync);video.addEventListener('contextmenu',e=>e.preventDefault());
 frame.append(video,sound);root.replaceChildren(frame);sync();
 const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const watch=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const entry of entries){inView=entry.isIntersecting&&entry.intersectionRatio>=.5;if(!inView)video.pause();else if(autoplay&&!reduced&&!userPaused&&video.paused){video.muted=true;tryPlay();}}},{threshold:[0,.5]}):null;
 watch?.observe(frame);
 function visibility(){if(document.hidden)video.pause();else if(inView&&autoplay&&!reduced&&!userPaused){video.muted=true;tryPlay();}}
 document.addEventListener('visibilitychange',visibility);
 if(!watch&&autoplay&&!reduced)tryPlay();
 return {video,frame,sound,dispose(){if(destroyed)return;destroyed=true;watch?.disconnect();document.removeEventListener('visibilitychange',visibility);video.pause();video.removeAttribute('src');video.load();frame.remove();}};
}
export const videoRatios=Object.freeze({'16:9':'16 / 9','9:16':'9 / 16','1:1':'1 / 1','4:5':'4 / 5'});
export function playableVideoUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&/\.(mp4|webm)$/i.test(u.pathname)?u.href:null;}catch{return null;}}
