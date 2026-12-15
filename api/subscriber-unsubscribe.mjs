import {verifyUnsubscribe} from '../lib/subscriber-activation.mjs';
const PROJECT='https://lnrmepkyvhxordxmaohp.supabase.co',HOST='rootedinyevreh.com';
export function createUnsubscribe({env=process.env,request=fetch}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");res.setHeader('X-Robots-Tag','noindex, nofollow');
  const page=(status,title,content)=>{res.setHeader('Content-Type','text/html; charset=utf-8');return res.status(status).send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>body{background:#07132e;color:#fff8e8;font:17px/1.6 system-ui;margin:0;padding:24px}main{max-width:540px;margin:10vh auto;border:1px solid #c5a564;border-radius:14px;padding:28px}h1{color:#e5c577;font:30px Georgia}button{background:#d9b45c;color:#07132e;border:0;padding:14px;border-radius:7px;font:inherit;cursor:pointer}</style><main><h1>'+title+'</h1>'+content+'</main></html>');};
  const key=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_service_role_key;
  if(env.VERCEL_ENV!=='production'||env.ROOTED_SUBSCRIBER_ACTIVATION!=='true'||req.headers.host!==HOST||env.SUPABASE_URL?.replace(/\/$/,'')!==PROJECT||!key)return page(503,'Unavailable','Please try again later.');
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');return page(405,'Method not allowed','Use the unsubscribe link in your email.');}
  const token=req.query?.token,id=verifyUnsubscribe(token,key);
  if(!id)return page(400,'Invalid link','Please use the unsubscribe link in your latest email.');
  // GET is confirmation only, never mutates state (email link scanners).
  if(req.method==='GET')return page(200,'Manage your subscription','<p>You can stop receiving Rooted in Yevreh updates.</p><form method="post" action="/api/subscriber-unsubscribe?token='+encodeURIComponent(token)+'"><button name="List-Unsubscribe" value="One-Click">Unsubscribe</button></form>');
  const type=String(req.headers['content-type']||'');
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(type)&&!/^multipart\/form-data;/i.test(type))return page(415,'Invalid request','Please use the unsubscribe form.');
  if(Number(req.headers['content-length']||0)>2048)return page(413,'Invalid request','Please use the unsubscribe form.');
  const body=typeof req.body==='string'?Object.fromEntries(new URLSearchParams(req.body)):req.body;
  if(body?.['List-Unsubscribe']!=='One-Click')return page(400,'Invalid request','Please use the unsubscribe form.');
  try{
   const headers={apikey:key,'Content-Type':'application/json'};if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
   const r=await request(PROJECT+'/rest/v1/rpc/rooted_subscribe_opt_out',{method:'POST',headers,body:JSON.stringify({p_subscriber:id}),signal:AbortSignal.timeout(4500),redirect:'error'});
   if(!r.ok||await r.json()!==true)throw Error('Unavailable');
   return page(200,'Subscription updated','<p>You have been unsubscribed from future updates. Thank you for being part of our journey.</p>');
  }catch{return page(503,'Unable to unsubscribe','Please try again later.');}
 };
}
export default createUnsubscribe();
