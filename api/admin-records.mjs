// Read-only Creator Studio. No service-role credential is used.
const PROJECT='https://lnrmepkyvhxordxmaohp.supabase.co';
const COOKIE='__Host-rooted-studio';
const TABS={
 Meetings:'appointments?select=id,name,email,purpose,requested_date,requested_time,timezone,status,created_at',
 Messages:'contact_messages?select=id,name,email,message,status,created_at',
 Subscribers:'subscribers?select=id,email,status,consent_at,created_at'
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jwt=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const cookie=(value,age)=>COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
function getConfig(env){
 const key=env.ROOTED_ADMIN_PUBLISHABLE_KEY;
 const ids=(env.ROOTED_ADMIN_USER_IDS||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(env.ROOTED_ADMIN_ENABLED!=='true'||env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!=='dev/admin-dashboard-v1'||env.SUPABASE_URL?.replace(/\/$/,'')!==PROJECT||!key?.startsWith('sb_publishable_')||!ids.length||!ids.every(id=>UUID.test(id)))return null;
 return {key,ids};
}
function allowed(user,cfg){return !!(user&&cfg.ids.includes(user.id)&&user.email_confirmed_at&&!user.is_anonymous&&['owner','support'].includes(user.app_metadata?.rooted_admin_role));}
function tokenFrom(req){const cookies=(req.headers.cookie||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+'='));if(cookies.length!==1)return null;const token=cookies[0].slice(COOKIE.length+1);return token.length<3800&&jwt.test(token)?token:null;}
function sameOrigin(req){return typeof req.headers.host==='string'&&req.headers.origin==='https://'+req.headers.host&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin');}
function jsonBody(req){try{const b=typeof req.body==='string'?JSON.parse(req.body):req.body;return b&&typeof b==='object'&&!Array.isArray(b)&&Buffer.byteLength(JSON.stringify(b))<=4096?b:null;}catch{return null;}}
export function createHandler({env=process.env,request=fetch}={}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  const reply=(status,body)=>res.status(status).json(body);
  const cfg=getConfig(env);if(!cfg)return reply(503,{ok:false,error:'Studio access is not enabled.'});
  const call=(path,options={})=>request(PROJECT+path,{...options,headers:{apikey:cfg.key,...options.headers},redirect:'error',signal:AbortSignal.timeout(6000)});
  const userFor=async token=>{if(!token)return null;const r=await call('/auth/v1/user',{headers:{Authorization:'Bearer '+token}});return r.ok?await r.json():null;};
  try{
   if(req.method==='POST'){
    if(!sameOrigin(req))return reply(403,{ok:false});
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(415,{ok:false});
    const b=jsonBody(req);if(!b)return reply(400,{ok:false});
    if(b.action==='logout'){
     const token=tokenFrom(req);res.setHeader('Set-Cookie',cookie('',0));
     if(token){try{await call('/auth/v1/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+token}});}catch{}}
     return reply(200,{ok:true});
    }
    if(b.action!=='login'||typeof b.email!=='string'||typeof b.password!=='string'||b.email.length>254||b.password.length>256||!b.password)return reply(400,{ok:false});
    const r=await call('/auth/v1/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:b.email.trim(),password:b.password})});
    if(!r.ok)return reply(r.status===429?429:401,{ok:false,error:'Unable to sign in.'});
    const auth=await r.json(),token=auth.access_token;
    if(typeof token!=='string'||token.length>=3800||!jwt.test(token)||!allowed(await userFor(token),cfg)||!Number.isFinite(auth.expires_in)||auth.expires_in<1)return reply(403,{ok:false,error:'Unable to sign in.'});
    res.setHeader('Set-Cookie',cookie(token,Math.min(900,Math.floor(auth.expires_in))));
    return reply(200,{ok:true});
   }
   if(req.method!=='GET'){res.setHeader('Allow','GET, POST');return reply(405,{ok:false});}
   const token=tokenFrom(req),user=await userFor(token);
   if(!allowed(user,cfg))return reply(401,{ok:false,error:'Sign in required.'});
   const tab=req.query?.tab;
   if(tab==='session')return reply(200,{ok:true,role:user.app_metadata.rooted_admin_role});
   if(typeof tab!=='string'||!Object.hasOwn(TABS,tab))return reply(400,{ok:false});
   const offset=Number(req.query?.offset??0);
   if(!Number.isSafeInteger(offset)||offset<0||offset>10000||offset%50!==0)return reply(400,{ok:false});
   const r=await call('/rest/v1/'+TABS[tab]+'&order=created_at.desc,id.desc&limit=50&offset='+offset,{headers:{Authorization:'Bearer '+token,Prefer:'count=exact'}});
   if(!r.ok)return reply(503,{ok:false,error:'Records unavailable.'});
   const rows=await r.json();if(!Array.isArray(rows)||rows.length>50)return reply(503,{ok:false});
   const total=Number(r.headers.get('content-range')?.split('/').pop());
   return reply(200,{ok:true,rows,total:Number.isSafeInteger(total)&&total>=0?total:null,offset});
  }catch{return reply(503,{ok:false,error:'Studio temporarily unavailable.'});}
 };
}
export default createHandler();
