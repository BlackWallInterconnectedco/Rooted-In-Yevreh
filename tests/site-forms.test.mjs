import assert from 'node:assert/strict';
import test from 'node:test';
import handler,{parse} from '../api/site-forms.mjs';
const id='12345678-1234-4321-8123-123456789abc',email='visitor@example.invalid';
const meeting={submission_id:id,email,form_type:'meeting',purpose:'General discussion',preferred_date:'2027-03-15',preferred_time:'09:00',time_zone:'America/New_York'};
test('rejects elapsed, skipped and ambiguous appointment times; accepts quarter-hour zones',()=>{
 const spring=new Date('2027-03-13T09:00Z');
 for(const fields of [
  {preferred_date:'2027-03-14',preferred_time:'02:30'},
  {preferred_date:'2027-03-13',preferred_time:'03:30'},
  {preferred_date:'2027-11-07',preferred_time:'01:30'},
 ])assert.equal(parse({...meeting,...fields},spring),null);
 assert.ok(parse({...meeting,time_zone:'Asia/Kathmandu'},spring));
});
test('all three forms save the expected row, request both delivery receipts, and preserve saved rows if mail fails',async()=>{
 const env={...process.env};
 const original=globalThis.fetch;
 Object.assign(process.env,{SUPABASE_URL:'https://lnrmepkyvhxordxmaohp.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_fictional',RESEND_API_KEY:'fictional',VERCEL_ENV:'production',ROOTED_FORMS_ENABLED:'true'});
 try{
 for(const [form,table,mailOk,withoutKey] of [[{...meeting,preferred_date:new Date(Date.now()+48*3600000).toISOString().slice(0,10)},'appointments',true],
  [{submission_id:id,email,form_type:'contact',name:'Fictional visitor',message:'Just a fixture'},'contact_messages',false],
  [{submission_id:id,email,form_type:'subscribe',updates_consent:'yes'},'subscribers',true],
  [{submission_id:id,email,form_type:'subscribe',updates_consent:'yes'},'subscribers',false,true]]){
  const calls=[];
  if(withoutKey)delete process.env.RESEND_API_KEY;
  globalThis.fetch=async(url,options)=>{
   calls.push({url,body:JSON.parse(options.body)});
   if(url.includes('consume_form_quota'))return Response.json(true);
   if(url.includes('/rest/v1/'))return new Response(null,{status:201});
   assert.equal(url,'https://api.resend.com/emails/batch');
   return mailOk?Response.json({data:[{id:'fake-1'},{id:'fake-2'}]}):new Response(null,{status:403});
  };
  let status,body;
  await handler({method:'POST',headers:{host:'rootedinyevreh.com',origin:'https://rootedinyevreh.com','content-type':'application/json'},body:form},{setHeader(){},status(n){status=n;return this;},json(x){body=x;}});
  assert.equal(status,mailOk?200:202);assert.equal(body.ok,true);assert.equal(body.emailSent,mailOk);
  assert.match(calls[1].url,new RegExp('/'+table+'\\?'));
  if(withoutKey)assert.equal(calls.length,2);
  else{assert.equal(calls[2].body.length,2);assert.deepEqual(calls[2].body[1].to,[email]);}
  assert.ok(!('status' in calls[1].body));
 }
 }finally{
 globalThis.fetch=original;for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env);
 }
});
