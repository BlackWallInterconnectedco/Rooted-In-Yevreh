import React, {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';

const records={
 Meetings:['name','email','purpose','requested_date','requested_time','timezone','status'],
 Messages:['name','email','message','status','created_at'],
 Subscribers:['email','status','consent_at']
};
function Go({tab,children}){return <button type="button" className="secondary" data-go={tab}>{children}</button>;}
function Hero(){return <section className="hero" aria-labelledby="studioWelcome"><div><div className="eyebrow">Your creative sanctuary</div><h1 id="studioWelcome">Welcome to your studio.</h1><p>Faith. Creativity. Conversation. Community.</p></div></section>;}
function Overview({owner,test,totals}){
 const [counts,setCounts]=useState({});
 useEffect(()=>{
  let current=true;
  for(const [tab,request] of Object.entries(totals))request.then(value=>{if(current)setCounts(last=>({...last,[tab]:value}));});
  return ()=>{current=false;};
 },[totals]);
 return <><Hero/>{owner?<><p className="muted">{test?'Test website activity · read only':'Website activity · read only'}</p>
 <div className="stats">{Object.keys(records).map(tab=><article className="tile" key={tab}>{tab}<strong>{counts[tab]??'…'}</strong><Go tab={tab}>View {tab.toLowerCase()}</Go></article>)}</div>
 <section className="panel"><h2>Creative tools</h2><Go tab="Creator Studio">Open Creator Studio</Go></section></>:
 <section className="panel"><h2>Private content workspace</h2><p>Visitor records are restricted to the owner.</p><Go tab="Creator Studio">Open Creator Studio</Go></section>}</>;
}
function Records({tab,test,request}){
 const [offset,setOffset]=useState(0);
 const [page,setPage]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  let current=true;
  setPage(null);setError('');
  request(tab,offset).then(payload=>{if(current)setPage(payload);},err=>{if(current)setError(err.message);});
  return ()=>{current=false;};
 },[tab,offset,request]);
 const cols=records[tab];
 return <><h1>{tab}</h1><p className="muted">{test?'Test records · read only':'Website records · read only'}</p>
 {error?<p role="alert">{error}</p>:!page?<p role="status">Loading authorized records…</p>:<section className="panel">
 <div className="table-wrap"><table><thead><tr>{cols.map(col=><th key={col} scope="col">{col.replaceAll('_',' ')}</th>)}</tr></thead>
 <tbody>{page.rows.map((row,i)=><tr key={row.id??i}>{cols.map(col=><td key={col}>{String(row[col]??'—')}</td>)}</tr>)}</tbody></table></div>
 {!page.rows.length&&<p className="empty">No records found.</p>}
 <div className="toolbar"><button className="secondary" disabled={!offset} onClick={()=>setOffset(offset-50)}>Previous</button>
 <span>Records {page.rows.length?offset+1:0}–{offset+page.rows.length}</span>
 <button className="secondary" disabled={page.rows.length<50||(page.total!=null&&offset+50>=page.total)} onClick={()=>setOffset(offset+50)}>Next</button></div></section>}</>;
}
export function mountDashboard(view,{tab,owner,test,totals,api}){
 const root=createRoot(view);
 const content=tab==='Overview'?<Overview owner={owner} test={test} totals={totals}/>:owner&&Object.hasOwn(records,tab)?<Records tab={tab} test={test} request={(tab,offset)=>api({tab,offset})}/>:null;
 root.render(<div data-react-dashboard>{content}</div>);
 return ()=>root.unmount();
}
