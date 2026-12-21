import {hasProtectedLink,uploadSocialAsset,socialAssetTypes} from './social-plan.mjs';
export {hasProtectedLink};
import {attachSoundVideo} from './studio-video-player.mjs';
import {socialIcon} from './social-brand-icons.mjs';
import {getSocialPreset,presetsForChannel,resolveSocialPreset,presetDescription,cssRatio} from './social-presets.mjs';
export const channels=Object.freeze([
 {"id":"tiktok","name":"TikTok","account":"Manual sharing","home":"https://www.tiktok.com/","manual":true},
 {"id":"instagram","name":"Instagram","account":"Professional account","home":"https://www.instagram.com/","manual":false},
 {"id":"facebook","name":"Facebook","account":"Page","home":"https://www.facebook.com/","manual":false},
 {"id":"x","name":"X","account":"Manual sharing","home":"https://x.com/","manual":true},
 {"id":"youtube","name":"YouTube","account":"Manual sharing","home":"https://www.youtube.com/","manual":true},
 {"id":"threads","name":"Threads","account":"Manual sharing","home":"https://www.threads.net/","manual":true},
 {"id":"linkedin","name":"LinkedIn","account":"Manual sharing","home":"https://www.linkedin.com/","manual":true},
 {"id":"pinterest","name":"Pinterest","account":"Manual sharing","home":"https://www.pinterest.com/","manual":true},
 {"id":"snapchat","name":"Snapchat","account":"Manual sharing","home":"https://www.snapchat.com/","manual":true}
]);
export const defaultSocialChoices=Object.freeze(['tiktok','instagram','facebook']);
// Private preview URLs and signed storage URLs must never be handed off externally.
export const stripProtectedLinks=value=>String(value??'').replace(/https?:\/\/[^\s<>"']+|\/api\/admin-records[^\s<>"']*/gi,url=>hasProtectedLink(url)?'[private link removed]':url);
const blank=()=>({caption:'',choices:[...defaultSocialChoices],overrides:{},presets:{},preview:'facebook',planned:'',file:null,asset:null,assetName:'',revision:null});
let current=blank(),drafts=[],sequence=0,activeId=null;
export function resetSocialStudio(){current=blank();drafts=[];sequence=0;activeId=null;}
export function seedSocialStudio({title='',body='',file=null,preset=null}={}){const p=getSocialPreset(preset);current={...blank(),caption:stripProtectedLinks([title,body].filter(Boolean).join('\n\n')).slice(0,10000),file,...(p?{choices:[p.channel],preview:p.channel,presets:{[p.channel]:p.id}}:{})};activeId=null;}
export function validatePlan(plan,now=Date.now()){
 if(!plan.choices.length||plan.choices.some(id=>!channels.some(c=>c.id===id)))return 'Select at least one publishing channel.';
 if(!plan.caption.trim())return 'Write a caption first.';
 if([plan.caption,...Object.values(plan.overrides??{})].some(hasProtectedLink))return 'Remove private or signed links before sharing.';
 if(plan.planned&&(!Number.isFinite(Date.parse(plan.planned))||Date.parse(plan.planned)<=now))return 'Choose a future planning date.';
 return '';
}
const safeFile=f=>f&&['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(f.type)&&f.size>0&&f.size<=20*1024*1024;
export function mountSocialStudio({view,api,esc,durable=false,isCurrent=()=>true,uploadDraftAsset=f=>uploadSocialAsset(f,api),resolveDraftAsset=asset=>'/api/admin-records?tab=blog_media&asset='+encodeURIComponent(asset)}){
 let stopped=false,objectUrl=null,player=null,draftBusy=false;
 const present=()=>!stopped&&isCurrent();
 view.innerHTML='<div class="studio-addons"><h1>Social Media Studio</h1><p class="studio-intro">Compose once, prepare each channel, and review every post before sharing.</p><p class="studio-alert">Connect approved platform accounts here. Direct publishing requires approved account authorization and server configuration. Manual sharing remains available.</p><div class="studio-grid"><div><section class="panel"><h2>Create a social post</h2><label class="studio-field">Start from a saved private article or video<select id="socialSource"><option value="">Write a new post</option></select></label><p class="note">Imported captions stay private until you choose to share. Protected media links are not imported.</p><div class="social-platform-heading"><h3 id="socialPlatformHeading">Publishing destinations</h3><small id="socialCount" aria-live="polite"></small></div><div class="studio-checks social-platform-grid" id="socialPlatforms" role="group" aria-labelledby="socialPlatformHeading"></div><div id="socialSelected" class="social-selected" aria-label="Selected destinations"></div><label class="studio-field">Caption<textarea id="socialCaption" maxlength="10000" rows="5" placeholder="Write your message…"></textarea></label><label class="studio-field">Attach an image or video (optional, up to 20 MB)<input type="file" id="socialFile" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"></label><div class="stack"><span id="socialFileName" class="note"></span><button type="button" class="secondary" id="removeSocialFile" hidden>Remove attachment</button></div><label class="studio-field">Plan for (optional)<input type="datetime-local" id="socialPlan"></label><p class="note">Planning dates are reminders in this session, not scheduled automatic posts.</p><div class="studio-actions"><button type="button" class="action" id="socialSave">Save session draft</button><button type="button" class="secondary" id="socialNew">New post</button><button type="button" class="secondary" id="socialExport">Download plan</button></div><p role="status" id="socialStatus"></p></section><section class="panel"><h2>Session content plan</h2><p class="note">Drafts remain in this signed-in page session only. Download the plan to keep it before signing out or refreshing.</p><div id="socialDrafts" class="studio-draft-list"></div></section></div><div><section class="panel"><h2>Channel preview</h2><label class="studio-field">Preview for<select id="socialPreviewChannel"></select></label><label class="studio-field">Publishing format<select id="socialPreset"></select></label><p class="note" id="socialPresetInfo" aria-live="polite"></p><label class="studio-field">Channel-specific caption<textarea id="socialOverride" rows="3" maxlength="10000" placeholder="Leave blank to use the main caption"></textarea></label><div class="studio-preview"><div class="studio-preview-top"><img src="/gold_tree_and_rooted_in_yevreh_logo.webp" alt=""><div><strong>Rooted in Yevreh</strong><small id="socialPreviewLabel"></small></div></div><div id="socialPreviewMedia" class="studio-preview-media"></div><p class="studio-preview-copy" id="socialPreviewCopy"></p></div><div class="studio-actions"><button class="secondary" type="button" id="socialCopy">Copy caption</button><button class="secondary" type="button" id="socialShare" hidden>Share from device</button><button class="secondary" type="button" id="socialDownloadMedia" hidden>Download attachment</button><a class="action" id="socialOpen" target="_blank" rel="noopener noreferrer">Open platform</a></div><p class="note">Complete the post in the platform. This studio cannot verify manual publication.</p></section><section class="panel"><h2>Social accounts</h2><p class="note">Each account uses the platform’s official consent screen. Developer configuration and verification are required. Never enter social passwords here.</p><div id="socialAccounts" class="studio-accounts"></div></section><section class="panel"><h2>Direct publishing</h2><p class="note" id="socialPublishGate">Developer setup and testing required. No direct posts can be sent yet.</p><fieldset id="socialDirectFields" disabled style="border:0;padding:0;margin:0;min-width:0"><label class="studio-field">Post type<select id="socialDirectType"><option value="text">Text (Facebook)</option><option value="image">Photo</option><option value="reel">Reel</option></select></label><label class="studio-field" id="socialDirectMediaField" hidden>Approved public media URL<input type="url" id="socialDirectMedia" placeholder="https://…/photo.jpg"></label><p class="note">Posts are public. Only approved public JPEG and MP4 links are supported for direct media publishing; local attachments, private drafts and their signed media links are not uploaded automatically.</p><button type="button" class="action" id="socialReview">Review direct post</button></fieldset><div id="socialReviewSnapshot" hidden class="studio-preview"><strong>Review before sending</strong><p id="socialReviewInfo" class="note"></p><p id="socialReviewCaption" class="studio-preview-copy"></p><p id="socialReviewMedia" class="note" style="overflow-wrap:anywhere"></p><div class="studio-actions"><button type="button" class="action" id="socialConfirm">Confirm</button><button type="button" class="secondary" id="socialCheck">Check receipt</button><button type="button" class="secondary" id="socialCloseReview">Close review</button></div></div><p id="socialPublishStatus" role="status"></p></section></div></div></div>';
 const $=id=>view.querySelector('#'+id), status=$('socialStatus');
 if(durable){
  $('socialSave').textContent='Save private draft';
  $('socialDrafts').previousElementSibling.textContent='Private drafts are saved to your account. Planning dates do not schedule or publish posts.';
  $('socialDrafts').previousElementSibling.previousElementSibling.textContent='My saved content plans';
  $('socialPlan').parentElement.nextElementSibling.textContent='Planning date only. Nothing is scheduled or published automatically.';
 }
 const caption=$('socialCaption'), preview=$('socialPreviewChannel'),override=$('socialOverride'), plan=$('socialPlan'),file=$('socialFile');
 const channel=id=>channels.find(c=>c.id===id)||channels.find(c=>c.id==='facebook');
 const message=()=>current.overrides[current.preview]?.trim()||current.caption;
 const activePreset=()=>resolveSocialPreset(current.preview,current.presets[current.preview]);
 function paintFormat(){
  const p=activePreset(),select=$('socialPreset');
  if(select.dataset.channel!==current.preview){select.innerHTML=presetsForChannel(current.preview).map(x=>'<option value="'+x.id+'">'+esc(x.label)+' · '+x.ratio+'</option>').join('');select.dataset.channel=current.preview;}
  select.value=p?.id||'';$('socialPresetInfo').textContent=p?presetDescription(p)+' This is a visual preview; use Video Post to render a new file.':'';
  const size=p?cssRatio(p.ratio):'16 / 9',mediaRoot=$('socialPreviewMedia');mediaRoot.style.setProperty('--social-media-ratio',size);mediaRoot.style.setProperty('--social-media-cap',Math.round(510*(p?.width||16)/(p?.height||9))+'px');
  if(player){player.frame.style.aspectRatio=size;player.frame.style.maxWidth='min(100%, var(--social-media-cap))';}
 }
 $('socialPreset').onchange=()=>{const p=resolveSocialPreset(current.preview,$('socialPreset').value);if(p)current.presets[current.preview]=p.id;paintPreview();};
 function media(){
  player?.dispose();player=null;if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;$('socialPreviewMedia').replaceChildren();
  $('socialFileName').textContent=current.file?.name||current.assetName||'No attachment';$('removeSocialFile').hidden=!current.file&&!current.asset;$('socialDownloadMedia').hidden=!current.file;
  if(!current.file)return;objectUrl=URL.createObjectURL(current.file);
  if(current.file.type.startsWith('video/'))player=attachSoundVideo($('socialPreviewMedia'),{src:objectUrl,autoplay:false,ratio:cssRatio(activePreset()?.ratio||'16:9')});
  else{const img=document.createElement('img');img.src=objectUrl;img.alt='Selected image preview';$('socialPreviewMedia').append(img);}
  paintFormat();
 }
 function paintPreview(){const c=channel(current.preview);$('socialPreviewLabel').textContent=(activePreset()?.label||c.name)+' · Visual preview';$('socialPreviewCopy').textContent=message()||'Your caption will appear here.';$('socialOpen').href=c.home;$('socialOpen').textContent='Open '+c.name;override.value=current.overrides[c.id]||'';preview.value=c.id;paintFormat();paintDirect();}
 function renderDrafts(){$('socialDrafts').innerHTML=drafts.length?drafts.map(d=>'<article class="studio-draft"><strong>'+esc(d.caption.slice(0,70))+'</strong><p>'+esc(d.choices.map(id=>channel(id).name).join(' · '))+'</p><small>'+esc(d.planned?'Planned '+new Date(d.planned).toLocaleString():'Unscheduled draft')+'</small><div class="studio-actions"><button type="button" class="secondary" data-load="'+d.id+'">Edit</button><button type="button" class="secondary" data-remove="'+d.id+'">'+(durable?'Archive':'Remove')+'</button></div></article>').join(''):'<p class="muted">No saved drafts yet.</p>';}
 function paintSelection(){$('socialCount').textContent=current.choices.length+' selected';$('socialSelected').innerHTML=current.choices.map(id=>'<span>'+esc(channel(id).name)+'</span>').join('');}

 function fill(){caption.value=current.caption;plan.value=current.planned;for(const check of $('socialPlatforms').querySelectorAll('input'))check.checked=current.choices.includes(check.value);file.value='';paintSelection();paintPreview();media();renderDrafts();}
 $('socialPlatforms').innerHTML=channels.map(c=>'<label class="studio-check social-platform-card"><input type="checkbox" value="'+c.id+'">'+socialIcon(c.id)+'<span class="social-platform-name">'+esc(c.name)+'</span></label>').join('');
 preview.innerHTML=channels.map(c=>'<option value="'+c.id+'">'+c.name+'</option>').join('');
 let accounts=[],publishing=false,receipt=null,busy=false;
 const officialAuthHosts={facebook:['www.facebook.com'],instagram:['www.instagram.com']};
 function paintAccounts(){
  $('socialAccounts').innerHTML=channels.map(c=>{const a=c.manual?null:accounts.find(x=>x.provider===c.id),connected=a?.state==='authorized',expired=a?.state==='expired';const state=c.manual?'Manual sharing only':connected?'Authorized · '+(a.label||c.account):expired?'Authorization expired':a?.configured?'Ready to authorize':'Developer setup needed';return '<div class="studio-account">'+socialIcon(c.id)+'<div><strong>'+c.name+'</strong><small>'+esc(c.account)+' · <span class="studio-status">'+esc(state)+'</span></small></div><div class="studio-actions">'+(a?.configured?'<button type="button" class="secondary" data-connect="'+c.id+'">'+(connected||expired?'Reconnect':'Connect account')+'</button>':'')+(connected||expired?'<button type="button" class="secondary" data-disconnect="'+c.id+'">Disconnect locally</button>':'')+'<a class="secondary" href="'+c.home+'" target="_blank" rel="noopener noreferrer">Open account</a></div></div>';}).join('');
 }
 async function loadAccounts(){try{const r=await api({tab:'social_status'});if(present()){accounts=Array.isArray(r.accounts)?r.accounts:[];publishing=r.publishing===true;paintAccounts();paintDirect();}}catch{if(present()){accounts=[];publishing=false;paintAccounts();paintDirect();status.textContent='Account authorization setup is unavailable here. Manual sharing still works.';}}}
 $('socialAccounts').onclick=async e=>{
  const b=e.target.closest('[data-connect],[data-disconnect]');if(!b||b.disabled)return;
  const id=b.dataset.connect||b.dataset.disconnect,channel=channels.find(x=>x.id===id);if(!channel||channel.manual)return;
  if(b.dataset.disconnect&&!window.confirm('Remove the local '+channel.name+' connection? You can also revoke access in the platform settings.'))return;
  b.disabled=true;
  try{if(b.dataset.connect){const r=await api(null,{action:'social_begin',provider:id}),u=new URL(r.url);if(u.protocol!=='https:'||u.username||u.password||!officialAuthHosts[id]?.includes(u.hostname))throw Error('Invalid authorization destination.');location.assign(u.href);}
   else{await api(null,{action:'social_disconnect',provider:id});if(present()){status.textContent='Local connection removed. Revoke the app at the platform too if desired.';await loadAccounts();}}}
  catch(err){if(present())status.textContent=err.message;}
  finally{if(present())b.disabled=false;}
 };
 function paintDirect(){
  const type=$('socialDirectType'),enabled=!channel(current.preview).manual&&publishing&&accounts.some(a=>a.provider===current.preview&&a.state==='authorized');
  type.options[0].disabled=current.preview==='instagram';if(type.value==='text'&&type.options[0].disabled)type.value='image';
  $('socialDirectMediaField').hidden=type.value==='text';
  $('socialDirectFields').disabled=!enabled||busy;
  $('socialPublishGate').textContent=channel(current.preview).manual?'Manual sharing only for '+channel(current.preview).name+'. Use the channel preview to copy your caption or open the platform.':enabled?'Review the exact '+channel(current.preview).name+' post before sending.':'Direct publishing unavailable: authorize the selected account after developer setup and testing.';
  $('socialReview').disabled=!!receipt||busy;
  $('socialConfirm').disabled=busy||!receipt||!publishing||!accounts.some(a=>a.provider===receipt.provider&&a.state==='authorized')||!['reviewed','prepared'].includes(receipt.state);
  $('socialCheck').disabled=busy||!receipt;
  $('socialCloseReview').disabled=busy;
 }
 $('socialDirectType').onchange=paintDirect;
 const pubStatus=$('socialPublishStatus');
 function showReceipt(r){
  receipt=r;$('socialReviewSnapshot').hidden=false;
  $('socialReviewInfo').textContent=channel(r.provider).name+' · '+r.review.accountLabel+' · '+r.review.kind+' · Public';
  $('socialReviewCaption').textContent=r.review.caption;
  $('socialReviewMedia').textContent=r.review.mediaUrl||'No media in this direct post.';
  $('socialConfirm').textContent=r.state==='prepared'?'Check processing & publish publicly':r.provider==='instagram'||r.review.kind==='reel'?'Prepare media for public post':'Publish now (public)';
  paintDirect();
 }
 async function publication(action,body){
  if(busy||channel(body.provider).manual)return;busy=true;paintDirect();pubStatus.textContent='Working…';
  try{
   const r=await api(null,{action,...body});if(!present())return;
   if(action==='social_publish_review'){showReceipt({id:r.id,provider:body.provider,review:r.review,state:r.state});pubStatus.textContent='Review saved. No content has been sent.';}
   else{showReceipt({...receipt,state:r.state});pubStatus.textContent=r.message|| (r.state==='submitted'?'Meta accepted the submission. Verify it in your account. Receipt: '+r.providerId:r.state==='prepared'?'Media preparation started. No publish request sent.': 'Receipt status: '+r.state+' · '+r.id);}
  }catch(e){if(present()){pubStatus.textContent=e.message;if(receipt&&action!=='social_publish_status'){receipt.state='unknown';showReceipt(receipt);pubStatus.textContent+=' Check the saved receipt before another action.';}}}
  finally{busy=false;if(present())paintDirect();}
 }
 $('socialReview').onclick=()=>{
  const kind=$('socialDirectType').value;
  if((current.file||current.asset)&&kind==='text'&&!window.confirm('This direct text post will NOT include the attached file. Review the text only?'))return;
  publication('social_publish_review',{provider:current.preview,kind,caption:message(),mediaUrl:$('socialDirectMedia').value});
 };
 $('socialConfirm').onclick=()=>{if(!receipt)return;publication(receipt.state==='prepared'?'social_publish_complete':'social_publish_confirm',{id:receipt.id,provider:receipt.provider,confirm:true});};
 $('socialCheck').onclick=()=>{if(receipt)publication('social_publish_status',{id:receipt.id,provider:receipt.provider});};
 $('socialCloseReview').onclick=()=>{if(receipt&&!window.confirm('Close this review? Its saved receipt will remain. Identical content cannot be submitted again automatically.'))return;receipt=null;$('socialReviewSnapshot').hidden=true;paintDirect();};
 paintAccounts();paintDirect();loadAccounts();
 $('socialPlatforms').onchange=e=>{current.choices=[...$('socialPlatforms').querySelectorAll('input:checked')].map(x=>x.value);paintSelection();if(e.target.checked){current.preview=e.target.value;paintPreview();}else if(current.preview===e.target.value&&current.choices.length){current.preview=current.choices[0];paintPreview();}};
 caption.oninput=()=>{current.caption=caption.value;paintPreview();};preview.onchange=()=>{current.preview=preview.value;paintPreview();};override.oninput=()=>{current.overrides[current.preview]=override.value;$('socialPreviewCopy').textContent=message()||'Your caption will appear here.';};plan.oninput=()=>current.planned=plan.value;
 file.onchange=()=>{const f=file.files?.[0];if(!f)return;if(!safeFile(f)){status.textContent='Choose a supported image or video up to 20 MB.';file.value='';return;}current.file=f;current.asset=null;current.assetName=f.name;media();status.textContent='Attachment ready for local preview.';};
 $('removeSocialFile').onclick=()=>{current.file=null;current.asset=null;current.assetName='';file.value='';media();};
 const localDate=value=>{if(!value)return '';const date=new Date(value);return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);};
 const fromRow=row=>({...blank(),...row.plan,planned:localDate(row.plan.planned),id:row.id,revision:row.revision});
 const draftPlan=d=>({caption:d.caption,choices:[...d.choices],overrides:{...d.overrides},presets:{...d.presets},preview:d.preview,planned:d.planned?new Date(d.planned).toISOString():'',asset:d.asset,assetName:d.asset?d.assetName:''});
 async function refreshDrafts(){try{const r=await api({tab:'social_drafts'});if(present()){drafts=r.rows.map(fromRow);renderDrafts();}}catch(e){if(present())status.textContent='Could not load private drafts: '+e.message;}}
 function lockDraft(){
  draftBusy=true;const fields=[...view.querySelectorAll('#socialSource,#socialPlatforms input,#socialCaption,#socialFile,#removeSocialFile,#socialPlan,#socialPreviewChannel,#socialPreset,#socialOverride,#socialSave,#socialNew,#socialExport,#socialDrafts button')];
  const old=fields.map(x=>x.disabled);fields.forEach(x=>x.disabled=true);
  return()=>{draftBusy=false;if(present())fields.forEach((x,i)=>x.disabled=old[i]);};
 }
 $('socialSave').onclick=async()=>{
  if(draftBusy)return;const error=validatePlan(current,durable&&current.revision!==null?-Infinity:Date.now());if(error){status.textContent=error;return;}
  if(!durable){const d={...current,choices:[...current.choices],overrides:{...current.overrides},presets:{...current.presets},id:activeId??++sequence};activeId=d.id;drafts=[d,...drafts.filter(x=>x.id!==activeId)];renderDrafts();status.textContent='Session draft saved. Nothing has been published or scheduled.';return;}
  const unlock=lockDraft(),d=current;activeId=activeId??crypto.randomUUID();const id=activeId;status.textContent='Saving private draft…';
  try{
   if(d.file&&!d.asset){d.asset=await uploadDraftAsset(d.file);d.assetName=d.file.name;}
   if(!present())return;
   const r=await api(null,{action:'save_social_draft',id,revision:d.revision,plan:draftPlan(d)});
   if(!present())return;d.revision=r.row.revision;drafts=[fromRow(r.row),...drafts.filter(x=>x.id!==id)];renderDrafts();status.textContent='Private draft saved. Nothing has been published or scheduled.';
  }catch(e){if(present())status.textContent=e.message;}finally{unlock();}
 };
 $('socialNew').onclick=()=>{if(draftBusy)return;if(current.caption&&!window.confirm('Start a new post? Save or download any changes first.'))return;current=blank();activeId=null;fill();status.textContent='New post.';};
 $('socialDrafts').onclick=async e=>{
  if(draftBusy)return;const load=e.target.closest('[data-load]'),remove=e.target.closest('[data-remove]');
  if(load){const d=drafts.find(x=>String(x.id)===load.dataset.load);if(!d)return;
   if(durable&&current.caption&&!window.confirm('Open saved draft? Unsaved changes will be replaced.'))return;
   current={...d,choices:[...d.choices],overrides:{...d.overrides},presets:{...d.presets}};activeId=d.id;fill();
   if(!durable){status.textContent='Session draft loaded.';return;}
   const unlock=lockDraft(),loaded=current;status.textContent='Private draft opened.';
   try{if(loaded.asset){status.textContent='Loading private attachment…';const r=await fetch(resolveDraftAsset(loaded.asset),{credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('Could not reopen private attachment. Its reference is preserved.');const blob=await r.blob();if(!safeFile(blob)||socialAssetTypes[blob.type]!==loaded.asset.split('.').at(-1))throw Error('Private attachment could not be verified.');if(!present())return;loaded.file=new File([blob],loaded.assetName,{type:blob.type});media();status.textContent='Private draft and attachment opened.';}}
   catch(e){if(present())status.textContent=e.message;}finally{unlock();}
  }
  if(remove){const d=drafts.find(x=>String(x.id)===remove.dataset.remove);if(!d)return;
   if(durable){if(!window.confirm('Archive this private draft? It will disappear from your active plans.'))return;const unlock=lockDraft();try{await api(null,{action:'archive_social_draft',id:d.id,revision:d.revision});if(!present())return;drafts=drafts.filter(x=>x.id!==d.id);if(activeId===d.id){current=blank();activeId=null;fill();}else renderDrafts();status.textContent='Private draft archived.';}catch(e){if(present())status.textContent=e.message;}finally{unlock();}}
   else{drafts=drafts.filter(x=>x.id!==d.id);if(String(activeId)===remove.dataset.remove)activeId=null;renderDrafts();}
  }
 };
 $('socialExport').onclick=()=>{const error=validatePlan(current);if(error){status.textContent=error;return;}const content=['ROOTED IN YEVREH — SOCIAL CONTENT PLAN','Planning date: '+(current.planned||'Not selected'),'Attachment: '+(current.file?.name||current.assetName||'None'),...current.choices.map(id=>channel(id).name+'\nFormat: '+presetDescription(resolveSocialPreset(id,current.presets[id]))+'\n'+(current.overrides[id]?.trim()||current.caption))].join('\n\n');const url=URL.createObjectURL(new Blob([content],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download='rooted-social-plan.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='Plan downloaded. Media file is not included.';};
 $('socialDownloadMedia').onclick=()=>{if(!current.file)return;const url=URL.createObjectURL(current.file),a=document.createElement('a');a.href=url;a.download=current.file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
 $('socialCopy').onclick=async()=>{if(!message().trim()||hasProtectedLink(message())){status.textContent='Write a caption without private or signed links.';return;}try{await navigator.clipboard.writeText(message());if(present())status.textContent='Caption copied. Open the platform and paste it.';}catch{if(present())status.textContent='Copy is unavailable. Select your caption manually.';}};
 $('socialShare').hidden=typeof navigator.share!=='function';
 $('socialShare').onclick=async()=>{if(!message().trim()||hasProtectedLink(message())){status.textContent='Write a caption without private or signed links.';return;}if(current.asset&&!current.file){status.textContent='The private attachment is not loaded. Reopen the draft before sharing.';return;}const data={text:message(),...(current.file?{files:[current.file]}:{})};if(current.file&&!navigator.canShare?.(data)){status.textContent='This device cannot share the attachment. Open the platform and upload it manually.';return;}try{await navigator.share(data);if(present())status.textContent='Share sheet closed. Confirm publication in the destination app.';}catch(e){if(present()&&e.name!=='AbortError')status.textContent='Device sharing unavailable.';}};
 let sources=[];
 Promise.allSettled(['blog','video'].map(kind=>api({tab:'drafts',kind}))).then(results=>{if(!present())return;sources=results.flatMap(r=>r.status==='fulfilled'?r.value.rows||[]:[]);$('socialSource').innerHTML='<option value="">Write a new post</option>'+sources.map((x,i)=>'<option value="'+i+'">'+esc(x.title)+'</option>').join('');});
 $('socialSource').onchange=()=>{if($('socialSource').value==='')return;const d=sources[Number($('socialSource').value)];if(d){if(durable&&current.caption&&!window.confirm('Replace the current caption with this source?'))return;seedSocialStudio({title:d.title,body:d.body});fill();status.textContent='Caption imported. Review before sharing.';}};
 fill();if(durable){const unlock=lockDraft();refreshDrafts().finally(unlock);}
 return ()=>{stopped=true;player?.dispose();if(objectUrl)URL.revokeObjectURL(objectUrl);};
}
