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

const OWNER='yolandaharvey@rootedinyevreh.com';
const FROM='Rooted in Yevreh <forms@rootedinyevreh.com>';
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COPY={
 contact:{label:'Contact message',title:'Thank you for reaching out',body:'Your message has been received. Our team will review it and respond as soon as possible.'},
 meeting:{label:'Meeting request',title:'Your meeting request is received',body:'Thank you for your interest in connecting. Your requested date and time are preferences only; your meeting is not booked until we confirm it separately.'},
 subscribe:{label:'Subscription request',title:'Welcome to the journey',body:'Thank you for requesting Rooted in Yevreh email updates. We look forward to growing together. This message acknowledges your request.'}
};
function brandedEmail(title,body,details=[]){
 const rows=details.map(([k,v])=>'<tr><td style="padding:9px 12px;color:#e5c577;font-weight:bold;vertical-align:top">'+escapeHtml(k)+'</td><td style="padding:9px 12px;color:#f7f5ef;white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(v)+'</td></tr>').join('');
 return '<!doctype html><html lang="en"><body style="margin:0;background:#07132e;font-family:Arial,sans-serif;color:#f7f5ef"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#07132e"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#102449;border:1px solid #b99b55;border-radius:16px"><tr><td align="center" style="padding:32px 24px 24px;border-bottom:1px solid #b99b55;background:#07132e"><div style="font:28px Georgia,serif;color:#e5c577">Rooted in Yevreh</div><div style="font:italic 17px Georgia,serif;color:#e5c577;margin-top:10px">He Will Create</div></td></tr><tr><td style="padding:30px 24px"><h1 style="font:26px Georgia,serif;color:#e5c577;margin:0 0 16px">'+escapeHtml(title)+'</h1><p style="line-height:1.7;margin:0 0 20px;color:#f7f5ef">'+escapeHtml(body)+'</p>'+(rows?'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#07132e;border:1px solid #75643e;margin-bottom:24px">'+rows+'</table>':'')+'<p style="line-height:1.6;color:#f7f5ef">Warmly,<br>Rooted in Yevreh</p><p><a href="https://rootedinyevreh.com/" style="display:inline-block;background:#e5c577;color:#07132e;padding:12px 18px;border-radius:6px;font-weight:bold;text-decoration:none">Visit Rooted in Yevreh</a></p></td></tr><tr><td align="center" style="border-top:1px solid #b99b55;padding:20px 16px;color:#c2c9d8;font-size:13px;line-height:1.5">Rooted in faith. Free to express. Growing together.<br>Isaiah 43:19</td></tr></table></td></tr></table></body></html>';
}
function buildEmails(input,kind){
 const c=COPY[kind],d=input.data;
 const rows=[['Email',d.email]];
 if(kind==='contact')rows.push(['Name',d.name],['Message',d.message]);
 if(kind==='meeting')rows.push(['Purpose',d.purpose],['Preferred date',d.requested_date],['Preferred time',d.requested_time],['Time zone',d.timezone],['Status','Request only; not a confirmed booking']);
 if(kind==='subscribe')rows.push(['Consent','Requested email updates']);
 const ownerTitle='New '+c.label.toLowerCase();
 return [
 {from:FROM,to:[OWNER],reply_to:d.email,subject:'Rooted in Yevreh | '+ownerTitle,html:brandedEmail(ownerTitle,'A new website form submission has been saved.',rows),text:ownerTitle+'\nA new website form submission has been saved.\n'+rows.map(([k,v])=>k+': '+v).join('\n')},
 {from:FROM,to:[d.email],reply_to:OWNER,subject:'Rooted in Yevreh | '+c.title,html:brandedEmail(c.title,c.body),text:c.title+'\n\n'+c.body+'\n\nWarmly,\nRooted in Yevreh\nhttps://rootedinyevreh.com/'}
 ];
}
async function sendFormEmails(input,kind,id,key){
 const result=await fetch('https://api.resend.com/emails/batch',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'rooted-forms/'+kind+'/'+id},body:JSON.stringify(buildEmails(input,kind)),signal:AbortSignal.timeout(5000)});
 if(!result.ok)return false;
 const receipt=await result.json();
 return Array.isArray(receipt?.data)&&receipt.data.length===2&&receipt.data.every(item=>typeof item?.id==='string'&&item.id.length>0);
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const reply=(status,data)=>res.status(status).json(data);
  if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(405,{ok:false});}
  const {SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:canonicalKey,SUPABASE_service_role_key:existingKey,VERCEL_ENV:env,VERCEL_GIT_COMMIT_REF:branch,ROOTED_FORMS_ENABLED:enabled,FORM_RATE_LIMIT_SECRET:rateSecret}=process.env;
  const key=canonicalKey||existingKey;
  // Release only the reviewed database integration; preserve the preview branch restriction.
  if(!['preview','production'].includes(env)||(env==='preview'&&branch&&branch!=='dev/creator-database-preview')||enabled==='false'||url?.replace(/\/$/,'')!=='https://lnrmepkyvhxordxmaohp.supabase.co'||!key||!(/^sb_secret_/.test(key)||/^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)))return reply(503,{ok:false});
  const host=req.headers.host,origin=req.headers.origin;
  if(!host||(env==='production'&&!['rootedinyevreh.com','www.rootedinyevreh.com'].includes(host)&&!host.endsWith('-baidnet.vercel.app'))||origin!=='https://'+host||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return reply(403,{ok:false});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return reply(415,{ok:false});
  if(Number(req.headers['content-length'])>12000)return reply(413,{ok:false});
  let b;
  try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||Buffer.byteLength(JSON.stringify(b))>10000)return reply(400,{ok:false});}catch{return reply(400,{ok:false});}
  const input=parse(b);if(!input)return reply(400,{ok:false});
  const emailKey=process.env.RESEND_API_KEY;
  if(!emailKey)return reply(503,{ok:false});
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
    // Database receipt is authoritative; never discard a saved submission because email is unavailable.
    let emailSent=false;
    try{emailSent=await sendFormEmails(input,b.form_type,b.submission_id,emailKey);}
    catch{console.warn('rooted form notification transport failure');}
    if(!emailSent){console.warn('rooted form notification not accepted');return reply(502,{ok:false,stored:true,emailSent:false});}
    return reply(200,{ok:true,emailSent:true});
  }catch{return reply(503,{ok:false});}
}
export {parse,buildEmails,sendFormEmails};
