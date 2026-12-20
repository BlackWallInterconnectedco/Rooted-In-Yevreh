import test from 'node:test';import assert from 'node:assert/strict';
import {patchRecordedWebm} from '../assets/webm-duration.mjs';
const b=(...xs)=>Uint8Array.from(xs),concat=(...parts)=>Uint8Array.from(parts.flatMap(x=>Array.from(x)));
const seg=b(0x18,0x53,0x80,0x67,0xff),info=b(0x15,0x49,0xa9,0x66,0x87,0x2a,0xd7,0xb1,0x83,0x0f,0x42,0x40),cluster=b(0x1f,0x43,0xb6,0x75,0x83,0xe7,0x81,0);
test('repairs duration in unindexed recorder output without altering cluster data',()=>{
 const original=concat(seg,info,cluster);const out=patchRecordedWebm(original,2);
 assert.equal(out.length,original.length+11);assert.equal(out[9],0x92);assert.deepEqual(out.slice(-cluster.length),cluster);
 const field=out.findIndex((v,i)=>v===0x44&&out[i+1]===0x89&&out[i+2]===0x88);assert.ok(field>0);
 assert.equal(new DataView(out.buffer).getFloat64(field+3),2000);
 const second=patchRecordedWebm(out,1.25);assert.equal(second.length,out.length);assert.equal(new DataView(second.buffer).getFloat64(field+3),1250);
});
test('known segment sizes are recalculated; indexed or malformed media fail safely',()=>{
 const known=concat(b(0x18,0x53,0x80,0x67,0x80+info.length+cluster.length),info,cluster);
 assert.equal(patchRecordedWebm(known,1)[4],0x80+info.length+cluster.length+11);
 assert.throws(()=>patchRecordedWebm(concat(seg,b(0x11,0x4d,0x9b,0x74,0x80),info,cluster),1),/indexed/);
 assert.throws(()=>patchRecordedWebm(b(0,0,0),1));assert.throws(()=>patchRecordedWebm(known,Infinity));
});
