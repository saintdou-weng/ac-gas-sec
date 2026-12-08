/* One visit row keeps the original entry and exit timestamps. Older one-event rows are still readable. */
(function(g){
'use strict';
const text=v=>String(v??'').trim();
const token=v=>text(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
const pageKind=r=>r.kind==='wh'?'warehouse':r.kind==='fk'?'forklift':r.kind==='gen'?'generator':'gate';
const live=r=>r&&r._type!=='scan'&&!r._deleted&&!r._del;
function stamps(r){
  if(r.kind==='gen')return {inDate:r.start?r.date:'',inTime:r.start||'',outDate:r.end?(r.endDate||(r.start&&r.end<r.start?nextDay(r.date):r.date)):'',outTime:r.end||''};
  if(r.visit)return {inDate:r.inTime?(r.inDate||r.date):'',inTime:r.inTime||'',outDate:r.outTime?(r.outDate||r.date):'',outTime:r.outTime||''};
  if(r.dir==='out')return {inDate:'',inTime:'',outDate:r.date,outTime:r.time||''};
  return {inDate:r.date,inTime:r.time||'',outDate:'',outTime:''};
}
function nextDay(d){
  const at=Date.parse(d+'T12:00:00Z');
  return Number.isFinite(at)?new Date(at+86400000).toISOString().slice(0,10):'';
}
const employeeId=v=>token(v).replace(/^0+(?=\d)/,'');
const clock=v=>text(v).replace(/:00$/,(all,at,s)=>s.length===8?'':all);
function identity(r){
  const emp=employeeId(r.emp),plate=token(r.plate),pass=token(r.pass),name=token(r.name);
  if(r.kind==='fk')return [plate.replace(/^(?:forklift|fk|叉車)0*/,'').replace(/^0+(?=\d)/,''),emp||name].join('|');
  if(pageKind(r)==='warehouse')return emp||name;
  return [plate,emp||pass||name||(!plate?token(r.visitorType):'')].join('|');
}
function forkliftFactory(row){
  return /^(factory\s*b|b\s*廠|b|廠\s*b)$/i.test(text(row.place))?'factoryB':'factoryA';
}
const scope=r=>[pageKind(r),pageKind(r)==='warehouse'?r.place:r.kind==='fk'?forkliftFactory(r):'',identity(r)].join('|');
const sameScope=(a,b)=>scope(a)===scope(b);
function side(row,k){
  const s=stamps(row),time=clock(s[k+'Time']);
  return time?s[k+'Date']+' '+time:'';
}
function match(a,b){
  if(!sameScope(a,b))return false;
  const start=side(a,'in'),otherStart=side(b,'in'),end=side(a,'out'),otherEnd=side(b,'out');
  return start&&otherStart?start===otherStart:!!(end&&end===otherEnd);
}
function within(row,range){
  const s=stamps(row);
  return [s.inDate,s.outDate,row.date].some(d=>d&&d>=range.from&&d<=range.to);
}
function applyVisit(row){
  return {...row,visit:true,date:row.inTime?row.inDate:row.outDate,time:row.inTime||row.outTime,dir:row.inTime?'in':'out'};
}
function chronological(row){
  return !!(row.inTime||row.outTime)&&(!row.inTime||!row.outTime||
    row.inDate+' '+clock(row.inTime)<=row.outDate+' '+clock(row.outTime));
}
function distinctRows(rows){
  const events=new Set();
  for(const r of rows){
    if(!r.visit||!r.inTime||!r.outTime)continue;
    for(const k of ['in','out'])events.add(JSON.stringify([scope(r),k,side(r,k)]));
  }
  return rows.filter(r=>{
    if(r.visit||!r.dir)return true;
    return !events.has(JSON.stringify([scope(r),r.dir,side(r,r.dir)]));
  });
}
const api={text,token,employeeId,pageKind,live,stamps,nextDay,identity,scope,match,within,applyVisit,chronological,distinctRows,side,forkliftFactory};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.SECAccessModel=api;
})(typeof window==='undefined'?globalThis:window);
