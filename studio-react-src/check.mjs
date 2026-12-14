import { chromium } from 'playwright-core';
import fallbackChromium from '@sparticuz/chromium';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
const cwd=new URL('../',import.meta.url);
const base=process.env.ROOTED_BASELINE;
if(!base)throw Error('Set ROOTED_BASELINE to the unmodified isolated source directory.');
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/api/admin-records'){
   const tab=u.searchParams.get('tab');const role=req.headers.cookie?.includes('editor')?'support':'owner';
   res.setHeader('Content-Type','application/json');
   if(req.method==='POST'){res.setHeader('Set-Cookie','fixture=; Max-Age=0; Path=/');res.end('{"ok":true}');return;}
   if(!req.headers.cookie){res.statusCode=401;res.end('{"ok":false}');return;}
   if(tab==='session')return res.end(JSON.stringify({ok:true,scope:'test',role,team:false}));
   if(role!=='owner'&&['Meetings','Messages','Subscribers'].includes(tab)){res.statusCode=403;res.end('{"ok":false}');return;}
   return res.end(JSON.stringify({ok:true,rows:tab==='Meetings'&&!u.searchParams.has('count')?[{name:'Fictional visitor',purpose:'Fixture check'}]:[],total:3}));
 }
 const path=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
 const mime=path.endsWith('.mjs')?'text/javascript':path.endsWith('.css')?'text/css':'text/html';
 for(const folder of [cwd.pathname,base]){
   try{const data=await readFile(folder.replace(/\/$/,'')+path);res.setHeader('Content-Type',mime);res.setHeader('Content-Encoding','gzip');res.end(gzipSync(data));return;}catch{}
 }
 res.statusCode=404;res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||await fallbackChromium.executablePath(),args:['--no-sandbox']});
try{
 async function setup(identity){
  const context=await browser.newContext({viewport:{width:390,height:840},isMobile:true,hasTouch:true});
  if(identity)await context.addCookies([{name:'fixture',value:identity,url:origin}]);
  const page=await context.newPage();page.setDefaultTimeout(7000);const files=[],errors=[];
  page.on('request',r=>files.push(new URL(r.url()).pathname));
  page.on('pageerror',e=>errors.push(e.message));
  return {context,page,files,errors};
 }
 const anonymous=await setup();
 await anonymous.page.goto(origin+'/admin/react/');
 await anonymous.page.getByRole('heading',{name:'Secure Creator Studio'}).waitFor();
 assert.ok(!anonymous.files.some(x=>/react-dashboard|react-editor|blog-layout/.test(x)));
 await anonymous.page.getByRole('button',{name:'Forgot password?'}).click();
 await anonymous.page.getByRole('heading',{name:/password/i}).waitFor();
 assert.deepEqual(anonymous.errors,[]);
 await anonymous.context.close();
 const support=await setup('editor');
 await support.page.goto(origin+'/admin/react/');
 await support.page.getByRole('heading',{name:'Private content workspace'}).waitFor();
 assert.equal(await support.page.getByRole('button',{name:'Messages',exact:true}).count(),0);
 assert.ok(!support.files.some(x=>x==='/api/admin-records'&&support.files.filter(y=>y===x).length>1));
 await support.context.close();
 const owner=await setup('owner');
 await owner.page.goto(origin+'/admin/react/');
 await owner.page.getByRole('heading',{name:'Creative tools'}).waitFor();
 await owner.page.locator('[data-react-dashboard]').waitFor();
 assert.ok(!owner.files.some(x=>/react-editor|blog-layout/.test(x)));
 await owner.page.getByRole('button',{name:'View meetings'}).click();
 await owner.page.getByText('Fictional visitor').waitFor();
 await owner.page.getByRole('button',{name:'Creator Studio',exact:true}).click();
 await owner.page.getByRole('heading',{name:'What are you creating?'}).waitFor();
 await owner.page.getByRole('button',{name:/Reflection/}).first().click();
 await owner.page.getByRole('textbox',{name:'Your story'}).fill('A fictional article for verification.');
 await owner.page.getByRole('button',{name:'Preview',exact:true}).click();
 await owner.page.getByText('A fictional article for verification.',{exact:true}).last().waitFor();
 assert.ok(owner.files.includes('/assets/admin-react-editor.mjs'));
 await owner.page.getByRole('button',{name:'Sign out'}).click();
 await owner.page.getByRole('heading',{name:'Secure Creator Studio'}).waitFor();
 assert.equal(await owner.page.getByRole('heading',{name:'Creative tools'}).count(),0);
 assert.deepEqual(owner.errors,[]);
 await owner.context.close();
 async function bytes(paths){let raw=0,gzip=0;for(const p of paths){let bytes;for(const folder of [cwd.pathname,base]){try{bytes=await readFile(folder.replace(/\/$/,'')+p);break;}catch{}}if(bytes){raw+=bytes.length;gzip+=gzipSync(bytes).length;}}return {raw,gzip};}
 console.log(JSON.stringify({baseline:await bytes(['/admin/index.html','/assets/blog-layout.mjs']),signedOut:await bytes(['/admin/react/index.html','/assets/admin-react-base.css','/assets/admin-react-start.mjs']),reactOverview:await bytes(['/admin/react/index.html','/assets/admin-react-base.css','/assets/admin-react-start.mjs','/assets/admin-react-dashboard.mjs'])}));
 if(process.env.ROOTED_COMPARE==='1'){
  const durations={};
  for(const task of ['signInForm','signedInHero','signedInTools']){
   for(const path of ['/admin/','/admin/react/']){
    const times=[];
    for(let i=0;i<5;i++){
     const {context,page}=await setup(task==='signInForm'?null:'owner');
     const cdp=await context.newCDPSession(page);
     await cdp.send('Network.enable');
     await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:180_000,uploadThroughput:90_000});
     await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
     await page.addInitScript(name=>{
      const queries={signInForm:'#login',signedInHero:'#studioWelcome',signedInTools:'#view .stats'};
      new MutationObserver((_,watch)=>{if(document.querySelector(queries[name])){performance.mark('fixture-ready');watch.disconnect();}}).observe(document,{childList:true,subtree:true});
     },task);
     await page.goto(origin+path,{waitUntil:'commit'});
     await page.waitForFunction(()=>performance.getEntriesByName('fixture-ready').length);
     times.push(Math.round(await page.evaluate(()=>performance.getEntriesByName('fixture-ready')[0].startTime)));
     await context.close();
    }
    durations[task+path]=times.sort((a,b)=>a-b)[2];
   }
  }
  console.log(JSON.stringify({coldFixtureMedianMs:durations}));
 }
 console.log('Mobile-width Chromium: signed-out and recovery, support boundaries, owner records, on-demand editor, typing/preview and sign-out passed.');
}finally{await browser.close();server.close();}
