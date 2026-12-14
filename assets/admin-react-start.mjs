const tabs=['Overview','Meetings','Messages','Subscribers','Creator Studio','Communications','Settings'];
const creatorTabs=new Set(['Creator Studio','Videos','Podcast','Website profile']);
const visitorTabs=new Set(['Meetings','Messages','Subscribers']);
const ownerTabs=new Set([...visitorTabs,'Communications']);
const draftTabs=creatorTabs;
let active='Overview',live=false,role=null,studioScope='test',teamAvailable=false,generation=0,sessionEpoch=0,logoutUnconfirmed=false;const nav=document.querySelector('#nav'),view=document.querySelector('#view'),notice=document.querySelector('#notice');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(label,tab)=>'<button class="secondary" data-go="'+esc(tab)+'">'+esc(label)+'</button>';
function open(tab){
 if(tab==='Blog')tab='Creator Studio';
 if(!live||(!tabs.includes(tab)&&!creatorTabs.has(tab))||(role!=='owner'&&ownerTabs.has(tab)))return;
 cleanupView();generation++;active=tab;notice.textContent='';nav.hidden=false;
 nav.innerHTML=tabs.filter(t=>role==='owner'||!ownerTabs.has(t)).map(t=>'<button data-go="'+t+'" '+(t===tab||t==='Creator Studio'&&creatorTabs.has(tab)?'aria-current="page"':'')+'>'+t+'</button>').join('');render();
}
async function settings(){
 const run=generation;
 view.innerHTML='<h1>Settings &amp; access</h1><section class="panel"><h2>Your access</h2><p>'+ (role==='owner'?'Owner: manage the team, read protected visitor records, and approve test publication.':'Editor: create and edit your own drafts. Visitor records, team settings, and publishing are restricted.')+'</p><p class="note">Titles and departments do not grant permissions.</p></section><section class="panel"><h2>Publishing &amp; communications</h2><p>Posts and scheduled releases go to the protected test blog only. Email previews and manual social sharing are available. Subscriber delivery is off.</p></section>'+(role==='owner'&&teamAvailable?'<section class="panel"><h2>Team management</h2><p class="note">Only verified Studio editors can be added. Revoking access preserves drafts. This does not send an invitation.</p><form id="teamForm"><label>Editor email<input name="email" type="email" maxlength="254" required></label><label>Title<input name="title" maxlength="80"></label><label>Department<input name="department" maxlength="80"></label><div class="stack"><button class="action" name="change" value="grant">Grant editor access</button><button class="secondary" name="change" value="update">Save title and department</button><button class="secondary" name="change" value="revoke">Revoke access</button></div></form><p id="teamStatus" role="status"></p><div id="teamRoster" aria-live="polite">Loading team…</div></section>':'');
 const form=view.querySelector('#teamForm');if(!form)return;
 const status=view.querySelector('#teamStatus'),roster=view.querySelector('#teamRoster');
 const load=async()=>{
  try{
   const result=await api({tab:'team'});if(run!==generation)return;
   roster.innerHTML=result.rows.length?result.rows.map(r=>'<article class="item"><div><strong>'+esc(r.email)+'</strong><p>'+esc([r.title,r.department].filter(Boolean).join(' · ')||'No title or department')+'</p></div><span class="tag">'+(r.active?'Editor':'Revoked')+'</span><button type="button" class="secondary" data-team-email="'+esc(r.email)+'" data-team-title="'+esc(r.title)+'" data-team-department="'+esc(r.department)+'">Select</button></article>').join(''):'<p class="muted">No managed editors yet.</p>';
  }catch(err){if(run===generation)roster.textContent=err.message;}
 };
 roster.addEventListener('click',e=>{const selected=e.target.closest('[data-team-email]');if(!selected)return;for(const field of ['email','title','department'])form.elements.namedItem(field).value=selected.dataset['team'+field[0].toUpperCase()+field.slice(1)]||'';});
 form.addEventListener('submit',async e=>{
  e.preventDefault();const change=e.submitter?.value;if(!['grant','update','revoke'].includes(change))return;
  const input=Object.fromEntries(new FormData(form)),buttons=[...form.querySelectorAll('button')];
  if(change!=='update'&&!window.confirm((change==='grant'?'Grant editor access to ':'Revoke editor access for ')+input.email+'?'))return;
  for(const b of buttons)b.disabled=true;
  try{await api(null,{...input,change,action:'manage_team'});if(run!==generation)return;status.textContent=change==='grant'?'Verified editor added.':change==='revoke'?'Editor access revoked. Drafts were retained.':'Title and department saved.';await load();}
  catch(err){if(run===generation)status.textContent=err.message;}
  finally{for(const b of buttons)b.disabled=false;}
 });
 await load();
}
async function communications(){
 const run=generation;
 view.innerHTML='<h1>Communications</h1><section class="panel"><h2>Newsletter review</h2><p>Preview an email from an article without sending it. Subscriber delivery is off until opt-in, unsubscribe, and sender checks pass.</p><label>Test post<select id="newsletterPost"></select></label><p id="newsletterSubject" class="note"></p><div id="newsletterPreview" aria-live="polite"></div></section><section class="panel"><h2>Social sharing</h2><p>Prepare a caption and download a cover from a test post. Links to the protected test blog are not shared.</p>'+button('Open Creator Studio','Creator Studio')+'</section>';
 const field=view.querySelector('#newsletterPost'),subject=view.querySelector('#newsletterSubject'),preview=view.querySelector('#newsletterPreview');
 field.disabled=true;
 try{
  const [{rows},{renderBlogPost}]=await Promise.all([api({tab:'preview_blog'}),import('/assets/blog-layout.mjs')]);if(run!==generation)return;
  const posts=rows.filter(row=>Date.parse(row.published_at)<=Date.now());
  if(!posts.length){subject.textContent='Publish a test article first to preview its newsletter.';return;}
  field.innerHTML=posts.map((p,i)=>'<option value="'+i+'">'+esc(p.title)+'</option>').join('');
  field.onchange=()=>{const post=posts[Number(field.value)];if(!post)return;subject.textContent='Subject: '+post.title;preview.innerHTML=renderBlogPost(post,{email:true,href:location.origin+'/blog/#'+encodeURIComponent(post.id)});};
  field.disabled=false;field.value='0';field.onchange();
 }catch(err){if(run===generation)subject.textContent=err.message;}
}
let dispose=null,editorStyle;
function cleanupView(){if(dispose){const cleanup=dispose;dispose=null;cleanup();}}
function editorStyles(){
 if(!editorStyle)editorStyle=new Promise((resolve,reject)=>{
  const link=document.createElement('link');link.rel='stylesheet';link.href='/assets/admin-react-editor.css';
  link.onload=resolve;link.onerror=()=>{link.remove();editorStyle=null;reject(Error('Studio styling did not load. Open the tab again.'));};
  document.head.append(link);
 });
 return editorStyle;
}
async function render(){
 if(!live)return;
 const tab=active,run=generation;
 try{
  if(draftTabs.has(tab)){
   view.innerHTML='<p role="status">Loading Creator Studio…</p>';
   const [{openEditor}]=await Promise.all([import('/assets/admin-react-editor.mjs'),editorStyles()]);
   if(run!==generation)return;
   await openEditor({view,tab,run,currentGeneration:()=>generation,role,api,esc,button,open,onCleanup:fn=>{dispose=fn;}});
  }else if(tab==='Overview'||visitorTabs.has(tab)){
   const owner=role==='owner',test=studioScope==='test';
   // Render useful, clickable chrome at once while React is fetched.
   if(tab==='Overview'){
    view.innerHTML=overviewHero()+(owner?'<p class="muted">'+(test?'Test website activity · read only':'Website activity · read only')+'</p><div class="stats">'+[...visitorTabs].map(t=>'<article class="tile">'+esc(t)+'<strong data-count="'+esc(t)+'">…</strong>'+button('View '+t.toLowerCase(),t)+'</article>').join('')+'</div><section class="panel"><h2>Creative tools</h2>'+button('Open Creator Studio','Creator Studio')+'</section>':'<section class="panel"><h2>Private content workspace</h2><p>Visitor records are restricted to the owner.</p>'+button('Open Creator Studio','Creator Studio')+'</section>');
   }else view.innerHTML='<h1>'+esc(tab)+'</h1><p role="status">Loading records…</p>';
   const totals=owner&&tab==='Overview'?Object.fromEntries([...visitorTabs].map(t=>[t,api({tab:t,count:'1'}).then(x=>x.total??'—',()=> '—')])):{};
   for(const [label,pending] of Object.entries(totals))pending.then(total=>{
    if(run===generation){const count=view.querySelector('[data-count="'+label+'"]');if(count)count.textContent=String(total);}
   });
   const {mountDashboard}=await import('/assets/admin-react-dashboard.mjs');
   if(run!==generation)return;
   dispose=mountDashboard(view,{tab,owner,test,totals,api});
  }else if(tab==='Communications')await communications();
  else await settings();
 }catch(err){
  if(run!==generation)return;
  cleanupView();view.textContent='This view could not load. Try opening it again.';
 }
}

const mode=document.querySelector('#mode'),access=document.querySelector('#access');
async function api(params,body){
 const epoch=sessionEpoch;
 const r=await fetch('/api/admin-records'+(params?'?'+new URLSearchParams(params):''),{method:body?'POST':'GET',credentials:'same-origin',redirect:'error',cache:'no-store',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 let data;
 try{
  if(!/^application\/json(?:;|$)/i.test(r.headers.get('content-type')||''))throw Error();
  data=await r.json();
 }catch{throw Object.assign(new Error('The preview returned a page instead of a response.'),{status:r.status,unexpectedResponse:true});}
 if(r.status===401&&live&&epoch===sessionEpoch){setLive(false);notice.textContent='Your session has expired. Please sign in again.';}
 if(!r.ok||!data?.ok)throw Object.assign(new Error(data?.error||'Request unsuccessful'),{status:r.status});
 return data;
}
function setLive(value,userRole=null,features={}){
 cleanupView();sessionEpoch++;generation++;live=value&&['owner','support'].includes(userRole);role=live?userRole:null;studioScope=features.scope||'test';teamAvailable=features.team===true;active='Overview';
 mode.textContent=live?'Authenticated · private drafts':'Signed out · secure sign-in required';
 access.textContent=live?'Sign out':'Secure sign in';
 if(live){open(new URLSearchParams(location.search).get('view')==='studio'?'Creator Studio':'Overview');return;} nav.hidden=true;nav.replaceChildren();loginView();
}
function loginView(){
 const current=++generation;notice.textContent='';
 view.innerHTML='<div class="panel editor"><h1>Secure Creator Studio</h1><p class="muted">Authorized owner and support accounts only.</p><form id="login" method="post"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" aria-describedby="loginFeedback" required></label><p id="loginFeedback" class="login-feedback" role="alert" tabindex="-1"></p><button class="action">Sign in</button></form><p><button class="secondary" type="button" id="forgot">Forgot password?</button></p><p class="note">New owners set up their accounts from a private email invitation.</p><p><a href="/admin/">Use the original admin</a></p></div>';
 document.querySelector('#forgot').onclick=recoveryView;
 const form=document.querySelector('#login'),feedback=form.querySelector('#loginFeedback'),pass=form.querySelector('[name=password]'),btn=form.querySelector('button');
 const clearFeedback=()=>{feedback.textContent='';pass.removeAttribute('aria-invalid');};
 form.addEventListener('input',clearFeedback);
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(btn.disabled)return;clearFeedback();
  const fields=new FormData(form);btn.disabled=true;let accepted=false;
  try{
   await api(null,{action:'login',email:fields.get('email'),password:fields.get('password')});accepted=true;
   const session=await api({tab:'session'});if(current===generation)setLive(true,session.role,session);
  }catch(err){
   if(current!==generation)return;
   const invalid=!accepted&&!err.unexpectedResponse&&err.status===401;
   feedback.textContent=err.unexpectedResponse?'The preview didn’t return a sign-in response. Open the original admin in this browser, then try this page again.':accepted&&err.status===401?'Your password was accepted, but this browser couldn’t keep the session. Open the original admin in the same browser.':invalid?'Email or password is incorrect. Try again or use Forgot password.':err.status===429?'Too many attempts. Wait a moment and try again.':'Could not sign in. Try again in a moment.';
   if(invalid)pass.setAttribute('aria-invalid','true');
   feedback.focus();
  }finally{pass.value='';btn.disabled=false;}
 });
}

function recoveryView(){
 generation++;notice.textContent='';view.innerHTML='<div class="panel editor"><h1>Reset your password</h1><form id="recover"><label>Owner email<input name="email" type="email" autocomplete="email" maxlength="254" required></label><button class="action">Request a reset link</button></form><p><button type="button" class="secondary" id="backToLogin">Back to sign in</button></p></div>';
 document.querySelector('#backToLogin').onclick=loginView;const form=document.querySelector('#recover');
 form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;try{await api(null,{action:'request_recovery',email:new FormData(form).get('email')});notice.textContent='If this address is eligible, check your inbox for a reset link.';}catch(err){notice.textContent=err.message;}finally{btn.disabled=false;}};
}
function passwordView(flow,code){
 generation++;notice.textContent='';view.innerHTML='<div class="panel editor"><h1>'+ (flow==='invite'?'Set up your owner account':'Choose a new password') +'</h1><form id="newPassword"><label>New password<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></label><label>Confirm password<input name="confirmation" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></label><button class="action">Save password</button></form><p><button type="button" class="secondary" id="backToLogin">Back to sign in</button></p></div>';
 document.querySelector('#backToLogin').onclick=loginView;const form=document.querySelector('#newPassword');
 form.onsubmit=async e=>{e.preventDefault();const fields=new FormData(form),password=fields.get('password'),btn=form.querySelector('button');
  if(password!==fields.get('confirmation')){notice.textContent='Passwords do not match.';return;}
  if(new TextEncoder().encode(password).length>72){notice.textContent='Use a password no longer than 72 bytes.';return;}
  btn.disabled=true;try{await api(null,{action:'set_owner_password',flow,code,password});code='';setLive(false);notice.textContent='Password saved. Sign in with your new password.';}catch(err){notice.textContent=err.message;btn.disabled=false;}finally{form.reset();}
 };
}
access.addEventListener('click',async()=>{
 if(access.disabled)return;
 if(!live&&!logoutUnconfirmed){loginView();return;}
 access.disabled=true;setLive(false);
 try{await api(null,{action:'logout'});logoutUnconfirmed=false;setLive(false);}
 catch{logoutUnconfirmed=true;generation++;view.textContent='Sign-out could not be confirmed. Retry before leaving this shared device.';access.textContent='Retry sign out';}
 finally{access.disabled=false;}
});
const overviewHero=()=>'<section class="hero" aria-labelledby="studioWelcome"><div><div class="eyebrow">Your creative sanctuary</div><h1 id="studioWelcome">Welcome to your studio.</h1><p>Faith. Creativity. Conversation. Community.</p></div></section>';
document.addEventListener('click',e=>{const b=e.target.closest('button[data-go]');if(b)open(b.dataset.go);});
const link=new URLSearchParams(location.hash.slice(1));
if(link.has('token_hash')||link.has('flow')){
 history.replaceState(null,'',location.pathname);
 const flow=link.get('flow'),code=link.get('token_hash');
 if(['invite','recovery'].includes(flow)&&/^[A-Za-z0-9_-]{32,256}$/.test(code||''))passwordView(flow,code);
 else{loginView();notice.textContent='This account link is not valid.';}
}else{
 const boot=generation;view.innerHTML='<p role="status">Checking secure sign-in…</p>';
 api({tab:'session'}).then(session=>{if(boot===generation)setLive(true,session.role,session);}).catch(()=>{if(boot===generation)setLive(false);});
}
window.addEventListener('pageshow',e=>{
 if(!e.persisted)return;
 setLive(false);const check=generation;
 api({tab:'session'}).then(session=>{if(check===generation)setLive(true,session.role,session);}).catch(()=>{});
});

