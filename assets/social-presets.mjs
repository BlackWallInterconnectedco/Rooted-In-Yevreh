// Suggested composition sizes, not a guarantee of platform acceptance.
// The editor keeps its existing media size/duration limits and uses contain framing.
const format=(id,channel,label,ratio,width,height,tip)=>Object.freeze({id,channel,label,ratio,width,height,tip});
export const socialPresets=Object.freeze([
 format('tiktok-video','tiktok','TikTok video','9:16',1080,1920,'Full-screen vertical video; keep important text clear of the edges.'),
 format('instagram-reel','instagram','Instagram Reel / Story','9:16',1080,1920,'Vertical video; Reel is the supported direct video post type.'),
 format('instagram-feed','instagram','Instagram portrait feed','4:5',1080,1350,'Portrait feed framing.'),
 format('instagram-square','instagram','Instagram square feed','1:1',1080,1080,'Square feed framing.'),
 format('facebook-reel','facebook','Facebook Reel / Story','9:16',1080,1920,'Full-screen vertical video; Reel is the supported direct video post type.'),
 format('facebook-feed','facebook','Facebook portrait feed','4:5',1080,1350,'Portrait feed framing for manual sharing.'),
 format('facebook-wide','facebook','Facebook landscape','16:9',1920,1080,'Wide video framing for manual sharing.'),
 format('x-wide','x','X landscape video','16:9',1920,1080,'Wide framing for a post.'),
 format('x-portrait','x','X vertical video','9:16',1080,1920,'Vertical framing for a post.'),
 format('youtube-short','youtube','YouTube Shorts','9:16',1080,1920,'Vertical short-form video.'),
 format('youtube-wide','youtube','YouTube video','16:9',1920,1080,'Landscape video.'),
 format('threads-portrait','threads','Threads portrait feed','4:5',1080,1350,'Portrait framing for a post.'),
 format('threads-vertical','threads','Threads vertical video','9:16',1080,1920,'Full-screen vertical composition.'),
 format('linkedin-wide','linkedin','LinkedIn landscape','16:9',1920,1080,'Wide video framing for a professional post.'),
 format('linkedin-square','linkedin','LinkedIn square feed','1:1',1080,1080,'Square feed framing.'),
 format('pinterest-pin','pinterest','Pinterest video Pin','9:16',1080,1920,'Vertical video Pin composition.'),
 format('pinterest-square','pinterest','Pinterest square Pin','1:1',1080,1080,'Square Pin composition.'),
 format('snapchat-spotlight','snapchat','Snapchat Story / Spotlight','9:16',1080,1920,'Full-screen vertical video.')
]);
export function getSocialPreset(id){return socialPresets.find(p=>p.id===id)||null;}
export function presetsForChannel(channel){return socialPresets.filter(p=>p.channel===channel);}
export function resolveSocialPreset(channel,id){const preset=getSocialPreset(id);return preset?.channel===channel?preset:presetsForChannel(channel)[0]||null;}
export function presetDescription(p){return p?p.ratio+' · '+p.width+' × '+p.height+' · MP4 recommended. '+p.tip:'';}
export function cssRatio(ratio){return ratio.replace(':',' / ');}
