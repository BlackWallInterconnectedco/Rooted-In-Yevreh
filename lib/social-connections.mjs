import {handleMetaPublishing} from './meta-publishing.mjs';
import {createCipheriv,createDecipheriv,randomBytes,createHash,timingSafeEqual} from 'node:crypto';

export const providers=Object.freeze(['facebook','instagram']);
const names={facebook:'FACEBOOK',instagram:'INSTAGRAM'};
const cookieName='__Host-rooted-social-state', age=600;
const b64=b=>b.toString('base64url');
const nonce=()=>b64(randomBytes(32));
function keyFor(env){const raw=env.ROOTED_SOCIAL_VAULT_KEY;if(!/^[0-9a-f]{64}$/i.test(raw||''))return null;return Buffer.from(raw,'hex');}
export function seal(value,key,aad){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(aad));const body=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);return [b64(iv),b64(cipher.getAuthTag()),b64(body)].join('.');}
export function unseal(value,key,aad){try{const [i,t,b,...extra]=value.split('.');if(extra.length||!i||!t||!b)return null;const cipher=createDecipheriv('aes-256-gcm',key,Buffer.from(i,'base64url'));cipher.setAAD(Buffer.from(aad));cipher.setAuthTag(Buffer.from(t,'base64url'));return JSON.parse(Buffer.concat([cipher.update(Buffer.from(b,'base64url')),cipher.final()]));}catch{return null;}}
function config(env,host,id){
 if(env.ROOTED_SOCIAL_CONNECTIONS_ENABLED!=='true'||!keyFor(env)||!providers.includes(id)||env.ROOTED_SOCIAL_ORIGIN!=='https://'+host)return null;
 const p='ROOTED_'+names[id]+'_',client=env[p+'CLIENT_ID'],secret=env[p+'CLIENT_SECRET'],expected=env[p+'ACCOUNT_ID'];
 if(!/^\d{1,30}$/.test(client||'')||!secret||secret.length>2048||!/^\d{1,30}$/.test(expected||''))return null;
 const v=env.ROOTED_META_GRAPH_VERSION;
 if(!/^v\d{1,2}\.0$/.test(v||''))return null;
 const registry={
  facebook:{auth:'https://www.facebook.com/'+v+'/dialog/oauth',token:'https://graph.facebook.com/'+v+'/oauth/access_token',scope:'pages_show_list,pages_read_engagement,pages_manage_posts'},
  instagram:{auth:'https://www.instagram.com/oauth/authorize',token:'https://api.instagram.com/oauth/access_token',scope:'instagram_business_basic,instagram_business_content_publish',extra:{enable_fb_login:'false',force_reauth:'true'}}
 };
 return {...registry[id],id,client,secret,expected,v,redirect:env.ROOTED_SOCIAL_ORIGIN+'/admin/social-return.html'};
}
const stateCookie=(value,seconds)=>cookieName+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+seconds;
function stateValue(req){const values=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName+'='));return values.length===1&&values[0].length<=3800?values[0].slice(cookieName.length+1):'';}
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&a.length<200&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const safeName=s=>String(s||'').slice(0,160);
const bearer=token=>({Authorization:'Bearer '+token});
async function data(request,url,options={}){
 const r=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json',...options.headers}});
 if(!r.ok)throw Error('The platform rejected the authorization or account verification.');
 const result=await r.json();if((result.error&&result.error.code!=='ok')||result.errors)throw Error('The platform did not grant the requested access.');return result;
}
async function verifyIdentity(request,p,t){
 const read=url=>data(request,url,{headers:bearer(t.access_token)});
 if(p.id==='facebook'){
  // Require the specifically configured Page. Never auto-select another managed Page.
  const grants=await read('https://graph.facebook.com/'+p.v+'/me/permissions');
  if(!p.scope.split(',').every(g=>grants.data?.some(x=>x.permission===g&&x.status==='granted')))throw Error('Required Facebook Page permissions were not granted.');
  const pages=await read('https://graph.facebook.com/'+p.v+'/me/accounts?fields=id,name,access_token,tasks&limit=100');
  const match=pages.data?.find(x=>x.id===p.expected);if(!match?.access_token||!match.tasks?.some(t=>['CREATE_CONTENT','PROFILE_PLUS_CREATE_CONTENT'].includes(t)))throw Error('The configured Facebook Page was not authorized for content creation.');
  return {account:match.id,label:match.name,token:{...t,access_token:match.access_token,refresh_token:null}};
 }
 if(p.id==='instagram'){const raw=await read('https://graph.instagram.com/'+p.v+'/me?fields=user_id,username,account_type');const x=Array.isArray(raw.data)&&raw.data.length===1?raw.data[0]:raw;if(!['business','media_creator','creator'].includes(String(x.account_type).toLowerCase()))throw Error('Instagram must be a professional account.');return {account:String(x.user_id??''),label:x.username,token:t};}
 throw Error('Unsupported platform.');
}
const path='/rest/v1/rooted_social_connections';
function publicRow(row,clock){return {provider:row.provider,account:row.account_id,label:row.account_label,expiresAt:row.expires_at,state:Date.parse(row.expires_at)<=clock?'expired':'authorized',verifiedAt:row.verified_at};}
export async function handleSocial({action,body,req,res,env,user,token,call,request,now=Date.now}){
 const reply=(n,b)=>res.status(n).json(b);
 if(user.app_metadata?.rooted_admin_role!=='owner')return reply(403,{ok:false,error:'Owner access required.'});
 const host=req.headers.host,clock=now(),key=keyFor(env),p=config(env,host,body?.provider),auth=bearer(token);
 if(action.startsWith('social_publish_'))return handleMetaPublishing({action,body,req,res,env,user,token,call,request,now,config,key,seal,unseal});
 if(action==='social_status'){
  const available=providers.map(provider=>({provider,configured:!!config(env,host,provider),state:'not_connected'}));
  if(!available.some(x=>x.configured))return reply(200,{ok:true,accounts:available,publishing:false});
  const r=await call(path+'?select=provider,account_id,account_label,expires_at,verified_at&owner_id=eq.'+user.id,{headers:auth});
  if(!r.ok)return reply(503,{ok:false,error:'Account vault unavailable. Connections remain disabled.'});
  const rows=await r.json();return reply(200,{ok:true,publishing:env.ROOTED_SOCIAL_PUBLISH_ENABLED==='true',accounts:available.map(a=>{const x=rows.find(r=>r.provider===a.provider);return x&&a.configured&&x.account_id===config(env,host,a.provider)?.expected?{...a,...publicRow(x,clock)}:a;})});
 }
 if(action==='social_disconnect'){
  if(!providers.includes(body?.provider)||!key||env.ROOTED_SOCIAL_CONNECTIONS_ENABLED!=='true'||env.ROOTED_SOCIAL_ORIGIN!=='https://'+host)return reply(400,{ok:false,error:'Invalid connection.'});
  const r=await call(path+'?owner_id=eq.'+user.id+'&provider=eq.'+body.provider,{method:'DELETE',headers:auth});
  return r.ok?reply(200,{ok:true}):reply(503,{ok:false,error:'Could not remove the local connection.'});
 }
 if(action==='social_begin'){
  if(!p)return reply(409,{ok:false,error:'Developer application, approved account ID and secure vault setup are required.'});
  const state=nonce(),verifier=nonce(),record={state,verifier,owner:user.id,provider:p.id,expires:clock+age*1000};
  res.setHeader('Set-Cookie',stateCookie(seal(record,key,'oauth|'+host),age));
  const url=new URL(p.auth);url.search=new URLSearchParams({[p.clientKey||'client_id']:p.client,redirect_uri:p.redirect,response_type:'code',scope:p.scope,state,...p.extra,...(p.pkce?{code_challenge:b64(createHash('sha256').update(verifier).digest()),code_challenge_method:'S256'}:{})});
  return reply(200,{ok:true,url:url.href});
 }
 if(action==='social_finish'){
  const state=key?unseal(stateValue(req),key,'oauth|'+host):null;
  res.setHeader('Set-Cookie',stateCookie('',0));
  if(!state||state.owner!==user.id||state.expires<=clock||!same(state.state,body?.state))return reply(403,{ok:false,error:'Authorization expired or did not match this owner. Start again.'});
  const provider=config(env,host,state.provider);
  if(!provider||typeof body.code!=='string'||!body.code||body.code.length>4096)return reply(400,{ok:false,error:'Authorization was canceled or invalid.'});
  try{
   const form=new URLSearchParams({client_id:provider.client,client_secret:provider.secret,code:body.code,redirect_uri:provider.redirect});
   let short;
   if(provider.id==='facebook'){
    const u=new URL(provider.token);u.search=form;short=await data(request,u.href);
   }else{
    form.set('grant_type','authorization_code');
    const fields=new FormData();for(const [k,v] of form)fields.append(k,v);
    const initial=await data(request,provider.token,{method:'POST',body:fields});
    short=Array.isArray(initial.data)&&initial.data.length===1?initial.data[0]:initial;
    const granted=Array.isArray(short.permissions)?short.permissions:String(short.permissions||short.scope||'').split(/[ ,]+/);
    if(!provider.scope.split(',').every(s=>granted.includes(s)))throw Error('Instagram publishing permissions were not granted.');
   }
   if(typeof short.access_token!=='string'||!short.access_token||short.access_token.length>12000)throw Error('No authorized token returned.');
   const longURL=new URL(provider.id==='facebook'?provider.token:'https://graph.instagram.com/access_token');
   longURL.search=new URLSearchParams(provider.id==='facebook'?{grant_type:'fb_exchange_token',client_id:provider.client,client_secret:provider.secret,fb_exchange_token:short.access_token}:{grant_type:'ig_exchange_token',client_secret:provider.secret,access_token:short.access_token});
   const t=await data(request,longURL.href);
   if(typeof t.access_token!=='string'||!t.access_token||t.access_token.length>12000)throw Error('Long-lived authorization unavailable.');
   t.scope=provider.scope; // Instagram checked explicitly above; Facebook permissions are checked below.
   const account=await verifyIdentity(request,provider,t);if(account.account!==provider.expected||!account.label)throw Error('The authorized account does not match the configured Rooted account.');
   const lifetime=Number(t.expires_in);if(!Number.isFinite(lifetime)||lifetime<=0)throw Error('The provider did not return an identifiable token expiration.');
   const expires=new Date(clock+Math.min(lifetime,60*60*24*90)*1000).toISOString(),aad='vault|'+host+'|'+user.id+'|'+provider.id+'|'+account.account;
   const row={owner_id:user.id,provider:provider.id,account_id:account.account,account_label:safeName(account.label),expires_at:expires,verified_at:new Date(clock).toISOString(),sealed_token:seal({access_token:account.token.access_token,refresh_token:account.token.refresh_token||null,scope:typeof t.scope==='string'?t.scope:null},key,aad)};
   const r=await call(path+'?on_conflict=owner_id,provider',{method:'POST',headers:{...auth,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row)});
   if(!r.ok)return reply(503,{ok:false,error:'Authorization was not saved: secure account vault unavailable.'});
   return reply(200,{ok:true,account:publicRow(row,clock),publishing:false});
  }catch{return reply(422,{ok:false,error:'The platform authorization or account verification did not complete. Verify the approved application, expected account and permissions, then reconnect.'});}
 }
 return reply(404,{ok:false});
}
