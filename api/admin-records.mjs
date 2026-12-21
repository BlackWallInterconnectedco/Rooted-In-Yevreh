import {handleSocial} from '../lib/social-connections.mjs';
import {randomUUID} from 'node:crypto';
import {normalizeSocialPlan,socialAssetTypes} from '../assets/social-plan.mjs';
import {normalizeVideoDraftLayout,videoDraftAssets} from '../assets/video-draft.mjs';
import {normalizeBlogLayout,blogAssetPattern} from '../assets/blog-layout.mjs';
// Creator Studio: owner-only records and author-owned drafts. No service-role credential.
const PROJECT='https://lnrmepkyvhxordxmaohp.supabase.co';
const ISOLATED_PROJECT='https://vepavlocemglitiwnlai.supabase.co';
const ISOLATED_BRANCH='dev/admin-auth-isolated';
const ADDONS_BRANCH='dev/rooted-social-video-studio';
const COOKIE='__Host-rooted-studio';
const PREVIEW_BLOG_BUCKET='rooted-preview-blog-media';
const CLIENT_BLOG_BUCKET='rooted-client-blog-media';
const mediaTypes={'image/jpeg':'jpg','image/png':'png','image/gif':'gif','image/webp':'webp','video/mp4':'mp4','video/webm':'webm','audio/mpeg':'mp3','audio/ogg':'ogg','audio/wav':'wav','audio/mp4':'m4a'};
const ownBlogAssets=(layout,user)=>layout.blocks.every(b=>!b.asset||b.asset.startsWith(user.id+'/'))&&(!layout.hero?.posterAsset||layout.hero.posterAsset.startsWith(user.id+'/'));
const TABS={
 Meetings:'appointments?select=id,name,email,purpose,requested_date,requested_time,timezone,status,created_at',
 Messages:'contact_messages?select=id,name,email,message,status,created_at',
 Subscribers:'subscribers?select=id,email,status,consent_at,created_at'
};
const TEAM_ACTIONS=new Set(['grant','update','revoke']);
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KINDS=new Set(['blog','video','podcast','profile']);
function draftInput(b){
 if(!KINDS.has(b.kind)||typeof b.title!=='string'||typeof b.body!=='string')return null;
 const title=b.title.trim(),body=b.body.trim();
 if(!title||title.length>120||!body||body.length>10000)return null;
 let media_url=null;
 if(b.media_url){if(typeof b.media_url!=='string'||b.media_url.length>2048)return null;try{const u=new URL(b.media_url);if(u.protocol!=='https:'||u.username||u.password)return null;media_url=u.href;}catch{return null;}}
 return {kind:b.kind,title,body,media_url};
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jwt=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const cookie=(value,age)=>COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
function getConfig(env,req){
 const isolated=env.VERCEL_GIT_COMMIT_REF===ISOLATED_BRANCH||(env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF===ADDONS_BRANCH);
 const client=env.ROOTED_STUDIO_CLIENT_ENABLED==='true'&&env.VERCEL_ENV==='production'&&req.headers.host==='rootedinyevreh.com';
 const project=isolated?ISOLATED_PROJECT:PROJECT;
 const key=isolated?env.ROOTED_PREVIEW_PUBLISHABLE_KEY:env.ROOTED_ADMIN_PUBLISHABLE_KEY;
 const ids=((isolated?env.ROOTED_PREVIEW_USER_IDS:env.ROOTED_ADMIN_USER_IDS)||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(env.ROOTED_ADMIN_ENABLED!=='true'||(!client&&(env.VERCEL_ENV!=='preview'||(!isolated&&env.VERCEL_GIT_COMMIT_REF!=='dev/admin-dashboard-v1')))||(isolated?env.ROOTED_PREVIEW_AUTH_URL:env.SUPABASE_URL)?.replace(/\/$/,'')!==project||!key?.startsWith('sb_publishable_')||!ids.length||!ids.every(id=>UUID.test(id)))return null;
 return {key,ids,project,isolated,client,team:isolated||client,mediaBucket:isolated?PREVIEW_BLOG_BUCKET:client?CLIENT_BLOG_BUCKET:null};
}
function allowed(user,cfg){return !!(user&&UUID.test(user.id)&&user.email_confirmed_at&&!user.is_anonymous&&['owner','support'].includes(user.app_metadata?.rooted_admin_role));}
function tokenFrom(req){const cookies=(req.headers.cookie||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+'='));if(cookies.length!==1)return null;const token=cookies[0].slice(COOKIE.length+1);return token.length<3800&&jwt.test(token)?token:null;}
function sameOrigin(req){return typeof req.headers.host==='string'&&req.headers.origin==='https://'+req.headers.host&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin');}
function jsonBody(req){try{const b=typeof req.body==='string'?JSON.parse(req.body):req.body;return b&&typeof b==='object'&&!Array.isArray(b)&&Buffer.byteLength(JSON.stringify(b))<=52000?b:null;}catch{return null;}}
export function createHandler({env=process.env,request=fetch,now=Date.now}={}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  const reply=(status,body)=>res.status(status).json(body);
  const cfg=getConfig(env,req);if(!cfg)return reply(503,{ok:false,error:'Studio access is not enabled.'});
  const call=(path,options={})=>request(cfg.project+path,{...options,headers:{apikey:cfg.key,...options.headers},redirect:'error',signal:AbortSignal.timeout(6000)});
  const userFor=async token=>{if(!token)return null;const r=await call('/auth/v1/user',{headers:{Authorization:'Bearer '+token}});return r.ok?await r.json():null;};
  const authorized=async token=>{
   const user=await userFor(token);if(!allowed(user,cfg))return null;
   if(!cfg.ids.includes(user.id)){
    if(!cfg.team||user.app_metadata.rooted_admin_role!=='support')return null;
    const membership=await rpc('studio_managed_support',token);
    if(!membership.ok||await membership.json()!==true)return null;
   }
   const r=await call('/rest/v1/user_roles?select=role&user_id=eq.'+user.id,{headers:{Authorization:'Bearer '+token}});
   if(!r.ok)return null;const rows=await r.json();
   return Array.isArray(rows)&&rows.length===1&&rows[0].role===(user.app_metadata.rooted_admin_role==='owner'?'admin':'editor')?user:null;
  };
  const verifyVideoAssets=async(layout,user,token)=>{
   if(!cfg.mediaBucket)return false;
   for(const asset of videoDraftAssets(layout)){
    if(!asset.startsWith(user.id+'/'))return false;
    const r=await call('/storage/v1/object/info/authenticated/'+cfg.mediaBucket+'/'+asset,{headers:{Authorization:'Bearer '+token}});
    if(!r.ok)return false;
    const info=await r.json(),mime=info.contentType??info.content_type??info.metadata?.mimetype,size=Number(info.size??info.metadata?.size),extension=asset.split('.').at(-1).toLowerCase();
    if(!Number.isSafeInteger(size)||size<1||size>20971520||mediaTypes[mime]!==extension)return false;
   }
   return true;
  };
  const socialDrafts=cfg.isolated&&env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF===ADDONS_BRANCH;
  const socialRows='rooted_social_drafts?select=id,plan,revision,updated_at';
  const rpc=(name,token,params={})=>call('/rest/v1/rpc/'+name,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(params)});
  try{
   if(req.method==='POST'){
    if(!sameOrigin(req))return reply(403,{ok:false});
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(415,{ok:false});
    const b=jsonBody(req);if(!b)return reply(400,{ok:false});
    if(['social_begin','social_finish','social_disconnect','social_publish_review','social_publish_confirm','social_publish_complete','social_publish_status'].includes(b.action)){
     if(!cfg.isolated&&!cfg.client)return reply(404,{ok:false});
     const token=tokenFrom(req),user=await authorized(token);if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     return await handleSocial({action:b.action,body:b,req,res,env,user,token,call,request,now});
    }
    if(['save_social_draft','archive_social_draft'].includes(b.action)){
     if(!socialDrafts)return reply(404,{ok:false});
     const token=tokenFrom(req),user=await authorized(token);
     if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     if(user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required.'});
     const archive=b.action==='archive_social_draft',create=b.revision===null&&!archive;
     if(typeof b.id!=='string'||!UUID.test(b.id)||(!create&&(!Number.isSafeInteger(b.revision)||b.revision<1||b.revision>=2147483647)))return reply(400,{ok:false,error:'Invalid draft reference.'});
     const plan=archive?null:normalizeSocialPlan(b.plan,user.id);
     if(!archive&&!plan)return reply(422,{ok:false,error:'Check the caption, formats, planning date and attachment.'});
     if(plan?.asset){
      const info=await call('/storage/v1/object/info/authenticated/'+cfg.mediaBucket+'/'+plan.asset,{headers:{Authorization:'Bearer '+token}});
      const m=info.ok?await info.json():{},mime=m.contentType??m.content_type??m.metadata?.mimetype,size=Number(m.size??m.metadata?.size);
      if(!Number.isSafeInteger(size)||size<1||size>20971520||socialAssetTypes[mime]!==plan.asset.split('.').at(-1).toLowerCase())return reply(422,{ok:false,error:'Private attachment is unavailable. Select your own uploaded file.'});
     }
     const headers={Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'+(create?',resolution=ignore-duplicates':'')};
     const filter='&id=eq.'+b.id+'&owner_id=eq.'+user.id+'&archived_at=is.null';
     const changes=create?{id:b.id,plan}:archive?{archived_at:new Date(now()).toISOString(),revision:b.revision+1}:{plan,revision:b.revision+1};
     const r=await call('/rest/v1/'+socialRows+(create?'':filter+'&revision=eq.'+b.revision),{method:create?'POST':'PATCH',headers,body:JSON.stringify(changes)});
     if(!r.ok)return reply(503,{ok:false,error:'Private draft could not be saved.'});
     const rows=await r.json();
     if(create&&Array.isArray(rows)&&!rows.length){
      const existing=await call('/rest/v1/'+socialRows+filter,{headers:{Authorization:'Bearer '+token}});
      const found=existing.ok?await existing.json():[];
      // A repeat submission can recover its original result without overwriting another edit.
      const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
      if(found.length===1&&found[0].revision===1&&canonical(found[0].plan)===canonical(plan))return reply(200,{ok:true,row:found[0]});
     }
     if(!Array.isArray(rows)||rows.length!==1)return reply(409,{ok:false,error:'Draft changed or is unavailable. Reopen it before editing.'});
     return reply(create?201:200,{ok:true,row:rows[0]});
    }
    if(b.action==='logout'){
     const token=tokenFrom(req);res.setHeader('Set-Cookie',cookie('',0));
     if(token){try{await call('/auth/v1/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+token}});}catch{}}
     return reply(200,{ok:true});
    }

    if(b.action==='update_profile_photo'){
     const token=tokenFrom(req),user=await authorized(token);
     if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     if(!cfg.mediaBucket)return reply(404,{ok:false,error:'Profile photos are unavailable here.'});
     const asset=b.asset;
     if(asset!==null){
      if(typeof asset!=='string'||!blogAssetPattern.test(asset)||!asset.startsWith(user.id+'/')||!/\.(jpg|png|webp)$/i.test(asset))
       return reply(400,{ok:false,error:'Choose your own uploaded image.'});
      const info=await call('/storage/v1/object/info/authenticated/'+cfg.mediaBucket+'/'+asset,{headers:{Authorization:'Bearer '+token}});
      if(!info.ok)return reply(400,{ok:false,error:'The uploaded photo could not be found.'});
      const data=await info.json(),mime=data.contentType??data.metadata?.mimetype,size=Number(data.size??data.metadata?.size);
      if(!['image/jpeg','image/png','image/webp'].includes(mime)||!Number.isSafeInteger(size)||size<1||size>2097152)
       return reply(400,{ok:false,error:'Choose a JPEG, PNG or WebP image up to 2 MB.'});
     }
     const r=await call('/auth/v1/user',{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data:{rooted_profile_photo:asset}})});
     if(!r.ok)return reply(503,{ok:false,error:'Photo could not be saved.'});
     const updated=await r.json();
     if(updated.id!==user.id||(updated.user_metadata?.rooted_profile_photo??null)!==asset)return reply(503,{ok:false,error:'Photo update could not be verified.'});
     return reply(200,{ok:true,photo:asset?'/api/admin-records?tab=profile_photo&v='+encodeURIComponent(asset.split('/').pop()):null});
    }
    if(b.action==='update_profile'){
     const token=tokenFrom(req),user=await authorized(token);
     if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     const name=typeof b.name==='string'?b.name.trim():null,bio=typeof b.bio==='string'?b.bio.trim():null;
     if(name===null||name.length<1||name.length>100||bio===null||bio.length>1000||/[\x00-\x1f\x7f]/.test(name)||/[\x00]/.test(bio))
      return reply(400,{ok:false,error:'Enter a display name and a biography of up to 1,000 characters.'});
     const r=await call('/auth/v1/user',{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data:{rooted_display_name:name,rooted_bio:bio}})});
     if(!r.ok)return reply(503,{ok:false,error:'Profile could not be saved.'});
     const updated=await r.json();
     if(updated.id!==user.id||updated.user_metadata?.rooted_display_name!==name||updated.user_metadata?.rooted_bio!==bio)return reply(503,{ok:false,error:'Profile update could not be verified.'});
     return reply(200,{ok:true,profile:{name,bio,email:user.email,role:user.app_metadata.rooted_admin_role}});
    }

    if(b.action==='manage_team'){
     if(!cfg.team)return reply(404,{ok:false});
     const token=tokenFrom(req),user=await authorized(token);
     if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     if(user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Only the owner can manage the team.'});
     const email=typeof b.email==='string'?b.email.trim().toLowerCase():'',title=typeof b.title==='string'?b.title.trim():null,dept=typeof b.department==='string'?b.department.trim():null;
     if(!TEAM_ACTIONS.has(b.change)||email.length>254||!EMAIL.test(email)||title===null||title.length>80||dept===null||dept.length>80)
      return reply(400,{ok:false,error:'Check the email, title, and department.'});
     const r=await rpc('studio_manage_team',token,{p_action:b.change,p_email:email,p_title:title,p_department:dept});
     if(!r.ok)return reply(503,{ok:false,error:'Team change could not be saved.'});
     if(await r.json()!==true)return reply(409,{ok:false,error:'Use a verified Studio editor account first. Owner accounts cannot be changed here.'});
     return reply(200,{ok:true});
    }
    if(b.action==='moderate_member_comment'){
     if(!cfg.client||(env.ROOTED_MEMBER_ENABLED!=='true'||env.ROOTED_MEMBER_PUBLISHING!=='true'))return reply(404,{ok:false});
     const token=tokenFrom(req),user=await authorized(token);
     if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     if(!UUID.test(b.id||'')||!['approved','rejected'].includes(b.decision))return reply(400,{ok:false});
     const r=await rpc('rooted_moderate_comment',token,{p_comment:b.id,p_decision:b.decision});
     if(!r.ok||await r.json()!==true)return reply(409,{ok:false,error:'Comment change could not be saved.'});
     return reply(200,{ok:true});
    }
    if(b.action==='review_member_post'||b.action==='confirm_member_post'){
     if(!cfg.client||(env.ROOTED_MEMBER_ENABLED!=='true'||env.ROOTED_MEMBER_PUBLISHING!=='true'))return reply(404,{ok:false,error:'Member publishing is unavailable.'});
     const token=tokenFrom(req),user=await authorized(token);
     if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     if(user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required.'});
     let name,pars;
     if(b.action==='review_member_post'){
      if(!UUID.test(b.id||'')||!Number.isSafeInteger(b.revision)||b.revision<1||!['publish','withdraw'].includes(b.change)||(b.publishAt!=null&&(typeof b.publishAt!=='string'||!Number.isFinite(Date.parse(b.publishAt)))))return reply(400,{ok:false,error:'Choose a saved post and valid schedule.'});
      name='rooted_member_review';pars={p_post:b.id,p_revision:b.revision,p_action:b.change,p_publish_at:b.publishAt??null};
     }else{
      if(!UUID.test(b.review||'')||b.confirm!==true)return reply(400,{ok:false,error:'Review and confirm before publishing.'});
      name='rooted_member_confirm';pars={p_review:b.review,p_confirm:true};
     }
     const r=await rpc(name,token,pars);
     if(!r.ok){const e=await r.json().catch(()=>({}));return reply(e.code==='40001'?409:e.code==='22023'?422:e.code==='42501'?403:503,{ok:false,error:e.code==='22023'?'Check your publication media, content and schedule.':e.code==='40001'?'The draft or review changed. Open a fresh review.':'Publication could not be confirmed.'});}
     return reply(200,{ok:true,result:await r.json()});
    }
    if(b.action==='review_site_article'||b.action==='confirm_site_article'){
     if(!cfg.client||env.ROOTED_STUDIO_PUBLIC_BLOG!=='true')return reply(404,{ok:false,error:'Public publishing is not enabled.'});
     const token=tokenFrom(req),user=await authorized(token);
     if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     if(user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required.'});
     let name,pars;
     if(b.action==='review_site_article'){
      if(typeof b.id!=='string'||!UUID.test(b.id)||!Number.isSafeInteger(b.revision)||b.revision<1||!['publish','withdraw'].includes(b.change))return reply(400,{ok:false,error:'Choose a saved post.'});
      if(b.publishAt!=null&&(typeof b.publishAt!=='string'||!Number.isFinite(Date.parse(b.publishAt))))return reply(400,{ok:false,error:'Choose a valid publication time.'});
      name='rooted_review_article';pars={p_post:b.id,p_revision:b.revision,p_kind:b.change,p_publish_at:b.publishAt??null};
     }else{
      if(typeof b.review!=='string'||!UUID.test(b.review)||b.confirm!==true)return reply(400,{ok:false,error:'Review and confirm before publishing.'});
      name='rooted_confirm_article';pars={p_review:b.review,p_confirm:true};
     }
     const r=await rpc(name,token,pars);
     if(!r.ok){const err=await r.json().catch(()=>({}));return reply(err.code==='40001'?409:err.code==='22023'?422:503,{ok:false,error:err.code==='22023'?'Use a text post with a built-in cover, remove protected links, and check the schedule.':err.code==='40001'?'The post or review changed. Open a fresh review.':'Public publishing could not be confirmed.'});}
     return reply(200,{ok:true,result:await r.json()});
    }
    if(b.action==='prepare_blog_upload'){
     if(!cfg.mediaBucket)return reply(404,{ok:false,error:'Private media uploads are unavailable here.'});
     const token=tokenFrom(req),user=await authorized(token);if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     if(typeof b.mime!=='string'||!Object.hasOwn(mediaTypes,b.mime)||!Number.isSafeInteger(b.size)||b.size<1||b.size>20971520)return reply(400,{ok:false,error:'Choose a supported file up to 20 MB.'});
     const asset=user.id+'/'+randomUUID()+'.'+mediaTypes[b.mime],path='/object/upload/sign/'+cfg.mediaBucket+'/'+asset;
     const r=await call('/storage/v1'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','x-upsert':'false'},body:'{}'});
     if(!r.ok)return reply(503,{ok:false,error:'Could not prepare a private upload.'});
     const data=await r.json();
     if(typeof data.url!=='string'||!data.url.startsWith(path+'?'))return reply(503,{ok:false,error:'Upload address unavailable.'});
     const url=new URL(cfg.project+'/storage/v1'+data.url);
     if(url.origin!==cfg.project||url.pathname!=='/storage/v1'+path||!url.searchParams.has('token'))return reply(503,{ok:false,error:'Upload address unavailable.'});
     return reply(200,{ok:true,asset,url:url.href});
    }
    if(['update_blog','remove_blog','publish_blog','update_post','remove_post','schedule_blog','cancel_schedule'].includes(b.action)){
     if(!cfg.isolated&&!(cfg.client&&['update_blog','remove_blog'].includes(b.action)))return reply(404,{ok:false,error:'Blog workflow is unavailable here.'});
     const token=tokenFrom(req),user=await authorized(token);if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     if(!['update_blog','remove_blog'].includes(b.action)&&user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required to publish.'});
     if(typeof b.id!=='string'||!UUID.test(b.id)||!Number.isSafeInteger(b.revision)||b.revision<1||b.revision>=2147483647)return reply(400,{ok:false,error:'Invalid draft reference.'});
     let changes={revision:b.revision+1};
     const clock=now(),stamp=new Date(clock).toISOString();
     const existingPost=['update_post','remove_post','cancel_schedule'].includes(b.action)||b.existingPost===true&&['publish_blog','schedule_blog'].includes(b.action);
     const state=(b.action==='cancel_schedule'||b.action==='schedule_blog'&&existingPost)?'gt.'+encodeURIComponent(stamp):existingPost?'not.is.null':'is.null';
     if(b.action==='update_blog'||b.action==='update_post'){
      const input=draftInput({kind:'blog',title:b.title,body:b.body}), layout=normalizeBlogLayout(b.blog_layout);
      if(!input||!layout||!ownBlogAssets(layout,user)) return reply(400,{ok:false,error:'Check the title, content, and media links.'});
      changes={...changes,title:input.title,body:input.body,...(b.blog_layout!==undefined?{blog_layout:layout}:{})};
     }else if(b.action==='remove_blog'||b.action==='remove_post'){
      changes.archived_at=stamp;
      if(existingPost)changes.published_at=null;
     }else if(b.action==='cancel_schedule')changes.published_at=null;
     else if(b.action==='schedule_blog'){
      const date=typeof b.publishAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(b.publishAt)?Date.parse(b.publishAt):NaN;
      if(!Number.isFinite(date)||new Date(date).toISOString()!==b.publishAt||date<=clock||date>clock+366*86400000)return reply(400,{ok:false,error:'Choose a future date within the next year.'});
      changes.published_at=b.publishAt;
     }else changes.published_at=stamp;
     if(['publish_blog','schedule_blog'].includes(b.action)&&b.title!==undefined){
      const input=draftInput({kind:'blog',title:b.title,body:b.body}),layout=normalizeBlogLayout(b.blog_layout);
      if(!input||!layout||!ownBlogAssets(layout,user))return reply(400,{ok:false,error:'Check the title, content, and media links.'});
      changes={...changes,title:input.title,body:input.body,blog_layout:layout};
     }
     const path='/rest/v1/studio_drafts?id=eq.'+b.id+'&author_id=eq.'+user.id+'&kind=eq.blog&revision=eq.'+b.revision+'&archived_at=is.null'+(cfg.isolated?'&published_at='+state:'');
     const r=await call(path,{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(changes)});
     if(!r.ok)return reply(503,{ok:false,error:'The draft change could not be saved. Try again.'});
     const rows=await r.json();
     if(!Array.isArray(rows)||rows.length!==1)return reply(409,{ok:false,error:'This draft changed or is no longer available. Refresh the list and try again.'});
     return reply(200,{ok:true,id:rows[0].id,revision:rows[0].revision});
    }
    if(b.action==='update_video'||b.action==='archive_video'){
     if((!cfg.isolated&&!cfg.client)||env.ROOTED_VIDEO_EDIT_ENABLED!=='true')return reply(404,{ok:false,error:'Video editing is unavailable here.'});
     const token=tokenFrom(req),user=await authorized(token);if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     const archive=b.action==='archive_video',input=archive?null:draftInput({...b,kind:'video'}),layout=archive?null:normalizeVideoDraftLayout(b.blog_layout);
     if(typeof b.id!=='string'||!UUID.test(b.id)||!Number.isSafeInteger(b.revision)||b.revision<1||b.revision>=2147483647||(!archive&&(!input||!layout||!ownBlogAssets(layout,user)||videoDraftAssets(layout).some(a=>!a.startsWith(user.id+'/')))))return reply(400,{ok:false,error:'Invalid video draft.'});
     if(archive&&env.ROOTED_VIDEO_LIFECYCLE_ENABLED!=='true')return reply(404,{ok:false,error:'Video archive is not enabled.'});
     const path='/rest/v1/studio_drafts?id=eq.'+b.id+'&author_id=eq.'+user.id+'&kind=eq.video&revision=eq.'+b.revision+'&archived_at=is.null'+(cfg.isolated?'&published_at=is.null':'');
     const existing=await call(path+'&select=id,media_url',{headers:{Authorization:'Bearer '+token}});
     const current=existing.ok?await existing.json():null;
     if(!Array.isArray(current)||current.length!==1)return reply(409,{ok:false,error:'This draft changed. Open it again before saving.'});
     if(!archive&&((current[0].media_url??null)!==input.media_url||input.media_url&&layout.blocks.length))return reply(422,{ok:false,error:'To change the external media link, save a new video draft.'});
     if(!archive&&env.ROOTED_VIDEO_LIFECYCLE_ENABLED==='true'&&!await verifyVideoAssets(layout,user,token))return reply(422,{ok:false,error:'The private video or cover is unavailable. Choose your own uploaded file.'});
     const changes=archive?{archived_at:new Date(now()).toISOString(),revision:b.revision+1}:{title:input.title,body:input.body,blog_layout:layout,revision:b.revision+1};
     const r=await call(path,{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(changes)});
     if(!r.ok)return reply(503,{ok:false,error:'Video draft could not be saved.'});
     const rows=await r.json();if(!Array.isArray(rows)||rows.length!==1)return reply(409,{ok:false,error:'This draft changed. Open it again before saving.'});
     return reply(200,{ok:true,id:rows[0].id,revision:rows[0].revision});
    }
    if(b.action==='save_draft'){
     const token=tokenFrom(req),user=await authorized(token);if(!user)return reply(401,{ok:false,error:'Sign in required.'});
     const input=draftInput(b);if(!input)return reply(400,{ok:false,error:'Invalid draft.'});
     if(input.kind==='video'&&b.blog_layout?.blocks?.length&&!cfg.isolated&&!cfg.client)return reply(404,{ok:false,error:'Private video uploads are unavailable here.'});
     if((cfg.isolated||cfg.client)&&['blog','video'].includes(input.kind)&&b.blog_layout!==undefined){const layout=input.kind==='video'?normalizeVideoDraftLayout(b.blog_layout):normalizeBlogLayout(b.blog_layout);if(!layout||!ownBlogAssets(layout,user)||(input.kind==='video'&&(videoDraftAssets(layout).some(a=>!a.startsWith(user.id+'/'))||input.media_url&&layout.blocks.length)))return reply(400,{ok:false,error:'Check your content blocks and media links.'});if(input.kind==='video'&&env.ROOTED_VIDEO_LIFECYCLE_ENABLED==='true'&&!await verifyVideoAssets(layout,user,token))return reply(422,{ok:false,error:'The private video or cover is unavailable. Choose your own uploaded file.'});input.blog_layout=layout;}
     const resumable=input.kind==='video'&&(cfg.isolated||cfg.client)&&env.ROOTED_VIDEO_EDIT_ENABLED==='true'&&env.ROOTED_VIDEO_LIFECYCLE_ENABLED==='true';
     if(resumable){
      if(!UUID.test(b.id||''))return reply(400,{ok:false,error:'A unique video draft reference is required.'});
      input.id=b.id;
     }
     const r=await call('/rest/v1/studio_drafts',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(input)});
     if(resumable&&r.status===409){
      const retry=await call('/rest/v1/studio_drafts?select=id,title,body,media_url,blog_layout,revision&id=eq.'+b.id+'&author_id=eq.'+user.id+'&kind=eq.video&archived_at=is.null'+(cfg.isolated?'&published_at=is.null':''),{headers:{Authorization:'Bearer '+token}});
      const found=retry.ok?await retry.json():null;
      const row=Array.isArray(found)&&found.length===1?found[0]:null;
      const canonical=v=>JSON.stringify(v,function(k,x){return x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x;});
      if(row&&row.revision===1&&row.title===input.title&&row.body===input.body&&(row.media_url??null)===input.media_url&&canonical(row.blog_layout)===canonical(input.blog_layout))return reply(200,{ok:true,draft:row,recovered:true});
      return reply(409,{ok:false,error:'This draft reference already exists with different content. Refresh before saving again.'});
     }
     if(!r.ok)return reply(503,{ok:false,error:'Draft was not saved.'});
     const rows=await r.json();if(!Array.isArray(rows)||rows.length!==1)return reply(503,{ok:false,error:'Draft receipt unavailable.'});
     return reply(201,{ok:true,draft:rows[0]});
    }

    if(b.action==='request_recovery'||b.action==='set_owner_password'){
     // An independently approved HTTPS callback and owner mailbox are required.
     const origin=env.ROOTED_ADMIN_AUTH_ORIGIN;
     const ownerEmail=(cfg.isolated?env.ROOTED_PREVIEW_OWNER_EMAIL:env.ROOTED_ADMIN_OWNER_EMAIL)?.trim().toLowerCase();
     if(env.ROOTED_ADMIN_ACCOUNT_SETUP!=='true'||!ownerEmail||
        !/^https:\/\/[a-z0-9.-]+$/i.test(origin||'')||origin!==req.headers.origin)
       return reply(503,{ok:false,error:'Account setup is not available here.'});
     if(b.action==='request_recovery'){
      if(typeof b.email!=='string'||b.email.length>254||!b.email.trim())return reply(400,{ok:false,error:'Enter your email address.'});
      if(b.email.trim().toLowerCase()===ownerEmail){
       // Do not disclose account existence, delivery status or provider errors.
       try{await call('/auth/v1/recover?redirect_to='+encodeURIComponent(origin+'/admin/'),{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:ownerEmail})});}catch{}
      }
      return reply(200,{ok:true});
     }
     if(!['invite','recovery'].includes(b.flow)||typeof b.code!=='string'||!/^[A-Za-z0-9_-]{32,256}$/.test(b.code)||
        typeof b.password!=='string'||b.password.length<12||Buffer.byteLength(b.password,'utf8')>72)
      return reply(400,{ok:false,error:'Check the link and use a password of at least 12 characters and at most 72 bytes.'});
     const invalid=()=>reply(400,{ok:false,error:'This link could not be used. Request a new reset link or ask for a fresh invitation.'});
     const verified=await call('/auth/v1/verify',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({type:b.flow,token_hash:b.code})});
     if(!verified.ok)return invalid();
     const token=(await verified.json()).access_token;
     if(typeof token!=='string'||token.length>=3800||!jwt.test(token))return invalid();
     const bearer={Authorization:'Bearer '+token};
     try{
      const user=await authorized(token);
      if(user?.app_metadata?.rooted_admin_role!=='owner'||user.email?.trim().toLowerCase()!==ownerEmail)return invalid();
      const updated=await call('/auth/v1/user',{method:'PUT',headers:{...bearer,'Content-Type':'application/json'},
        body:JSON.stringify({password:b.password})});
      if(!updated.ok)return invalid();
      res.setHeader('Set-Cookie',cookie('',0));
      return reply(200,{ok:true});
     }finally{
      // No access or refresh token is returned to the browser.
      try{await call('/auth/v1/logout?scope=local',{method:'POST',headers:bearer});}catch{}
     }
    }
    if(b.action!=='login'||typeof b.email!=='string'||typeof b.password!=='string'||b.email.length>254||b.password.length>256||!b.password)return reply(400,{ok:false});
    const r=await call('/auth/v1/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:b.email.trim(),password:b.password})});
    if(!r.ok)return reply(r.status===429?429:401,{ok:false,error:'Unable to sign in.'});
    const auth=await r.json(),token=auth.access_token;
    if(typeof token!=='string'||token.length>=3800||!jwt.test(token)||!await authorized(token)||!Number.isFinite(auth.expires_in)||auth.expires_in<1)return reply(403,{ok:false,error:'Unable to sign in.'});
    res.setHeader('Set-Cookie',cookie(token,Math.min(cfg.isolated?3600:900,Math.floor(auth.expires_in))));
    return reply(200,{ok:true});
   }
   if(req.method!=='GET'){res.setHeader('Allow','GET, POST');return reply(405,{ok:false});}
   const token=tokenFrom(req),user=await authorized(token);
   if(!user)return reply(401,{ok:false,error:'Sign in required.'});
   const tab=req.query?.tab;
   if(tab==='social_drafts'){
    if(!socialDrafts)return reply(404,{ok:false});
    if(user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required.'});
    const r=await call('/rest/v1/'+socialRows+'&owner_id=eq.'+user.id+'&archived_at=is.null&order=updated_at.desc,id.desc&limit=100',{headers:{Authorization:'Bearer '+token}});
    const rows=r.ok?await r.json():null;
    return Array.isArray(rows)?reply(200,{ok:true,rows}):reply(503,{ok:false,error:'Private social drafts unavailable.'});
   }
   if(tab==='social_status'){if(!cfg.isolated&&!cfg.client)return reply(404,{ok:false});return await handleSocial({action:'social_status',req,res,env,user,token,call,request,now});}
   const photoAsset=user.user_metadata?.rooted_profile_photo;
   const validPhoto=typeof photoAsset==='string'&&blogAssetPattern.test(photoAsset)&&photoAsset.startsWith(user.id+'/')&&/\.(jpg|png|webp)$/i.test(photoAsset);
   if(tab==='profile_photo'){
    if(!cfg.mediaBucket||!validPhoto)return reply(404,{ok:false});
    const path='/object/sign/'+cfg.mediaBucket+'/'+photoAsset;
    const r=await call('/storage/v1'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:60})});
    if(!r.ok)return reply(404,{ok:false});
    const data=await r.json(),sign=data.signedURL??data.signedUrl;
    if(typeof sign!=='string'||!sign.startsWith(path+'?'))return reply(404,{ok:false});
    const url=new URL(cfg.project+'/storage/v1'+sign);
    if(url.origin!==cfg.project||url.pathname!=='/storage/v1'+path||!url.searchParams.has('token'))return reply(404,{ok:false});
    res.setHeader('Location',url.href);res.setHeader('Referrer-Policy','no-referrer');res.status(302);return res.end();
   }
   if(tab==='profile')return reply(200,{ok:true,profile:{name:typeof user.user_metadata?.rooted_display_name==='string'?user.user_metadata.rooted_display_name:'',bio:typeof user.user_metadata?.rooted_bio==='string'?user.user_metadata.rooted_bio:'',photo:validPhoto?'/api/admin-records?tab=profile_photo&v='+encodeURIComponent(photoAsset.split('/').pop()):null,email:user.email,role:user.app_metadata.rooted_admin_role}});
   if(tab==='session')return reply(200,{ok:true,role:user.app_metadata.rooted_admin_role,socialDrafts,videoEdit:(cfg.client||cfg.isolated)&&env.ROOTED_VIDEO_EDIT_ENABLED==='true',videoLifecycle:(cfg.client||cfg.isolated)&&env.ROOTED_VIDEO_EDIT_ENABLED==='true'&&env.ROOTED_VIDEO_LIFECYCLE_ENABLED==='true',scope:cfg.isolated?'test':cfg.client?'client':'admin-preview',team:cfg.team,publicBlog:cfg.client&&env.ROOTED_STUDIO_PUBLIC_BLOG==='true',memberPublishing:cfg.client&&(env.ROOTED_MEMBER_ENABLED==='true'&&env.ROOTED_MEMBER_PUBLISHING==='true'),memberDelivery:cfg.client&&(env.ROOTED_MEMBER_ENABLED==='true'&&env.ROOTED_MEMBER_PUBLISHING==='true')&&env.ROOTED_MEMBER_EMAIL_ENABLED==='true'});
   if(tab==='member_publications'||tab==='member_comments'){
    if(!cfg.client||(env.ROOTED_MEMBER_ENABLED!=='true'||env.ROOTED_MEMBER_PUBLISHING!=='true'))return reply(404,{ok:false});
    if(tab==='member_publications'&&user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required.'});
    const r=await rpc(tab==='member_publications'?'rooted_member_owner_posts':'rooted_comment_queue',token);
    const rows=r.ok?await r.json():null;
    return Array.isArray(rows)?reply(200,{ok:true,rows}):reply(503,{ok:false,error:'Member records unavailable.'});
   }
   if(tab==='site_publications'){
    if(!cfg.client||env.ROOTED_STUDIO_PUBLIC_BLOG!=='true')return reply(404,{ok:false});
    if(user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required.'});
    const r=await rpc('rooted_owner_publications',token);
    const rows=r.ok?await r.json():null;
    return Array.isArray(rows)?reply(200,{ok:true,rows}):reply(503,{ok:false,error:'Publications unavailable.'});
   }
   if(tab==='team'){
    if(!cfg.team)return reply(404,{ok:false});
    if(user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Only the owner can see the team.'});
    const r=await rpc('studio_team_roster',token);
    if(!r.ok)return reply(503,{ok:false,error:'Team roster unavailable.'});
    const rows=await r.json();return Array.isArray(rows)?reply(200,{ok:true,rows}):reply(503,{ok:false});
   }
   if(tab==='blog_media'){
    if(!cfg.mediaBucket||typeof req.query?.asset!=='string'||!blogAssetPattern.test(req.query.asset))return reply(404,{ok:false});
    if(!req.query.asset.startsWith(user.id+'/'))return reply(404,{ok:false});
    const path='/object/sign/'+cfg.mediaBucket+'/'+req.query.asset;
    const r=await call('/storage/v1'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:60})});
    if(!r.ok)return reply(404,{ok:false});
    const data=await r.json(),sign=data.signedURL??data.signedUrl;
    if(typeof sign!=='string'||!sign.startsWith(path+'?'))return reply(404,{ok:false});
    const url=new URL(cfg.project+'/storage/v1'+sign);
    if(url.origin!==cfg.project||url.pathname!=='/storage/v1'+path||!url.searchParams.has('token'))return reply(404,{ok:false});
    if(req.query?.download==='1')url.searchParams.set('download','rooted-share.'+req.query.asset.split('.').at(-1).toLowerCase());
    res.setHeader('Location',url.href);res.setHeader('Referrer-Policy','no-referrer');
    res.status(302);return res.end();
   }
   if(tab==='published_preview_site'){
    if(!cfg.isolated)return reply(404,{ok:false});
    const r=await call('/rest/v1/studio_blog_preview_posts?select=id,title,body,blog_layout,published_at&published_at=lte.'+encodeURIComponent(new Date(now()).toISOString())+'&order=published_at.desc,id.desc&limit=50',{headers:{Authorization:'Bearer '+token}});
    if(!r.ok)return reply(503,{ok:false,error:'Preview blog unavailable.'});
    const rows=await r.json();
    return Array.isArray(rows)?reply(200,{ok:true,rows}):reply(503,{ok:false});
   }
   if(tab==='preview_blog'){
    if(!cfg.isolated)return reply(404,{ok:false});
    const r=await call('/rest/v1/studio_drafts?select=id,title,body,revision,blog_layout,published_at&kind=eq.blog&published_at=not.is.null&archived_at=is.null&author_id=eq.'+user.id+'&order=published_at.desc,id.desc&limit=50',{headers:{Authorization:'Bearer '+token}});
    if(!r.ok)return reply(503,{ok:false,error:'Test posts unavailable.'});
    const rows=await r.json();return Array.isArray(rows)?reply(200,{ok:true,rows}):reply(503,{ok:false});
   }
   if(tab==='drafts'){
    const kind=req.query?.kind;if(!KINDS.has(kind))return reply(400,{ok:false});
    const lifecycle=(cfg.isolated||cfg.client)&&['blog','video'].includes(kind),memberDraft=cfg.client&&(env.ROOTED_MEMBER_ENABLED==='true'&&env.ROOTED_MEMBER_PUBLISHING==='true')&&['blog','video','podcast'].includes(kind);
    const r=await call('/rest/v1/studio_drafts?select=id,kind,title,body,media_url,created_at'+(lifecycle||memberDraft?',revision,blog_layout':'')+'&kind=eq.'+kind+(kind==='video'?'&author_id=eq.'+user.id:'')+(lifecycle||memberDraft?'&archived_at=is.null'+(cfg.isolated?'&published_at=is.null':''):'')+'&order=created_at.desc,id.desc&limit=50',{headers:{Authorization:'Bearer '+token}});
    if(!r.ok)return reply(503,{ok:false,error:'Drafts unavailable.'});
    const rows=await r.json();return Array.isArray(rows)?reply(200,{ok:true,rows}):reply(503,{ok:false});
   }
   if(user.app_metadata.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required.'});
   if(typeof tab!=='string'||!Object.hasOwn(TABS,tab))return reply(400,{ok:false});
   const offset=Number(req.query?.offset??0);
   if(!Number.isSafeInteger(offset)||offset<0||offset>10000||offset%50!==0)return reply(400,{ok:false});
   const countOnly=req.query?.count==='1';
   const select=countOnly?TABS[tab].split('?')[0]+'?select=id':TABS[tab];
   const r=await call('/rest/v1/'+select+'&order=created_at.desc,id.desc&limit='+(countOnly?1:50)+'&offset='+offset,{headers:{Authorization:'Bearer '+token,Prefer:'count=exact'}});
   if(!r.ok)return reply(503,{ok:false,error:'Records unavailable.'});
   const rows=await r.json();if(!Array.isArray(rows)||rows.length>50)return reply(503,{ok:false});
   const total=Number(r.headers.get('content-range')?.split('/').pop());
   return reply(200,{ok:true,rows:countOnly?[]:rows,total:Number.isSafeInteger(total)&&total>=0?total:null,offset});
  }catch{return reply(503,{ok:false,error:'Studio temporarily unavailable.'});}
 };
}
export default createHandler();
