import {randomBytes,createHash,createHmac} from 'node:crypto';
const HOST='rootedinyevreh.com',BASE='https://'+HOST,PROJECT='https://lnrmepkyvhxordxmaohp.supabase.co',COOKIE='__Host-rooted-member';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, TOKEN=/^[A-Za-z0-9_-]{43}$/,EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digest=t=>createHash('sha256').update(t).digest('hex');
const token=()=>randomBytes(32).toString('base64url');
const session=req=>{const t=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);return TOKEN.test(t||'')?digest(t):null;};
const clean=(s,n)=>typeof s==='string'&&s.length<=n&&!s.includes('\0')?s.trim():'';
const cookie=(t,age)=>COOKIE+'='+t+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
export function createMembers({env=process.env,request=fetch}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Cookie');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  const reply=(status,data)=>res.status(status).json(data);
  const key=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_service_role_key;
  if(env.VERCEL_ENV!=='production'||env.ROOTED_MEMBER_ENABLED!=='true'||req.headers.host!==HOST||env.SUPABASE_URL?.replace(/\/$/,'')!==PROJECT||!key)return reply(503,{ok:false,error:'Member access is not available yet.'});
  const headers={apikey:key,'Content-Type':'application/json'};if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  const rpc=async(name,body)=>{const r=await request(PROJECT+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(5000),redirect:'error'});if(!r.ok){const e=await r.json().catch(()=>({}));throw Object.assign(Error('Request failed'),{code:e.code});}return r.json();};
  const sid=session(req);
  try{
   if(req.method==='GET'){
    const post=req.query?.post??null;
    if(post!==null&&(typeof post!=='string'||!UUID.test(post)))return reply(400,{ok:false});
    if(req.query?.tab==='comments'){
     if(!sid||!post)return reply(401,{ok:false});const rows=await rpc('rooted_member_comments',{p_session:sid,p_post:post});return rows===null?reply(401,{ok:false}):reply(200,{ok:true,rows});
    }
    const catalog=await rpc('rooted_member_catalog',{p_session:sid,p_post:post});
    if(typeof catalog?.member!=='boolean'||!Array.isArray(catalog.rows))return reply(503,{ok:false});
    const rows=catalog.rows.map(r=>{const p={id:r.id,kind:r.kind,title:r.title,excerpt:r.excerpt,published_at:r.published_at};return catalog.member?{...p,body:r.body,media_url:r.media_url,blog_layout:r.blog_layout}:p;});
    return reply(200,{ok:true,member:catalog.member,rows});
   }
   if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return reply(405,{ok:false});}
   if(req.headers.origin!==BASE||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return reply(403,{ok:false});
   if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(415,{ok:false});
   let b;try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||Array.isArray(b)||Buffer.byteLength(JSON.stringify(b))>6000)return reply(400,{ok:false});}catch{return reply(400,{ok:false});}
   if(b.action==='begin'){
    const email=clean(b.email,254).toLowerCase(),post=b.post??null;if(!EMAIL.test(email)||(post!==null&&!UUID.test(post)))return reply(400,{ok:false});
    if(!env.RESEND_API_KEY)return reply(503,{ok:false});
    const ip=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
    const quota=createHmac('sha256',key).update('rooted:member:login:'+ip).digest('hex');
    if(await rpc('consume_form_quota',{p_bucket:quota})!==true)return reply(429,{ok:false});
    const t=token(),created=await rpc('rooted_member_begin',{p_email:email,p_digest:digest(t)});
    if(created===true){
     const link=BASE+'/members/#login='+t+(post?'&post='+post:'');
     const message={from:'Rooted in Yevreh <forms@rootedinyevreh.com>',to:[email],subject:'Rooted in Yevreh | Your secure member sign-in',text:'Sign in to Rooted in Yevreh. This one-time link expires in 15 minutes. '+link+'\nIf you did not request this link, ignore this email.',html:'<div style="background:#07132e;color:#fff5df;padding:32px;font-family:Georgia"><h1 style="color:#e5c577">Welcome to Rooted in Yevreh</h1><p>Your secure member sign-in link expires in 15 minutes.</p><a style="display:inline-block;background:#d9b45c;color:#07132e;padding:14px" href="'+link.replaceAll('&','&amp;')+'">Sign in</a><p>If you did not request this link, ignore this email.</p></div>'};
     // Do not disclose whether an address belongs to a member.
     try{await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(message),signal:AbortSignal.timeout(5000),redirect:'error'});}catch{}
    }
    return reply(200,{ok:true,message:'If your subscription is active, check your email for a sign-in link.'});
   }
   if(b.action==='exchange'){
    if(!TOKEN.test(b.token||''))return reply(400,{ok:false});
    const t=token();if(await rpc('rooted_member_exchange',{p_digest:digest(b.token),p_session:digest(t)})!==true)return reply(401,{ok:false,error:'This link is expired or already used.'});
    res.setHeader('Set-Cookie',cookie(t,604800));return reply(200,{ok:true});
   }
   if(b.action==='logout'){
    if(sid)await rpc('rooted_member_logout',{p_session:sid});res.setHeader('Set-Cookie',cookie('',0));return reply(200,{ok:true});
   }
   if(b.action==='comment'){
    if(!sid)return reply(401,{ok:false});
    const name=clean(b.name,80),body=clean(b.body,2000);
    if(!UUID.test(b.post||'')||!UUID.test(b.request_id||'')||!name||!body||b.rules!==true)return reply(400,{ok:false,error:'Complete the comment and accept the community guidelines.'});
    const id=await rpc('rooted_member_comment',{p_session:sid,p_post:b.post,p_name:name,p_body:body,p_rules:true,p_request:b.request_id});
    return reply(200,{ok:true,id,message:'Your comment is awaiting moderation.'});
   }
   return reply(400,{ok:false});
  }catch(e){return reply(e.code==='42501'?403:e.code==='22023'?400:503,{ok:false,error:'The request could not be completed.'});}
 };
}
export default createMembers();
