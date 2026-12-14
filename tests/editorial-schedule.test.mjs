import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const moduleURL=new URL('../assets/editorial-schedule.mjs',import.meta.url).href;
function check(TZ,values){
 const script='import {reviewSchedule} from '+JSON.stringify(moduleURL)+';console.log(JSON.stringify('+JSON.stringify(values)+'.map(value=>reviewSchedule(value,{now:Date.parse("2027-01-01Z"),locale:"en-US"}))));';
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',script],{env:{...process.env,TZ},encoding:'utf8'}));
}
test('Eastern skips nonexistent and refuses repeated times; accepted time has an offset and frozen UTC',()=>{
 const [skip,repeat,ok,bad]=check('America/New_York',['2027-03-14T02:30','2027-11-07T01:30','2027-03-14T03:30','2027-02-31T11:00']);
 assert.match(skip.error,/skipped/);
 assert.match(repeat.error,/twice/);
 assert.equal(ok.iso,'2027-03-14T07:30:00.000Z');
 assert.match(ok.label,/GMT-04:00 \(America\/New_York\)/);
 assert.match(bad.error,/valid/);
});
test('half-hour DST and 45-minute zone are handled',()=>{
 const [skip,repeat]=check('Australia/Lord_Howe',['2027-10-03T02:15','2027-04-04T01:45']);
 assert.match(skip.error,/skipped/);
 assert.match(repeat.error,/twice/);
 const [ok]=check('Asia/Kathmandu',['2027-01-02T11:30']);
 assert.equal(ok.iso,'2027-01-02T05:45:00.000Z');
 assert.match(ok.label,/GMT\+05:45/);
});
