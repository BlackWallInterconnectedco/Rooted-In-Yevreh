const FIXED_DB='https://lnrmepkyvhxordxmaohp.supabase.co';
export function createReader({env=process.env,request=fetch}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({rows:[]});}
  if(req.headers.host!=='rootedinyevreh.com'||env.VERCEL_ENV!=='production'||env.ROOTED_STUDIO_CLIENT_ENABLED!=='true'||env.ROOTED_STUDIO_PUBLIC_BLOG!=='true'||env.SUPABASE_URL?.replace(/\/$/,'')!==FIXED_DB||!env.ROOTED_ADMIN_PUBLISHABLE_KEY?.startsWith('sb_publishable_'))return res.status(404).json({rows:[]});
  try{
   const r=await request(FIXED_DB+'/rest/v1/rpc/rooted_public_articles',{method:'POST',headers:{apikey:env.ROOTED_ADMIN_PUBLISHABLE_KEY,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000),redirect:'error'});
   const rows=r.ok?await r.json():null;
   if(!Array.isArray(rows)||rows.length>50)throw Error('Unavailable');
   return res.status(200).json({rows:rows.map(({id,title,body,blog_layout,published_at})=>({id,title,body,blog_layout,published_at}))});
  }catch{return res.status(503).json({rows:[]});}
 };
}
export default createReader();
