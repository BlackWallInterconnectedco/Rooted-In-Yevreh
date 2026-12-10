(() => {
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
 const label=document.getElementById('meeting-zone');if(label)label.textContent=zone;
 const value=id=>document.getElementById(id).value.trim();
 const configs=[
 {id:'meeting',kind:'meeting',payload:()=>({email:value('meeting-email'),purpose:value('purpose'),date:value('date'),time:value('time'),timezone:zone}),success:'Your meeting request has been saved. Your preferred time is not confirmed yet.'},
 {id:'contact',kind:'contact',payload:()=>({email:value('email'),message:value('message')}),success:'Your message has been saved. Thank you for reaching out.'},
 {id:'subscribe',kind:'subscribe',payload:()=>({email:value('subscriber'),consent:document.getElementById('subscriber-consent').checked}),success:'Your subscription request has been received. Email confirmation is not available yet.'}
 ];
 for(const config of configs){
 const form=document.querySelector('#'+config.id+' form');if(!form)continue;
 const button=form.querySelector('button[type=submit]'),status=form.querySelector('[role=status]');if(!button||!status)continue;
 let pending=false,lastPayload='',requestId='';
 form.addEventListener('submit',async e=>{
 e.preventDefault();if(pending||!form.reportValidity())return;
 const data={kind:config.kind,...config.payload()},serialized=JSON.stringify(data);
 if(serialized!==lastPayload||!requestId){requestId=crypto.randomUUID();lastPayload=serialized;}
 pending=true;button.disabled=true;status.textContent='Saving your request…';
 try{
 const response=await fetch('/api/forms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,request_id:requestId})});
 const result=await response.json();
 if(!response.ok||result.ok!==true){status.textContent=typeof result.error==='string'?result.error:'Unable to save your request. Please try again.';return;}
 status.textContent=config.success;form.reset();requestId='';lastPayload='';
 }catch{status.textContent='Unable to connect. Please try again.';}
 finally{pending=false;button.disabled=false;}
 });
 button.disabled=false;
 }
})();