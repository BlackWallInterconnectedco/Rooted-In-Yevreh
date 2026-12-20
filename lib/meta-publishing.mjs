import {createHmac,randomUUID} from 'node:crypto';
import {hasProtectedLink} from '../assets/social-studio.mjs';

// Candidate: all sends are feature-gated, owner-scoped, explicitly reviewed, and never retried automatically.
const ledger='/rest/v1/rooted_social_publications',vault='/rest/v1/rooted_social_connections';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,metaId=/^\d{1,35}(_\d{1,35})?$/;
const headers=t=>({Authorization:'Bearer '+t});
const json=(t,extra={})=>({...headers(t),'Content-Type':'application/json',...extra});
export function reviewPayload(body,env){
 const provider=body?.provider,kind=body?.kind,caption=typeof body?.caption==='string'?body.caption.trim():'';
 if(!['facebook','instagram'].includes(provider)||!['text','image','reel'].includes(kind)||!caption||caption.length>(provider==='instagram'?2200:10000)||hasProtectedLink(caption))throw Error('Review a supported caption without protected links.');
 if(provider==='instagram'&&kind==='text')throw Error('Instagram requires an image or Reel.');
 let mediaUrl=null;
 if(kind!=='text'){
  let u;try{u=new URL(body.mediaUrl);}catch{throw Error('Choose a public media link.');}
  const allowed=(env.ROOTED_SOCIAL_MEDIA_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||u.hash||!allowed.includes(u.hostname)||hasProtectedLink(u.href)||/\/(?:admin|api|members|tests|private|storage)\//i.test(u.pathname)||
   !(kind==='image'?/\.jpe?g$/i:/\.mp4$/i).test(u.pathname))throw Error('Use a public JPEG or MP4 link on an approved media host. Private and signed links are not supported.');
  mediaUrl=u.href;
 }
 return {provider,kind,caption,mediaUrl};
}
const safeID=value=>{const id=String(value??'');if(!metaId.test(id))throw Error('No valid provider receipt was returned.');return id;};
async function meta(request,url,access,{method='GET',body,upload=false}={}){
 const r=await request(url,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:(upload?'OAuth ':'Bearer ')+access,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Error('Meta rejected the request.');const result=await r.json();if(result.error)throw Error('Meta did not accept the request.');return result;
}
const graph=(p)=>'https://'+(p.id==='instagram'?'graph.instagram.com':'graph.facebook.com')+'/'+p.v;
export async function prepareOrSend({p,payload,access,request}){
 const root=graph(p),id=safeID(p.expected);
 if(p.id==='facebook'&&payload.kind!=='reel'){
  const photo=payload.kind==='image',r=await meta(request,root+'/'+id+(photo?'/photos':'/feed'),access,{method:'POST',body:photo?{url:payload.mediaUrl,message:payload.caption,published:true}:{message:payload.caption}});
  return {state:'submitted',providerId:safeID(r.post_id||r.id)};
 }
 if(p.id==='instagram'){
  const r=await meta(request,root+'/'+id+'/media',access,{method:'POST',body:{caption:payload.caption,...(payload.kind==='image'?{image_url:payload.mediaUrl}:{media_type:'REELS',video_url:payload.mediaUrl})}});
  return {state:'prepared',providerId:safeID(r.id)};
 }
 // Facebook Page Reel: only use the exact provider upload endpoint for the returned ID.
 const start=await meta(request,root+'/'+id+'/video_reels',access,{method:'POST',body:{upload_phase:'start'}}),videoId=safeID(start.video_id);
 const upload='https://rupload.facebook.com/video-upload/'+p.v+'/'+videoId;
 if(start.upload_url!==upload&&start.upload_url!=='https://rupload.facebook.com/video-upload/'+videoId)throw Error('Meta returned an unexpected video-upload URL.');
 const uploadResponse=await request(upload,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'OAuth '+access,file_url:payload.mediaUrl}});
 if(!uploadResponse.ok||!(await uploadResponse.json()).success)throw Error('Meta could not accept the hosted Reel.');
 return {state:'prepared',providerId:videoId};
}
export async function mediaReady({p,providerId,access,request}){
 const status=await meta(request,graph(p)+'/'+safeID(providerId)+'?fields='+(p.id==='instagram'?'status_code':'status'),access);
 if(p.id==='instagram')return {ready:status.status_code==='FINISHED',terminal:['ERROR','EXPIRED','PUBLISHED'].includes(status.status_code),status:status.status_code};
 const s=status.status??{};return {ready:['ready','upload_complete'].includes(s.video_status)||['complete','completed'].includes(s.uploading_phase?.status),terminal:['error','expired','upload_failed'].includes(s.video_status)||s.publishing_phase?.publish_status==='published',status:s.video_status};
}
export async function finishMedia({p,payload,providerId,access,request}){
 const id=safeID(p.expected),asset=safeID(providerId),root=graph(p);
 if(p.id==='instagram'){const result=await meta(request,root+'/'+id+'/media_publish',access,{method:'POST',body:{creation_id:asset}});return safeID(result.id);}
 const result=await meta(request,root+'/'+id+'/video_reels',access,{method:'POST',body:{video_id:asset,upload_phase:'finish',video_state:'PUBLISHED',description:payload.caption}});
 if(result.success!==true)throw Error('Meta did not confirm submission.');return asset;
}
export async function handleMetaPublishing({action,body,req,res,env,user,token,call,request,now,config,key,seal,unseal}){
 const reply=(n,b)=>res.status(n).json(b),clock=now(),host=req.headers.host,p=config(env,host,body?.provider),who=user.id;
 if(env.ROOTED_SOCIAL_PUBLISH_ENABLED!=='true'||!p||!key||user.app_metadata?.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Direct publication is not enabled for this account.'});
 const auth=headers(token),filter=(id)=>ledger+'?owner_id=eq.'+who+'&provider=eq.'+p.id+'&id=eq.'+id;
 const aad=id=>'publish|'+host+'|'+who+'|'+p.id+'|'+id;
 const select='id,state,provider_id,sealed_review,expires_at,digest,last_check_at';
 const connection=async()=>{
  const r=await call(vault+'?owner_id=eq.'+who+'&provider=eq.'+p.id+'&select=account_id,account_label,expires_at,sealed_token',{headers:auth});
  if(!r.ok)throw Error('Account vault unavailable.');const rows=await r.json();if(rows.length!==1)throw Error('Connect this account first.');
  const row=rows[0],secret=unseal(row.sealed_token,key,'vault|'+host+'|'+who+'|'+p.id+'|'+row.account_id);
  if(row.account_id!==p.expected||!(Date.parse(row.expires_at)>clock)||!secret?.access_token)throw Error('Reconnect the approved account.');
  return {account:row.account_id,label:row.account_label,access:secret.access_token};
 };
 const change=async(id,from,fields)=>{const r=await call(filter(id)+'&state=eq.'+from,{method:'PATCH',headers:json(token,{Prefer:'return=representation'}),body:JSON.stringify(fields)});if(!r.ok)throw Error('Publication receipt storage unavailable.');const rows=await r.json();return rows.length===1;};
 try{
  if(action==='social_publish_review'){
   const payload=reviewPayload(body,env),a=await connection(),id=randomUUID(),expires=new Date(clock+10*60*1000).toISOString();
   const review={...payload,account:a.account,accountLabel:a.label,expires};
   const digest=createHmac('sha256',key).update(JSON.stringify({...payload,account:a.account})).digest('hex');
   const row={id,owner_id:who,provider:p.id,account_id:a.account,digest,state:'reviewed',sealed_review:seal(review,key,aad(id)),expires_at:expires};
   const r=await call(ledger,{method:'POST',headers:json(token,{Prefer:'return=minimal'}),body:JSON.stringify(row)});
   if(r.status===409)return reply(409,{ok:false,error:'An identical post already has a review or delivery record. Check its status before trying again.'});
   if(!r.ok)return reply(503,{ok:false,error:'Could not store the publication review.'});
   return reply(200,{ok:true,id,review,state:'reviewed'});
  }
  if(!uuid.test(body?.id||''))return reply(400,{ok:false,error:'Invalid review reference.'});
  const id=body.id,r=await call(filter(id)+'&select='+select,{headers:auth});
  if(!r.ok)return reply(503,{ok:false,error:'Publication record unavailable.'});const rows=await r.json();if(rows.length!==1)return reply(404,{ok:false,error:'Publication review not found.'});const row=rows[0],review=unseal(row.sealed_review,key,aad(id));
  if(!review||review.provider!==p.id||review.account!==p.expected)return reply(403,{ok:false,error:'Publication review does not match the account.'});
  if(action==='social_publish_status')return reply(200,{ok:true,id,state:row.state,providerId:row.provider_id||null});
  if(body.confirm!==true)return reply(400,{ok:false,error:'Explicit publication confirmation is required.'});
  const a=await connection();
  if(action==='social_publish_confirm'){
   if(row.state!=='reviewed'||!(Date.parse(review.expires)>clock))return reply(409,{ok:false,error:'Review expired or already used. Never retry an uncertain delivery.'});
   const immediate=p.id==='facebook'&&review.kind!=='reel',claim=immediate?'sending':'preparing';
   if(!await change(id,'reviewed',{state:claim}))return reply(409,{ok:false,error:'Review already claimed.'});
   let result;try{result=await prepareOrSend({p,payload:review,access:a.access,request});}catch{
    await change(id,claim,{state:immediate?'uncertain':'preparation_failed'}).catch(()=>{});
    return reply(502,{ok:false,error:immediate?'Delivery uncertain. Check Facebook before trying again.':'Media preparation failed. No publish request was sent.'});
   }
   if(!await change(id,claim,{state:result.state,provider_id:result.providerId}).catch(()=>false))return reply(503,{ok:false,error:'Receipt could not be saved. Do not retry; verify the platform first.'});
   return reply(200,{ok:true,id,...result});
  }
  if(action==='social_publish_complete'){
   if(row.state!=='prepared')return reply(409,{ok:false,error:'This media is not awaiting publication.'});
   if(clock-Date.parse(review.expires)>50*60*1000)return reply(409,{ok:false,error:'Media review is too old. Check the platform before starting again.'});
   if(row.last_check_at&&clock-Date.parse(row.last_check_at)<60000)return reply(429,{ok:false,error:'Wait one minute between media status checks.'});
   const state=await mediaReady({p,providerId:row.provider_id,access:a.access,request});
   if(state.terminal){await change(id,'prepared',{state:'uncertain'});return reply(409,{ok:false,error:'Media is unavailable or may already be published. Check the platform.'});}
   if(!state.ready){await change(id,'prepared',{last_check_at:new Date(clock).toISOString()});return reply(200,{ok:true,id,state:'prepared',message:'Meta is still processing. Wait one minute and check again.'});}
   if(!await change(id,'prepared',{state:'sending'}))return reply(409,{ok:false,error:'Publication already claimed.'});
   let providerId;try{providerId=await finishMedia({p,payload:review,providerId:row.provider_id,access:a.access,request});}catch{await change(id,'sending',{state:'uncertain'}).catch(()=>{});return reply(502,{ok:false,error:'Delivery uncertain. Check the platform before trying again.'});}
   if(!await change(id,'sending',{state:'submitted',provider_id:providerId}).catch(()=>false))return reply(503,{ok:false,error:'Receipt unavailable; check the platform, do not retry.'});
   return reply(200,{ok:true,id,state:'submitted',providerId});
  }
  return reply(404,{ok:false});
 }catch(e){return reply(400,{ok:false,error: ['Connect this account first.','Reconnect the approved account.','Review a supported caption without protected links.','Instagram requires an image or Reel.','Choose a public media link.','Use a public JPEG or MP4 link on an approved media host. Private and signed links are not supported.'].includes(e.message)?e.message:'Publication could not be completed safely. Check the record or platform before retrying.'});}
}
