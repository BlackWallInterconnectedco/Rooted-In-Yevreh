import { createHmac } from 'node:crypto';
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PURPOSE=new Set(['Podcast guest interview','Collaboration','Speaking engagement','General discussion']);
const clean=(v,n)=>typeof v==='string'&&v.length<=n&&!v.includes('\0')?v.trim():'';
function parse(b,now=new Date()){
  if(!b||typeof b!=='object'||Array.isArray(b)||b._gotcha||!UUID.test(b.submission_id||''))return null;
  const email=clean(b.email,254).toLowerCase();
  if(!EMAIL.test(email))return null;
  if(b.form_type==='contact'){
    const name=clean(b.name,100),message=clean(b.message,2800);
    if(!name||/[\r\n]/.test(name)||!message)return null;
    return {table:'contact_messages',conflict:'request_id',data:{request_id:b.submission_id,email,name,message}};
  }
  if(b.form_type==='subscribe'&&b.updates_consent==='yes')return {table:'subscribers',conflict:'email',data:{email}};
  if(b.form_type==='meeting'){
    const purpose=clean(b.purpose,60),date=clean(b.preferred_date,10),time=clean(b.preferred_time,5),zone=clean(b.time_zone,100);
    if(!PURPOSE.has(purpose)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!zone)return null;
    try{
      const d=new Date(date+'T00:00:00Z');
      if(d.toISOString().slice(0,10)!==date)return null;
      const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
      if(date<[parts.year,parts.month,parts.day].join('-')||d.getTime()>now.getTime()+366*86400000)return null;
    }catch{return null;}
    return {table:'appointments',conflict:'request_id',data:{request_id:b.submission_id,email,purpose,requested_date:date,requested_time:time,timezone:zone}};
  }
  return null;
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const reply=(status,data)=>res.status(status).json(data);
  if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(405,{ok:false});}
  const {SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:canonicalKey,SUPABASE_service_role_key:existingKey,VERCEL_ENV:env,VERCEL_GIT_COMMIT_REF:branch,ROOTED_FORMS_ENABLED:enabled,FORM_RATE_LIMIT_SECRET:rateSecret}=process.env;
  const key=canonicalKey||existingKey;
  // Preview only. Never enable this development handler in production.
  if(env!=='preview'||(branch&&branch!=='dev/creator-database-preview')||enabled==='false'||url?.replace(/\/$/,'')!=='https://lnrmepkyvhxordxmaohp.supabase.co'||!key||!(/^sb_secret_/.test(key)||/^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)))return reply(503,{ok:false});
  const host=req.headers.host,origin=req.headers.origin;
  if(!host||origin!=='https://'+host||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return reply(403,{ok:false});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return reply(415,{ok:false});
  if(Number(req.headers['content-length'])>12000)return reply(413,{ok:false});
  let b;
  try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||Buffer.byteLength(JSON.stringify(b))>10000)return reply(400,{ok:false});}catch{return reply(400,{ok:false});}
  const input=parse(b);if(!input)return reply(400,{ok:false});
  const ip=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  // Domain-separated key derivation avoids needing another secret when using the existing server credential.
  const quotaKey=rateSecret||createHmac('sha256',key).update('rooted:forms:rate-limit:v1').digest();
  const bucket=createHmac('sha256',quotaKey).update(ip).digest('hex');
  const headers={apikey:key,'Content-Type':'application/json'};
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  const base=url.replace(/\/$/,'')+'/rest/v1/';
  try{
    const quota=await fetch(base+'rpc/consume_form_quota',{method:'POST',headers,body:JSON.stringify({p_bucket:bucket}),signal:AbortSignal.timeout(4500)});
    if(!quota.ok)return reply(503,{ok:false});
    if(await quota.json()!==true)return reply(429,{ok:false});
    const stored=await fetch(base+input.table+'?on_conflict='+input.conflict,{method:'POST',headers:{...headers,Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(input.data),signal:AbortSignal.timeout(4500)});
    if(!stored.ok)return reply(503,{ok:false});
    return reply(200,{ok:true,emailSent:false});
  }catch{return reply(503,{ok:false});}
}
export {parse};
