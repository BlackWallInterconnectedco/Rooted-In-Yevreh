
const FONTS={classic:'Georgia,Times New Roman,serif',modern:'Arial,Helvetica,sans-serif',editorial:'Palatino Linotype,Book Antiqua,Georgia,serif'};
const COLORS={navy:'#142b55',gold:'#7a521f',plum:'#653453',green:'#245647'};
const TYPES=new Set(['paragraph','heading','quote','photo','video','banner','audio']);
export const blogAssetPattern=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:png|jpg|gif|webp|mp4|webm|mp3|ogg|wav|m4a)$/i;
export const blogAssetType=(asset,t)=>t==='photo'||t==='banner'?/\.(?:png|jpg|gif|webp)$/i.test(asset):t==='video'?/\.(?:mp4|webm)$/i.test(asset):/\.(?:mp3|ogg|wav|m4a)$/i.test(asset);
const nightColors={navy:'#bbd5ff',gold:'#f0ce81',plum:'#fac9ec',green:'#b3ebce'};
export const escBlog=x=>String(x??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const txt=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function blogURL(value){
 const v=txt(value,1600);
 try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
export function normalizeBlogLayout(value){
 if(value===undefined||value===null)return {font:'classic',color:'navy',theme:'paper',blocks:[]};
 if(typeof value!=='object'||Array.isArray(value)||!Object.hasOwn(FONTS,value.font)||!Object.hasOwn(COLORS,value.color)||!Array.isArray(value.blocks)||value.blocks.length>10)return null;
 const blocks=[];
 for(const b of value.blocks){
  if(!b||typeof b!=='object'||!TYPES.has(b.type))return null;
  if(['photo','banner','audio','video'].includes(b.type)){
   const asset=typeof b.asset==='string'&&blogAssetPattern.test(b.asset)&&blogAssetType(b.asset,b.type)?b.asset:null;
   const url=asset?null:blogURL(b.url),caption=txt(b.caption,240),alt=txt(b.alt,180),picture=['photo','banner'].includes(b.type);
   if((!url&&!asset)||(picture&&!alt))return null;
   blocks.push({type:b.type,...(asset?{asset}:{url}),caption,...(picture?{alt}:{})});
  }else{
   const text=txt(b.text,b.type==='heading'?120:1800);if(!text)return null;
   blocks.push({type:b.type,text});
  }
 }
 return {font:value.font,color:value.color,theme:value.theme==='night'?'night':'paper',blocks};
}
const nl=s=>escBlog(s).replace(/\r?\n/g,'<br>');
export function renderBlogPost(post,{email=false,href=null}={}){
 const data=normalizeBlogLayout(post.blog_layout)??normalizeBlogLayout(null);
 const dark=!email&&data.theme==='night';const text='color:'+(dark?'#fff6e8':'#28262a')+';line-height:1.65;font-size:16px', accent=(dark?nightColors:COLORS)[data.color],font=FONTS[data.font];const surface=dark?'#142543':'#fff9ed';
 const blocks=data.blocks.map(b=>{
  if(b.type==='heading')return '<h2 style="color:'+accent+';line-height:1.2;margin:24px 0 8px">'+nl(b.text)+'</h2>';
  if(b.type==='quote')return '<blockquote style="margin:20px 0;padding:10px 16px;border-left:3px solid '+accent+';font-style:italic">'+nl(b.text)+'</blockquote>';
  if(b.type==='paragraph')return '<p>'+nl(b.text)+'</p>';
  const src=b.asset?'/api/admin-records?tab=blog_media&asset='+encodeURIComponent(b.asset):b.url;
  if(b.type==='photo'||b.type==='banner')return '<figure style="margin:20px 0"><img src="'+escBlog(src)+'" alt="'+escBlog(b.alt)+'" width="560" style="width:100%;max-width:560px;height:auto;border-radius:8px" loading="lazy" referrerpolicy="no-referrer">'+(b.caption?'<figcaption>'+nl(b.caption)+'</figcaption>':'')+'</figure>';
  const playable=b.asset||/\.(mp4|webm|mp3|ogg|wav|m4a)$/i.test(new URL(b.url).pathname);
  const link='<a href="'+escBlog(src)+'" rel="noopener noreferrer" style="color:'+accent+'">'+(b.caption?escBlog(b.caption):b.type==='audio'?'Listen to audio':'Watch video')+'</a>';
  if(b.type==='audio')return '<figure style="margin:20px 0">'+(!email&&playable?'<audio controls preload="none" style="width:100%" src="'+escBlog(src)+'"></audio><figcaption>'+link+'</figcaption>':link)+'</figure>';
  const inline=!email&&playable;
  return '<figure style="margin:20px 0">'+(inline?'<video controls preload="none" playsinline style="width:100%;max-width:560px" src="'+escBlog(src)+'"></video><figcaption>'+link+'</figcaption>':link)+'</figure>';
 }).join('');
 const title='<h1 style="color:'+accent+';line-height:1.15;margin:8px 0 16px">'+nl(post.title)+'</h1>';
 const story='<div style="font-family:'+font+';'+text+'">'+title+'<p>'+nl(post.body)+'</p>'+blocks+'</div>';
 if(!email)return '<article style="background:'+surface+';padding:clamp(14px,4vw,32px);border-radius:12px;overflow-wrap:anywhere">'+story+'</article>';
 const url=blogURL(href);
 const banner='<p style="font-family:Arial,sans-serif;color:#755119;font-weight:bold;letter-spacing:1px">ROOTED IN YEVREH · HE WILL CREATE</p>';
 return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5ead7"><tr><td align="center"><table role="presentation" width="100%" cellpadding="24" cellspacing="0" style="max-width:620px;background:#fff9ed"><tr><td>'+banner+story+(url?'<p><a style="color:'+accent+'" href="'+escBlog(url)+'">Read on the website</a></p>':'')+'<p style="color:#514d4b;font:13px Arial,sans-serif">Test email preview only. No subscribers have been contacted.</p></td></tr></table></td></tr></table>';
}
