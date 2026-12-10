const {createHmac}=require('node:crypto');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailOk=s=>typeof s==='string'&&s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const purposes=['Podcast guest interview','Collaboration','Speaking engagement','General discussion'];
function validate(b,now=new Date()){
 if(!b||typeof b!=='object'||Array.isArray(b)||!emailOk(b.email)||!uuid.test(b.request_id||''))return null;
 const email=b.email.trim().toLowerCase();
 if(b.kind==='contact'&&typeof b.message==='string'&&b.message.trim().length>0&&b.message.trim().length<=5000)return {table:'contact_messages',data:{request_id:b.request_id,email,message:b.message.trim()}};
 if(b.kind==='subscribe'&&b.consent===true)return {table:'subscribers',data:{email}};
 if(b.kind==='meeting'&&purposes.includes(b.purpose)&&/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')&&/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time||'')&&typeof b.timezone==='string'&&b.timezone.length<=100){
  try{const d=new Date(b.date+'T00:00:00Z');if(d.toISOString().slice(0,10)!==b.date)return null;
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:b.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
  const today=[parts.year,parts.month,parts.day].join('-');
  if(b.date<today||d.getTime()>now.getTime()+366*86400000)return null;
  }catch{return null;}
  return {table:'appointments',data:{request_id:b.request_id,email,purpose:b.purpose,requested_date:b.date,requested_time:b.time,timezone:b.timezone}};
 }
 return null;
}
async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
 const {SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:key,FORM_RATE_LIMIT_SECRET:secret,ROOTED_FORMS_ENABLED:enabled}=process.env;
 if(enabled!=='true'||!url||!key||!secret)return res.status(503).json({error:'Forms are not available yet.'});
 if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return res.status(403).json({error:'Invalid origin'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'JSON required'});
 let b;try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(Buffer.byteLength(JSON.stringify(b)||'')>16000)return res.status(413).json({error:'Request too large'});}catch{return res.status(400).json({error:'Invalid request'});}
 const input=validate(b);if(!input)return res.status(400).json({error:'Please check the fields and try again.'});
 const ip=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
 const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
 try{
 const bucket=createHmac('sha256',secret).update(ip).digest('hex');
 const quota=await fetch(url+'/rest/v1/rpc/consume_form_quota',{method:'POST',headers,body:JSON.stringify({p_bucket:bucket})});
 if(!quota.ok)throw Error('quota');
 if(await quota.json()!==true)return res.status(429).json({error:'Too many requests. Please try again later.'});
 const conflict=input.table==='subscribers'?'email':'request_id';
 const result=await fetch(url+'/rest/v1/'+input.table+'?on_conflict='+conflict,{method:'POST',headers:{...headers,Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(input.data)});
 if(!result.ok)throw Error('storage');
 return res.status(200).json({ok:true,emailSent:false});
 }catch{return res.status(503).json({error:'Unable to save your request. Please try again.'});}
}
module.exports=handler;module.exports.validate=validate;
