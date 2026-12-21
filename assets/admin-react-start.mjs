import {mountSocialStudio,resetSocialStudio} from '/assets/social-studio.mjs';
import {mountVideoStudio} from '/assets/video-studio.mjs';
import {editorialTimeZone,reviewSchedule,scheduleLabel} from '/assets/editorial-schedule.mjs';
const tabs=['Overview','Meetings','Messages','Subscribers','Creator Studio','Social Studio','Publishing','Communications','Settings'];
const creatorTabs=new Set(['Creator Studio','Video Post','Video story','Podcast','Website profile']);
const visitorTabs=new Set(['Meetings','Messages','Subscribers']);
const ownerTabs=new Set([...visitorTabs,'Publishing','Communications','Social Studio']);
const draftTabs=creatorTabs;
let active='Overview',live=false,role=null,studioScope='test',socialDraftsAvailable=false,videoEditAvailable=false,videoLifecycleAvailable=false,teamAvailable=false,publicBlogAvailable=false,generation=0,sessionEpoch=0,logoutUnconfirmed=false;const nav=document.querySelector('#nav'),view=document.querySelector('#view'),notice=document.querySelector('#notice');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(label,tab)=>'<button class="secondary" data-go="'+esc(tab)+'">'+esc(label)+'</button>';
function open(tab){
 if(tab==='Blog')tab='Creator Studio';
 if(tab==='Videos')tab='Video Post';
 if(!live||(!tabs.includes(tab)&&!creatorTabs.has(tab))||(role!=='owner'&&ownerTabs.has(tab)))return;
 cleanupView();generation++;active=tab;notice.textContent='';nav.hidden=false;
 nav.innerHTML=tabs.filter(t=>(t!=='Publishing'||publicBlogAvailable)&&(role==='owner'||!ownerTabs.has(t))).map(t=>'<button data-go="'+t+'" '+(t===tab||t==='Creator Studio'&&creatorTabs.has(tab)?'aria-current="page"':'')+'>'+t+'</button>').join('');render();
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
async function publications(){
 const run=generation;
 const {renderBlogPost}=await import('/assets/blog-layout.mjs');
 if(run!==generation)return;
 view.innerHTML='<h1>Website publishing</h1><section class="panel"><p>Review the exact article before it goes to the public blog. This never sends subscriber emails.</p><form id="publicReviewForm"><label>Action<select name="change"><option value="publish">Publish or update a saved article</option><option value="withdraw">Remove a published or scheduled article</option></select></label><label>Article<select name="article" required></select></label><label id="publicDateLabel">Schedule for (optional, device time: <span id="publicationZone"></span>)<input type="datetime-local" name="date"></label><button class="secondary">Review article</button></form><p id="publicStatus" role="status"></p><div id="publicReviewed"></div></section>';
 const form=view.querySelector('#publicReviewForm'),status=view.querySelector('#publicStatus'),panel=view.querySelector('#publicReviewed');
 const mode=form.elements.change,article=form.elements.article,date=form.elements.date,reviewButton=form.querySelector('button');
 view.querySelector('#publicationZone').textContent=editorialTimeZone();
 let choices=[],drafts=[],posted=[];
 const load=()=>{choices=mode.value==='publish'?drafts:posted;
  article.innerHTML=choices.map((p,i)=>'<option value="'+i+'">'+esc(p.title)+'</option>').join('');
  view.querySelector('#publicDateLabel').hidden=mode.value!=='publish';
  reviewButton.disabled=!choices.length;panel.replaceChildren();};
 mode.onchange=load;article.onchange=()=>panel.replaceChildren();date.onchange=article.onchange;
 reviewButton.disabled=true;
 try{
  const [d,p]=await Promise.all([api({tab:'drafts',kind:'blog'}),api({tab:'site_publications'})]);
  if(run!==generation)return;drafts=d.rows;posted=p.rows;load();
 }catch(err){if(run===generation)status.textContent=err.message;return;}
 form.onsubmit=async e=>{
  e.preventDefault();const choice=choices[Number(article.value)],change=mode.value;if(!choice||reviewButton.disabled)return;
  const entered=change==='publish'?date.value:'';
  const when=entered?reviewSchedule(entered):null;
  if(when?.error){status.textContent=when.error;return;}
  const revision=choice.revision;reviewButton.disabled=true;panel.replaceChildren();
  try{
   const {result}=await api(null,{action:'review_site_article',id:choice.id,revision,change,publishAt:when?.iso??null});
   if(run!==generation)return;
   if(choices[Number(article.value)]?.id!==choice.id||mode.value!==change||(change==='publish'&&date.value!==entered))return;
   if(when&&Date.parse(result.requested_at)!==Date.parse(when.iso)){status.textContent='The scheduled time did not match. Review it again.';return;}
   const confirmButton=document.createElement('button');confirmButton.type='button';confirmButton.className='action';confirmButton.textContent=change==='withdraw'?'Confirm removal':when?'Confirm schedule':'Confirm publication';
   panel.append(confirmButton);
   const articlePreview=document.createElement('div');articlePreview.innerHTML=renderBlogPost(result,{immersive:true});
   panel.append(articlePreview);
   status.textContent=when?'Review for '+when.label+'. No email will be sent.':'Review only. Nothing has changed on the public site.';
   confirmButton.onclick=async()=>{
    if(confirmButton.disabled||!window.confirm((when?'Schedule for '+when.label+' on rootedinyevreh.com?':'Confirm this change on rootedinyevreh.com?')+' No subscriber email will be sent.'))return;
    confirmButton.disabled=true;
    try{
     const {result:receipt}=await api(null,{action:'confirm_site_article',review:result.review_id,confirm:true});if(run!==generation)return;
     panel.replaceChildren();status.textContent=receipt.kind==='withdraw'?'Removed from the public blog.':when?'Scheduled for '+when.label+'.':'Published to the public blog.';
     const rows=(await api({tab:'site_publications'})).rows;if(run===generation){posted=rows;load();}
    }catch(err){if(run===generation)status.textContent=err.message;}
   };
  }catch(err){if(run===generation)status.textContent=err.message;}
  finally{reviewButton.disabled=false;}
 };
}
async function communications(){
 const run=generation,isClient=studioScope==='client';
 const {newsletterExample,newsletterPreview}=await import('/assets/newsletter-preview.mjs');
 if(run!==generation)return;
 view.innerHTML='<h1>Communications</h1><section class="panel"><h2>Newsletter preview</h2><p>Preview an email without publishing or sending. Subscriber delivery is off. Only built-in artwork can appear in this preview; there is no article link yet.</p><label>Preview source<select id="newsletterPost"></select></label><p id="newsletterSubject" class="note"></p><div id="newsletterPreview" aria-live="polite"></div><details><summary>Plain-text version</summary><pre id="newsletterText" style="white-space:pre-wrap"></pre></details><p id="newsletterSourceStatus" role="status"></p></section><section class="panel"><h2>Social sharing</h2><p>Prepare a caption and download a cover in Creator Studio. Private article links are not shared.</p>'+button('Open Creator Studio','Creator Studio')+'</section>';
 const field=view.querySelector('#newsletterPost'),subject=view.querySelector('#newsletterSubject'),preview=view.querySelector('#newsletterPreview'),plain=view.querySelector('#newsletterText'),status=view.querySelector('#newsletterSourceStatus');
 const sources=[{label:'Sample article (not published)',post:newsletterExample}];
 field.onchange=()=>{const post=sources[Number(field.value)]?.post;if(!post)return;const output=newsletterPreview(post);subject.textContent='Subject: '+output.subject;preview.innerHTML=output.html;plain.textContent=output.text;};
 const choices=(selected=0)=>{field.innerHTML=sources.map(({label},i)=>'<option value="'+i+'">'+esc(label)+'</option>').join('');field.value=String(selected);field.onchange();};
 choices();
 try{
  const {rows}=await api(isClient?{tab:'drafts',kind:'blog'}:{tab:'preview_blog'});if(run!==generation)return;
  for(const row of rows)if(isClient||Date.parse(row.published_at)<=Date.now())
   sources.push({label:(isClient?'Private draft: ':'Test post: ')+row.title,post:row});
  choices(Number(field.value));
  if(sources.length===1)status.textContent=isClient?'Save an article as a draft to preview your own text here.':'No published test posts. You can still use the sample.';
 }catch{if(run===generation)status.textContent='Saved articles could not be loaded. You can still use the sample.';}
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
  if(tab==='Social Studio')dispose=mountSocialStudio({view,api,esc,durable:socialDraftsAvailable&&role==='owner',isCurrent:()=>generation===run});
  else if(tab==='Video Post')dispose=mountVideoStudio({view,api,esc,role,scope:studioScope,canEdit:videoEditAvailable,canArchive:videoLifecycleAvailable,open,isCurrent:()=>generation===run});
  else if(draftTabs.has(tab)){
   view.innerHTML='<p role="status">Loading Creator Studio…</p>';
   const [{openEditor}]=await Promise.all([import('/assets/admin-react-editor.mjs'),editorStyles()]);
   if(run!==generation)return;
   await openEditor({view,tab:tab==='Video story'?'Creator Studio':tab,initialVideoStory:tab==='Video story',run,currentGeneration:()=>generation,role,api,esc,button,open,studioScope,onCleanup:fn=>{dispose=fn;}});
  }else if(tab==='Overview'||visitorTabs.has(tab)){
   const owner=role==='owner',test=studioScope==='test';
   view.innerHTML=tab==='Overview'?overviewHero()+'<p role="status">Loading dashboard…</p><div class="stack">'+button('Open Creator Studio','Creator Studio')+'</div>':'<h1>'+esc(tab)+'</h1><p role="status">Loading records…</p>';
   const totals=owner&&tab==='Overview'?Object.fromEntries([...visitorTabs].map(t=>[t,api({tab:t,count:'1'}).then(x=>x.total??'—',()=> '—')])):{};
   const {mountDashboard}=await import('/assets/admin-react-dashboard.mjs');
   if(run!==generation)return;
   dispose=mountDashboard(view,{tab,owner,test,totals,api});
  }else if(tab==='Communications')await communications();
  else if(tab==='Publishing'&&publicBlogAvailable)await publications();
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
 }catch{throw Object.assign(new Error('The site returned a page instead of a response.'),{status:r.status,unexpectedResponse:true});}
 if(r.status===401&&live&&epoch===sessionEpoch){setLive(false);notice.textContent='Your session has expired. Please sign in again.';}
 if(!r.ok||!data?.ok)throw Object.assign(new Error(data?.error||'Request unsuccessful'),{status:r.status});
 return data;
}
function setLive(value,userRole=null,features={}){
 cleanupView();resetSocialStudio();sessionEpoch++;generation++;live=value&&['owner','support'].includes(userRole);role=live?userRole:null;studioScope=features.scope||'test';socialDraftsAvailable=features.socialDrafts===true;videoEditAvailable=features.videoEdit===true;videoLifecycleAvailable=features.videoLifecycle===true;teamAvailable=features.team===true;publicBlogAvailable=features.publicBlog===true;active='Overview';
 mode.textContent=live?'Authenticated · private drafts':'Signed out · secure sign-in required';
 access.textContent=live?'Sign out':'Secure sign in';
 if(live){open(({studio:'Creator Studio',social:'Social Studio'})[new URLSearchParams(location.search).get('view')]||'Overview');return;} nav.hidden=true;nav.replaceChildren();loginView();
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
   feedback.textContent=err.unexpectedResponse?'The site didn’t return a sign-in response. Open the original admin in this browser, then try this page again.':accepted&&err.status===401?'Your password was accepted, but this browser couldn’t keep the session. Open the original admin in the same browser.':invalid?'Email or password is incorrect. Try again or use Forgot password.':err.status===429?'Too many attempts. Wait a moment and try again.':'Could not sign in. Try again in a moment.';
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

