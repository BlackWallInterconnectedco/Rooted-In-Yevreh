import {attachSoundVideo} from './studio-video-player.mjs';
const $=id=>document.getElementById(id),uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const params=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
let post=params.get('post')||hash.get('post'),setup=hash.get('setup'),filter=params.get('kind')||'all',rows=[],member=false;
if(!uuid.test(post||''))post=null;
if(!['all','blog','video','podcast'].includes(filter))filter='all';
if(location.hash){history.replaceState(null,'','/members/'+(post?'?post='+post:''));}
let authView=setup&&/^[A-Za-z0-9_-]{43}$/.test(setup)?'exchange':'signin';
function showAuth(view){authView=view;for(const id of ['signin','request-setup','exchange'])$(id).hidden=id!==view;}
showAuth(authView);
const api=async(query='',body)=>{const r=await fetch('/api/rooted-members'+query,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const j=await r.json();if(!r.ok||!j.ok)throw Error(j.error||'Please try again.');return j;};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const kinds={blog:['Rooted Blog','Read More','/rooted_in_purpose_blog_card.webp'],podcast:['Podcast','Listen Now','/behind_the_mic_podcast_reflections.webp'],video:['Videos & Vlogs','Watch Now','/Rooted-in-Yevreh-Inspiration-Assets-WEBP/members-only/royal_blue_luxe_podcast_still_life.webp']};
function cards(){const root=$('cards');root.replaceChildren();for(const p of rows.filter(p=>filter==='all'||p.kind===filter)){if(!uuid.test(p.id)||!kinds[p.kind])continue;const [label,action,art]=kinds[p.kind],c=node('article',null,'card'),img=node('img');img.src=art;img.alt='';img.loading='lazy';const d=node('div',null,'card-content'),a=node('a',action,'action');a.href='/members/?post='+p.id;d.append(node('p',label,'eyebrow'),node('h3',p.title),node('p',p.excerpt),a);c.append(img,d);root.append(c);}if(!root.childElementCount)root.append(node('p','New content will appear here when published.'));}
let memberVideo=null;
function media(p){memberVideo?.dispose();memberVideo=null;const root=$('reader-media');root.replaceChildren();if(!p.media_url)return;let u;try{u=new URL(p.media_url);if(u.protocol!=='https:'||u.username||u.password)return;}catch{return;}const ext=u.pathname.toLowerCase();if(p.kind==='video'&&/\.(mp4|webm)$/.test(ext)||p.kind==='podcast'&&/\.(mp3|ogg|wav|m4a)$/.test(ext)){if(p.kind==='video')memberVideo=attachSoundVideo(root,{src:u.href,autoplay:true});else{const el=node('audio');el.controls=true;el.preload='none';el.src=u.href;root.append(el);}}else{const a=node('a',p.kind==='podcast'?'Listen to the episode':'Watch the video');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';root.append(a);}}
async function comments(){const root=$('comment-list');root.replaceChildren();try{const j=await api('?tab=comments&post='+post);for(const c of j.rows){const el=node('article',null,'comment');el.append(node('strong',c.name),node('p',c.body));root.append(el);}if(!root.childElementCount)root.append(node('p','Be the first to share a reflection.'));}catch{root.append(node('p','Comments are temporarily unavailable.'));}}
async function load(){memberVideo?.dispose();memberVideo=null;try{const j=await api(post?'?post='+post:'');member=j.member;rows=j.rows;if(member){for(const id of ['signin','request-setup','exchange'])$(id).hidden=true;}else showAuth(authView);$('logout').hidden=!member;$('member-status').textContent=member?'You are signed in.':'Explore previews or sign in to enjoy full content.';$('reader').hidden=true;$('comments').hidden=true;$('library').hidden=false;cards();if(post){const p=rows.find(x=>x.id===post);if(!p){$('member-status').textContent='This post is not available.';return;}$('library').hidden=true;$('reader').hidden=false;$('reader-kind').textContent=kinds[p.kind]?.[0]||'Rooted in Yevreh';$('reader-title').textContent=p.title;$('reader-body').replaceChildren(node('p',member?p.body:p.excerpt,'story'));$('reader-media').replaceChildren();if(member){media(p);$('comments').hidden=false;await comments();}else $('reader-body').append(node('p','Sign in above to access the complete post.'));}}catch(e){$('member-status').textContent=e.message;}}
function busy(form,fn){return async e=>{e?.preventDefault();const b=form.querySelector('button');b.disabled=true;try{await fn();}finally{b.disabled=false;}};}
$('login').addEventListener('submit',busy($('login'),async()=>{
 const status=$('login-status');
 try{
  await api('',{action:'password_login',email:$('email').value,password:$('password').value});
  status.textContent='';
  $('password').value='';
  await load();
 }catch(e){status.textContent=e.message;}
 finally{$('password').value='';}
}));
$('show-setup').addEventListener('click',()=>{
 $('setup-email').value=$('email').value;
 $('setup-status').textContent='';
 showAuth('request-setup');
 $('setup-email').focus();
});
$('back-login').addEventListener('click',()=>showAuth('signin'));
$('cancel-setup').addEventListener('click',()=>{
 setup=null;
 $('password-setup').reset();
 showAuth('signin');
});
$('setup-request').addEventListener('submit',busy($('setup-request'),async()=>{
 try{
  const j=await api('',{action:'begin',email:$('setup-email').value,post});
  $('setup-status').textContent=j.message;
 }catch(e){$('setup-status').textContent=e.message;}
}));
$('password-setup').addEventListener('submit',busy($('password-setup'),async()=>{
 const status=$('exchange-status'),password=$('new-password').value;
 if(password!==$('confirm-password').value){status.textContent='Passwords must match.';return;}
 try{
  const j=await api('',{action:'password_set',token:setup,password});
  setup=null;
  $('password-setup').reset();
  showAuth('signin');
  $('login-status').textContent=j.message;
  await load();
 }catch(e){status.textContent=e.message;}
}));
$('logout').addEventListener('click',async()=>{try{await api('',{action:'logout'});location.replace('/members/');}catch(e){$('member-status').textContent=e.message;}});
let requestId=null;
$('comment-form').addEventListener('submit',busy($('comment-form'),async()=>{try{requestId??=crypto.randomUUID();const j=await api('',{action:'comment',post,name:$('display-name').value,body:$('comment-body').value,rules:$('rules').checked,request_id:requestId});$('comment-status').textContent=j.message;$('comment-form').reset();requestId=null;await comments();}catch(e){$('comment-status').textContent=e.message;}}));
for(const b of document.querySelectorAll('[data-filter]')){b.setAttribute('aria-pressed',String(b.dataset.filter===filter));b.addEventListener('click',()=>{filter=b.dataset.filter;for(const x of document.querySelectorAll('[data-filter]'))x.setAttribute('aria-pressed',String(x===b));cards();});}
load();
