const EMAIL = /^[A-Za-z0-9.!#$%&'*+\-/=?^_`{|}~]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const SUBMISSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const PURPOSE = new Set(['Podcast guest interview','Collaboration','Speaking engagement','General discussion']);
const SUBJECTS = new Map([['contact','Rooted in Yevreh: new contact message'],['meeting','Rooted in Yevreh: new meeting request'],['subscribe','Rooted in Yevreh: new request for updates']]);
const clean = (s,n) => typeof s === 'string' && s.length <= n && !s.includes('\0') ? s.trim() : '';
function parse(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const kind = clean(body.form_type, 15);
  const email = clean(body.email, 254);
  if (!SUBJECTS.has(kind) || !EMAIL.test(email) || /[\r\n]/.test(email)) return null;
  const lines = ['Reply email: ' + email];
  if (kind === 'contact') {
    const message = clean(body.message, 3000);
    if (!message) return null;
    const name=clean(body.name,100);
    if (!name || /[\r\n]/.test(name)) return null;
    lines.push('Name: '+name,'',message);
  } else if (kind === 'meeting') {
    const purpose = clean(body.purpose, 60);
    const date = clean(body.preferred_date,10), time = clean(body.preferred_time,5), zone = clean(body.time_zone,60);
    if (!PURPOSE.has(purpose) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !zone || /[\r\n]/.test(zone)) return null;
    const parsed = new Date(date+'T00:00:00Z');
    if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0,10) !== date) return null;
    lines.push('Meeting purpose: '+purpose,'Preferred date: '+date,'Preferred time: '+time,'Time zone: '+zone,'This is a request, not a confirmed booking.');
  } else {
    if (body.updates_consent !== 'yes') return null;
    lines.push('Consent: I agree to receive Rooted in Yevreh email updates.','Consent text version: riy-updates-v1','This is a signup request, not automatic mailing-list enrollment.');
  }
  return {subject:SUBJECTS.get(kind),reply_to:email,text:lines.join('\n')};
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Vary','Origin');
  const reply = (status,data) => res.status(status).json(data);
  const origin=req.headers.origin;
  const origins=(process.env.ROOTED_FORM_ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
  if (!origins.length) return reply(503,{ok:false});
  if (typeof origin !== 'string' || !origins.includes(origin)) return reply(403,{ok:false});
  res.setHeader('Access-Control-Allow-Origin',origin);
  if (req.method==='OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
    return res.status(204).end();
  }
  if (req.method!=='POST') {
    res.setHeader('Allow','POST, OPTIONS');
    return reply(405,{ok:false});
  }
  if (Number(req.headers['content-length'])>12000) return reply(413,{ok:false});
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) return reply(415,{ok:false});
  let data=req.body;
  try {
    if (typeof data==='string') data=JSON.parse(data);
    if (!data || JSON.stringify(data).length>10000) return reply(400,{ok:false});
  } catch { return reply(400,{ok:false}); }
  if (typeof data.submission_id !== 'string' || !SUBMISSION_ID.test(data.submission_id)) return reply(400,{ok:false});
  if (data._gotcha) return reply(400,{ok:false});
  const mail=parse(data);
  if (!mail) return reply(400,{ok:false});
  const {RESEND_API_KEY:key, ROOTED_FORM_FROM:from, ROOTED_FORM_TO:to}=process.env;
  if (!key || !from || !to || !EMAIL.test(to)) return reply(503,{ok:false});
  try {
    const upstream=await fetch('https://api.resend.com/emails',{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'rooted-forms/'+data.form_type.trim()+'/'+data.submission_id},
      body:JSON.stringify({from,to:[to],...mail}),signal:AbortSignal.timeout(8000)
    });
    if (upstream.status===429) return reply(429,{ok:false});
    if (!upstream.ok) return reply(502,{ok:false});
    const receipt=await upstream.json();
    if (!receipt || typeof receipt.id!=='string' || !receipt.id) return reply(502,{ok:false});
    return reply(202,{ok:true});
  } catch { return reply(502,{ok:false}); }
}
