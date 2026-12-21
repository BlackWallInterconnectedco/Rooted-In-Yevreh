import {blogAssetPattern,normalizeBlogLayout} from './blog-layout.mjs';
import {videoRatios} from './studio-video-player.mjs';
import {getSocialPreset} from './social-presets.mjs';

export const isVideoAsset=asset=>typeof asset==='string'&&blogAssetPattern.test(asset)&&/\.(mp4|webm)$/i.test(asset);
export const isPosterAsset=asset=>typeof asset==='string'&&blogAssetPattern.test(asset)&&/\.(jpg|png|webp)$/i.test(asset);
export const defaultVideoSettings=()=>({ratio:'16:9',volume:100,start:0,end:null,caption:'',posterAsset:null});
export function normalizeVideoSettings(value){
 if(value==null)return defaultVideoSettings();
 if(typeof value!=='object'||Array.isArray(value)||!Object.hasOwn(videoRatios,value.ratio)||
 !Number.isFinite(value.volume)||value.volume<0||value.volume>100||
 !Number.isFinite(value.start)||value.start<0||value.start>86400||
 (value.end!==null&&(!Number.isFinite(value.end)||value.end<=value.start||value.end>86400))||
 typeof value.caption!=='string'||value.caption.length>240||
 (value.posterAsset!==null&&!isPosterAsset(value.posterAsset)))return null;
 const preset=value.preset==null?null:getSocialPreset(value.preset);
 if(value.preset!=null&&(!preset||preset.ratio!==value.ratio))return null;
 return {ratio:value.ratio,volume:value.volume,start:value.start,end:value.end,caption:value.caption.trim(),posterAsset:value.posterAsset,...(preset?{preset:preset.id}:{})};
}
export function normalizeVideoDraftLayout(value){
 const base=normalizeBlogLayout(value);
 if(!base||base.blocks.length>1||base.blocks.some(b=>b.type!=='video'||!isVideoAsset(b.asset))||base.hero||base.template)return null;
 if(value?.videoSettings===undefined)return base;
 const videoSettings=normalizeVideoSettings(value.videoSettings);
 return videoSettings?{...base,videoSettings}:null;
}
export function videoDraftLayout(asset,settings){
 return normalizeVideoDraftLayout(asset||settings?{font:'classic',color:'gold',theme:'night',blocks:asset?[{type:'video',asset,caption:''}]:[],...(settings?{videoSettings:settings}:{})}:null);
}
export function videoDraftAssets(layout){
 return [...layout.blocks.map(b=>b.asset),...(layout.videoSettings?.posterAsset?[layout.videoSettings.posterAsset]:[])];
}
