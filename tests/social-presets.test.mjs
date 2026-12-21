import test from 'node:test';
import assert from 'node:assert/strict';
import {socialPresets,getSocialPreset,presetsForChannel,resolveSocialPreset,presetDescription} from '../assets/social-presets.mjs';
import {channels} from '../assets/social-studio.mjs';
import {normalizeVideoSettings,defaultVideoSettings,videoDraftLayout,normalizeVideoDraftLayout} from '../assets/video-draft.mjs';
import {exportSettings} from '../assets/video-export.mjs';
test('every social destination has usable named format presets with exact aspect ratio and recommended dimensions',()=>{
 assert.equal(new Set(socialPresets.map(x=>x.id)).size,socialPresets.length);
 assert.deepEqual(new Set(socialPresets.map(x=>x.channel)),new Set(channels.map(c=>c.id)));
 for(const c of channels){assert.ok(presetsForChannel(c.id).length);assert.equal(resolveSocialPreset(c.id,'unknown').channel,c.id);}
 for(const p of socialPresets){const [w,h]=p.ratio.split(':').map(Number);assert.equal(p.width*h,p.height*w);assert.equal(getSocialPreset(p.id),p);assert.match(presetDescription(p),/MP4 recommended/);}
 assert.equal(resolveSocialPreset('tiktok','instagram-feed').channel,'tiktok');assert.equal(resolveSocialPreset('unlisted','tiktok-video'),null);
});
test('editor applies selected full-HD preset to actual rendered frame without changing clip or volume; custom framing stays supported',()=>{
 for(const p of socialPresets){const settings=exportSettings({ratio:p.ratio,preset:p.id,volume:35,start:1,end:3,duration:4});assert.deepEqual(settings,{width:p.width,height:p.height,volume:.35,start:1,end:3});}
 assert.deepEqual(exportSettings({ratio:'9:16',volume:100,start:0,end:2,duration:4}),{width:720,height:1280,volume:1,start:0,end:2});
 assert.throws(()=>exportSettings({ratio:'16:9',preset:'tiktok-video',volume:100,start:0,end:2,duration:4}),/valid platform preset/);
 assert.throws(()=>exportSettings({ratio:'16:9',preset:'unknown',volume:100,start:0,end:2,duration:4}),/valid platform preset/);
});
test('private draft settings persist an allowlisted preset and reject mismatched or unknown formats',()=>{
 const s={...defaultVideoSettings(),ratio:'4:5',preset:'instagram-feed'};
 const layout=videoDraftLayout(null,s);assert.equal(layout.videoSettings.preset,'instagram-feed');
 assert.deepEqual(normalizeVideoDraftLayout(JSON.parse(JSON.stringify(layout))),layout);
 assert.equal(normalizeVideoSettings({...s,preset:'tiktok-video'}),null);assert.equal(normalizeVideoSettings({...s,preset:'fake'}),null);
 assert.deepEqual(normalizeVideoSettings(defaultVideoSettings()),defaultVideoSettings());
});
