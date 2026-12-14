let pending;
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault(); pending=event;
 if(document.getElementById('install-rooted-studio'))return;
 const button=document.createElement('button');
 button.id='install-rooted-studio';button.type='button';button.textContent='Install Studio';
 Object.assign(button.style,{display:'block',margin:'8px auto',border:'1px solid #e8c278',borderRadius:'12px',padding:'8px 12px',background:'#091831',color:'#fff'});
 document.body.prepend(button);
 button.addEventListener('click',async()=>{if(!pending)return;const prompt=pending;pending=null;button.remove();await prompt.prompt().catch(()=>{});});
});
window.addEventListener('appinstalled',()=>{pending=null;document.getElementById('install-rooted-studio')?.remove();});
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register(new URL('./studio-sw.js',import.meta.url)).catch(()=>{});
