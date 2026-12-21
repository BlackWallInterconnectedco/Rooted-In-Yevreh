import {getSocialPreset} from './social-presets.mjs';
export const socialChannelIds=Object.freeze(['tiktok','instagram','facebook','x','youtube','threads','linkedin','pinterest','snapchat']);
export const hasProtectedLink=value=>/(?:vercel\.app|\/api\/admin-records|\/storage\/v1\/object\/(?:sign|authenticated)|[?&](?:token|token_hash)=)/i.test(String(value??''));
export const socialAssetPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp|mp4|webm)$/i;
export const socialAssetTypes=Object.freeze({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/webm':'webm'});
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
export function normalizeSocialPlan(p,owner){
 if(!object(p)||Object.keys(p).some(k=>!['caption','choices','overrides','presets','preview','planned','asset','assetName'].includes(k)))return null;
 if(typeof p.caption!=='string'||!p.caption.trim()||p.caption.length>10000||hasProtectedLink(p.caption)||!Array.isArray(p.choices)||!p.choices.length||p.choices.length>9||new Set(p.choices).size!==p.choices.length||p.choices.some(x=>!socialChannelIds.includes(x))||!socialChannelIds.includes(p.preview))return null;
 if(!object(p.overrides)||!object(p.presets)||Object.entries(p.overrides).some(([k,v])=>!socialChannelIds.includes(k)||typeof v!=='string'||v.length>10000||hasProtectedLink(v))||Object.entries(p.presets).some(([k,v])=>!socialChannelIds.includes(k)||getSocialPreset(v)?.channel!==k))return null;
 if(typeof p.planned!=='string'||p.planned!==''&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(p.planned)||!Number.isFinite(Date.parse(p.planned))||new Date(p.planned).toISOString()!==p.planned))return null;
 if(p.asset!==null&&(typeof p.asset!=='string'||!socialAssetPattern.test(p.asset)||!p.asset.startsWith(owner+'/')||typeof p.assetName!=='string'||!p.assetName.trim()||p.assetName.length>180||/[\x00-\x1f\x7f\\/]/.test(p.assetName)||hasProtectedLink(p.assetName)))return null;
 if(p.asset===null&&p.assetName!=='')return null;
 const plan={caption:p.caption,choices:p.choices,overrides:p.overrides,presets:p.presets,preview:p.preview,planned:p.planned,asset:p.asset,assetName:p.assetName};
 return new TextEncoder().encode(JSON.stringify(plan)).length<=40000?plan:null;
}
export async function uploadSocialAsset(file,api,request=fetch){
 if(!file||!Object.hasOwn(socialAssetTypes,file.type)||file.size<1||file.size>20971520)throw Error('Choose a supported file up to 20 MB.');
 const data=await api(null,{action:'prepare_blog_upload',mime:file.type,size:file.size}),origin='https://vepavlocemglitiwnlai.supabase.co',bucket='rooted-preview-blog-media';
 const url=new URL(data.url);
 if(!socialAssetPattern.test(data.asset)||!data.asset.endsWith('.'+socialAssetTypes[file.type])||url.origin!==origin||url.pathname!=='/storage/v1/object/upload/sign/'+bucket+'/'+data.asset||!url.searchParams.has('token')||url.username||url.password)throw Error('Private upload address could not be verified.');
 const body=new FormData();body.append('cacheControl','60');body.append('',file,file.name);
 const r=await request(url.href,{method:'PUT',headers:{'x-upsert':'false'},body,credentials:'omit',redirect:'error'});if(!r.ok)throw Error('Private upload failed. Try again.');return data.asset;
}
