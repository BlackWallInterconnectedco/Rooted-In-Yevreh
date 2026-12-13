import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('function loginView()'),html.indexOf('function recoveryView()'));
function fixture(responses){
 const handlers={},attrs={},feedback={textContent:'',focus(){this.focused=true}},pass={value:'original password',removeAttribute(k){delete attrs[k]},setAttribute(k,v){attrs[k]=v}},button={disabled:false},form={querySelector(k){return ({'#loginFeedback':feedback,'[name=password]':pass,'button':button})[k]},addEventListener(k,v){handlers[k]=v}};
 const forgot={},view={},notice={};let live;
 const run=new Function('document','view','notice','api','FormData','setLive','recoveryView','let generation=0;'+source+'; loginView();');
 run({querySelector:k=>k==='#forgot'?forgot:form},view,notice,async()=>{const x=responses.shift();if(x instanceof Error)throw x;return x;},class {get(){return 'fixture'}},(...args)=>{live=args},()=>{});
 return {view,pass,attrs,feedback,button,retry:()=>handlers.input(),submit:()=>handlers.submit({preventDefault(){}}),get live(){return live}};
}
const err=status=>Object.assign(new Error('mock'),{status});
test('bad credentials show a focused inline alert, release submit and clear password',async()=>{const t=fixture([err(401)]);assert.match(t.view.innerHTML,/role="alert"/);await t.submit();assert.match(t.feedback.textContent,/Email or password is incorrect/);assert.equal(t.feedback.focused,true);assert.equal(t.attrs['aria-invalid'],'true');assert.equal(t.pass.value,'');assert.equal(t.button.disabled,false);t.retry();assert.equal(t.feedback.textContent,'');assert.equal(t.attrs['aria-invalid'],undefined);});
test('rate limits and unavailable preview use distinct actionable errors',async()=>{for(const [s,m] of [[429,/Too many attempts/],[503,/Could not sign in/]]){const t=fixture([err(s)]);await t.submit();assert.match(t.feedback.textContent,m);assert.equal(t.attrs['aria-invalid'],undefined);}});
test('a post-login session failure is not presented as an invalid password',async()=>{const t=fixture([{ok:true},err(401)]);await t.submit();assert.match(t.feedback.textContent,/Could not sign in/);});
test('valid sign-in still proceeds into the authorized studio',async()=>{const t=fixture([{ok:true},{role:'owner'}]);await t.submit();assert.deepEqual(t.live,[true,'owner']);assert.equal(t.feedback.textContent,'');});