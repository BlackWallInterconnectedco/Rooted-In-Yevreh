// Repair the missing finite duration in locally recorded WebM files.
// Only an Info element in our own MediaRecorder output is changed; encoded tracks remain byte-identical.
const SEGMENT=0x18538067, INFO=0x1549a966, SCALE=0x2ad7b1, DURATION=0x4489, SEEK_HEAD=0x114d9b74, CUES=0x1c53bb6b, CLUSTER=0x1f43b675;
function vint(bytes,pos,isId=false){
 const first=bytes[pos];if(!first)throw Error('Invalid WebM element.');
 let n=1,marker=128;while(!(first&marker)){marker>>=1;n++;}
 if(n>8||pos+n>bytes.length||isId&&n>4)throw Error('Invalid WebM element size.');
 let value=BigInt(isId?first:first&(marker-1));for(let i=1;i<n;i++)value=(value<<8n)|BigInt(bytes[pos+i]);
 const unknown=!isId&&value===(1n<<BigInt(7*n))-1n;
 if(value>BigInt(Number.MAX_SAFE_INTEGER)&&!unknown)throw Error('WebM element exceeds local limits.');
 return {value:Number(value),n,unknown};
}
function element(b,pos,limit){
 const id=vint(b,pos,true),size=vint(b,pos+id.n),start=pos+id.n+size.n,end=size.unknown?limit:start+size.value;
 if(start>limit||end>limit||end<start)throw Error('Invalid WebM segment bounds.');
 return {id:id.value,pos,start,end,size,idWidth:id.n};
}
function sizeBytes(n,min=1){
 for(let width=min;width<=8;width++){
  const x=BigInt(n);if(x>=(1n<<BigInt(7*width))-1n)continue;
  let value=x|(1n<<BigInt(7*width));const b=new Uint8Array(width);for(let i=width-1;i>=0;i--){b[i]=Number(value&255n);value>>=8n;}return b;
 }
 throw Error('WebM output exceeds bounds.');
}
function concatenate(...parts){const out=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;}
export function patchRecordedWebm(bytes,seconds){
 if(!(bytes instanceof Uint8Array)||!Number.isFinite(seconds)||seconds<=0||seconds>185)throw Error('Invalid WebM output duration.');
 let segment;for(let at=0;at<bytes.length;){const e=element(bytes,at,bytes.length);if(e.id===SEGMENT){segment=e;break;}if(e.size.unknown)break;at=e.end;}
 if(!segment)throw Error('The recorded WebM segment is missing.');
 let info,indexed=false;
 for(let at=segment.start;at<segment.end;){const e=element(bytes,at,segment.end);if(e.id===INFO)info=e;if(e.id===SEEK_HEAD||e.id===CUES)indexed=true;if(e.id===CLUSTER&&e.size.unknown)break;if(e.size.unknown)throw Error('Unsupported WebM layout.');at=e.end;}
 if(!info||info.size.unknown)throw Error('WebM metadata is missing.');
 let scale=1000000,duration;
 for(let at=info.start;at<info.end;){const e=element(bytes,at,info.end);if(e.size.unknown)throw Error('Invalid WebM Info.');
  if(e.id===SCALE){if(e.end-e.start<1||e.end-e.start>8)throw Error('Invalid WebM time scale.');let x=0;for(let i=e.start;i<e.end;i++)x=x*256+bytes[i];if(!Number.isSafeInteger(x)||x<=0)throw Error('Invalid WebM time scale.');scale=x;}
  if(e.id===DURATION){duration=e;}
  at=e.end;
 }
 const ticks=seconds*1e9/scale;if(!Number.isFinite(ticks)||ticks<=0)throw Error('Invalid WebM duration ticks.');
 if(duration){const output=bytes.slice(),view=new DataView(output.buffer,output.byteOffset,output.byteLength),length=duration.end-duration.start;if(length===4)view.setFloat32(duration.start,ticks);else if(length===8)view.setFloat64(duration.start,ticks);else throw Error('Unsupported WebM duration format.');return output;}
 // Inserting bytes into an indexed file would shift its seek offsets. Refuse rather than damage it.
 if(indexed)throw Error('Cannot safely repair indexed WebM output. Try a different browser export format.');
 const d=new Uint8Array(11);d.set([0x44,0x89,0x88]);new DataView(d.buffer).setFloat64(3,ticks);
 const newInfo=concatenate(bytes.subarray(info.pos,info.pos+info.idWidth),sizeBytes(info.end-info.start+d.length,info.size.n),bytes.subarray(info.start,info.end),d);
 const payload=concatenate(bytes.subarray(segment.start,info.pos),newInfo,bytes.subarray(info.end,segment.end));
 const segmentHeader=segment.size.unknown?bytes.subarray(segment.pos,segment.start):concatenate(bytes.subarray(segment.pos,segment.pos+segment.idWidth),sizeBytes(payload.length,segment.size.n));
 return concatenate(bytes.subarray(0,segment.pos),segmentHeader,payload,bytes.subarray(segment.end));
}
