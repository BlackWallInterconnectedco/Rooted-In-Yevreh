// Parse a datetime-local value in the device zone, without silently normalizing DST transitions.
const MINUTE=60_000;
export const editorialTimeZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
export function scheduleLabel(instant,zone=editorialTimeZone(),locale=undefined){
 const date=new Date(instant);
 const label=new Intl.DateTimeFormat(locale,{timeZone:zone,year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'longOffset'}).format(date);
 return label+' ('+zone+')';
}
export function reviewSchedule(value,{now=Date.now(),locale}={}){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return {error:'Choose a date and time.'};
 const picked=new Date(value);
 const wall=Date.parse(value+'Z');
 if(!Number.isFinite(wall)||new Date(wall).toISOString().slice(0,16)!==value)return {error:'Choose a valid date and time.'};
 // Sample nearby offsets, then require exact wall-clock agreement. This covers
 // non-hour offsets and half-hour transitions rather than assuming a one-hour jump.
 const offsets=new Set();
 for(let hour=-36;hour<=36;hour++)offsets.add(new Date(wall+hour*60*MINUTE).getTimezoneOffset());
 const matches=[];
 for(const offset of offsets){
  const ms=wall+offset*MINUTE;
  if(new Date(ms).getTimezoneOffset()===offset)matches.push(ms);
 }
 if(!matches.length)return {error:'That local time is skipped when the clocks change. Choose another time.'};
 if(matches.length!==1)return {error:'That local time occurs twice when the clocks change. Choose another time.'};
 const ms=matches[0];
 if(ms!==picked.getTime()||ms<=now||ms>now+366*24*60*MINUTE)return {error:'Choose a future date and time within the next year.'};
 const zone=editorialTimeZone(),iso=new Date(ms).toISOString();
 return {iso,label:scheduleLabel(iso,zone,locale)};
}
