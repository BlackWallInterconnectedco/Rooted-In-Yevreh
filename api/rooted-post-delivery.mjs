import {unsubscribeURL} from '../lib/subscriber-activation.mjs';
import {timingSafeEqual} from 'node:crypto';
const PROJECT='https://lnrmepkyvhxordxmaohp.supabase.co',SITE='https://rootedinyevreh.com',UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function postEmail(d,key){
 const action={blog:'Read More',podcast:'Listen Now',video:'Watch Now'}[d.kind];
 if(!action||![d.id,d.lease,d.post_id,d.subscriber_id].every(x=>typeof x==='string'&&UUID.test(x))||typeof d.email!=='string'||!/^\S+@[^\s@]+\.[^\s@]+$/.test(d.email)||typeof d.title!=='string'||d.title.length>120||typeof d.excerpt!=='string'||d.excerpt.length>240)throw Error('Invalid delivery');
 const url=SITE+'/members/?post='+d.post_id,unsub=unsubscribeURL(d.subscriber_id,key);
 return {from:'Rooted in Yevreh <forms@rootedinyevreh.com>',to:[d.email],subject:'Rooted in Yevreh | '+d.title.replace(/[\r\n]/g,' '),text:d.title+'\n\n'+d.excerpt+'\n\n'+action+': '+url+'\nSign in with your subscribed email to access the complete post and join the conversation.\n\nUnsubscribe: '+unsub,html:'<div style="background:#07132e;padding:24px;color:#fff7e5;font-family:Georgia"><div style="max-width:580px;margin:auto;border:1px solid #d9b45c;padding:24px"><img src="'+SITE+'/gold_tree_and_rooted_in_yevreh_logo.webp" width="180" alt="Rooted in Yevreh"><p style="color:#e5c577;font-style:italic">He Will Create</p><h1 style="color:#e5c577">'+esc(d.title)+'</h1><p style="line-height:1.7">'+esc(d.excerpt)+'</p><a style="display:inline-block;background:#d9b45c;color:#07132e;padding:12px 20px;text-decoration:none" href="'+url+'">'+action+'</a><p>Sign in to enjoy the complete post and join the conversation.</p><p style="font-size:12px"><a style="color:#e5c577" href="'+esc(unsub)+'">Unsubscribe</a></p></div></div>',headers:{'List-Unsubscribe':'<'+unsub+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}};
}
export function createWorker({env=process.env,request=fetch}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');const reply=(n,b)=>res.status(n).json(b);
  if(req.method!=='GET')return reply(405,{ok:false});
  const secret=env.CRON_SECRET,provided=String(req.headers.authorization||''),expected='Bearer '+secret;
  if(!secret||secret.length<32||Buffer.byteLength(provided)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(provided),Buffer.from(expected)))return reply(401,{ok:false});
  const key=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_service_role_key;
  if(env.VERCEL_ENV!=='production'||env.ROOTED_MEMBER_ENABLED!=='true'||env.ROOTED_MEMBER_EMAIL_ENABLED!=='true'||env.SUPABASE_URL?.replace(/\/$/,'')!==PROJECT||!key||!env.RESEND_API_KEY)return reply(503,{ok:false});
  const headers={apikey:key,'Content-Type':'application/json'};if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  const rpc=async(name,body={})=>{const r=await request(PROJECT+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(4500),redirect:'error'});if(!r.ok)throw Error('RPC failed');return r.json();};
  let accepted=0,failed=0;
  try{
   await rpc('rooted_member_queue_due');
   const d=await rpc('rooted_member_claim_delivery');
   if(!d)return reply(200,{ok:true,accepted,failed});
   const finish=(status,provider=null)=>rpc('rooted_member_finish_delivery',{p_id:d.id,p_lease:d.lease,p_status:status,p_provider:provider});
   let message;try{message=postEmail(d,key);}catch{await finish('failed');return reply(200,{ok:true,accepted,failed:1});}
   try{
    const r=await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'rooted-member-post/'+d.id},body:JSON.stringify(message),signal:AbortSignal.timeout(5000),redirect:'error'});
    if(!r.ok){await finish(r.status===429||r.status>=500?'pending':'failed');failed++;}
    else{const j=await r.json();if(typeof j.id!=='string'||!j.id)throw Error('Missing receipt');if(await finish('accepted',j.id)!==true)throw Error('Receipt not recorded');accepted++;}
   }catch{failed++;} // Lease expiry permits a bounded idempotent retry.
   return reply(200,{ok:true,accepted,failed});
  }catch{return reply(503,{ok:false,accepted,failed});}
 };
}
export default createWorker();
