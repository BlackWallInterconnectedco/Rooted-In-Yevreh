import {createHmac,timingSafeEqual} from 'node:crypto';
const BASE='https://rootedinyevreh.com';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function unsubscribeToken(id,key){
 if(!UUID.test(id)||!key)throw Error('Invalid unsubscribe configuration');
 return id+'.'+createHmac('sha256',key).update('rooted:unsubscribe:v1:'+id).digest('base64url');
}
export function verifyUnsubscribe(token,key){
 if(typeof token!=='string'||token.length>100||!key)return null;
 const [id,mac,...rest]=token.split('.');
 if(rest.length||!UUID.test(id||'')||!mac||!/^[A-Za-z0-9_-]{43}$/.test(mac))return null;
 const expected=unsubscribeToken(id,key);
 return timingSafeEqual(Buffer.from(expected),Buffer.from(token))?id:null;
}
export const unsubscribeURL=(id,key)=>BASE+'/api/subscriber-unsubscribe?token='+encodeURIComponent(unsubscribeToken(id,key));
export function buildSubscriberMessages({email,recipients,id,key,render}){
 if(!EMAIL.test(email)||!Array.isArray(recipients)||recipients.length<1||recipients.length>98||new Set(recipients).size!==recipients.length||recipients.some(x=>typeof x!=='string'||!EMAIL.test(x)))throw Error('Invalid notification recipients');
 const from='Rooted in Yevreh <forms@rootedinyevreh.com>',owner='yolandaharvey@rootedinyevreh.com',url=unsubscribeURL(id,key);
 const title='Welcome to the journey',body='Your Rooted in Yevreh subscription is active. You will receive new reflections and creative updates as they are released.';
 const footer='<p style="padding:0 22px;font:12px Arial,sans-serif"><a href="'+escape(url)+'">Unsubscribe</a> from future updates.</p>';
 const html=render(title,body).replace('</body>',footer+'</body>');
 const messages=recipients.map(to=>({from,to:[to],reply_to:email,subject:'Rooted in Yevreh | New active subscriber',html:render('New active subscriber','A new subscription with consent has been activated.',[['Email',email],['Status','Confirmed']]),text:'New active subscriber\n'+email+'\nStatus: Confirmed'}));
 messages.push({from,to:[email],reply_to:owner,subject:'Rooted in Yevreh | '+title,html,text:title+'\n\n'+body+'\n\n'+BASE+'\nUnsubscribe: '+url,headers:{'List-Unsubscribe':'<'+url+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}});
 return messages;
}
export async function activateSubscriber({email,base,headers,dbKey,emailKey,render,request=fetch}){
 const rpc=(name,body)=>request(base+'rpc/'+name,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(4500),redirect:'error'});
 const activation=await rpc('rooted_subscribe_activate',{p_email:email});
 if(!activation.ok)throw Error('Activation unavailable');
 const job=await activation.json();
 if(job?.deliver===false)return true;
 if(job?.deliver!==true||!UUID.test(job.job_id||'')||!UUID.test(job.subscriber_id||''))throw Error('Invalid activation receipt');
 if(!emailKey)return false;
 const messages=buildSubscriberMessages({email,recipients:job.recipients,id:job.subscriber_id,key:dbKey,render});
 const sent=await request('https://api.resend.com/emails/batch',{method:'POST',headers:{Authorization:'Bearer '+emailKey,'Content-Type':'application/json','Idempotency-Key':'rooted-subscriber/'+job.job_id},body:JSON.stringify(messages),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!sent.ok)return false;
 const receipt=await sent.json();
 if(!Array.isArray(receipt?.data)||receipt.data.length!==messages.length||receipt.data.some(x=>typeof x?.id!=='string'||!x.id))return false;
 const recorded=await rpc('rooted_subscribe_mark_sent',{p_job:job.job_id,p_receipts:receipt.data.map(x=>x.id)});
 return recorded.ok&&await recorded.json()===true;
}
