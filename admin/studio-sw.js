// Network only: admin pages, tokens, visitor records and drafts never enter Cache Storage.
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim());});
self.addEventListener('fetch',event=>{
 const req=event.request, scope=new URL(self.registration.scope), url=new URL(req.url);
 if(req.method!=='GET'||req.mode!=='navigate'||url.origin!==scope.origin||url.pathname!==scope.pathname)return;
 if(url.search||url.hash)return; // Never handle one-time account and recovery URLs.
 event.respondWith(fetch(req,{cache:'no-store'}).catch(()=>new Response(
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Studio is offline</title><body style="font:18px system-ui;margin:2rem;background:#091831;color:white"><h1>Studio is offline</h1><p>Reconnect to sign in and open your work. Private Studio data isn’t stored for offline access.</p><a style="color:#f5cf7a" href="./">Try again</a></body></html>',
  {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
