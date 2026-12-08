/* Roster-first attendance suggestions; no cloud writes. */
(function(g){
const clean=v=>String(v??'').trim(),id=v=>{const x=clean(v).toUpperCase().replace(/\s+/g,'');return /^A?0*\d+$/.test(x)?String(Number(x.replace(/^A/,''))):x;};
const keys=p=>[p?._attKey,p?.empId,p?.id,p?.name].filter(Boolean).map(id);
const matches=(p,k,r)=>keys(p).some(v=>[k,...keys(r)].map(id).includes(v));
const shift=v=>/^(A|B|D|DAY|MORNING)$/i.test(clean(v))?'A':/^(C|N|NIGHT)$/i.test(clean(v))?'C':'';
const code=v=>{const x=clean(v).toUpperCase();return /^(D|N|DAY|NIGHT|W|WORK)$/.test(x)?'W':/^(R|REST|OFF|DAY OFF)$/.test(x)?'R':/^(O|OT)$/.test(x)?'O':/^(L|LEAVE)$/.test(x)?'L':/^(A|ABSENT)$/.test(x)?'A':/^(H|HOLIDAY)$/.test(x)?'H':'';};
function plan(day,people,month,roster,raw){
 const dd=day.slice(8),out=[];
 for(const p of people||[]){
  if(p._archived||p.status&&p.status!=='active'||p.joinDate&&p.joinDate>day||p.resignDate&&p.resignDate<=day)continue;
  const k=String(p._attKey||p.empId||p.name||p.id),matchesRows=Object.entries(month||{}).filter(([a])=>matches(p,a));
  if(matchesRows.some(([,row])=>code(row?.[dd]||row?.[String(+dd)])))continue;
  const punch=(raw||[]).filter(r=>r.date===day&&matches(p,'',r));
  const pc=[...new Set(punch.map(r=>code(r.status)||(!r.status&&(r.inTime||r.outTime)?'W':'')).filter(Boolean))];
  const rs=Object.entries(roster||{}).filter(([a,r])=>matches(p,a,r));
  if(rs.length>1||pc.length>1)continue;
  const r=rs[0]?.[1],v=r?.days?.[dd]??r?.days?.[String(+dd)],c=code(v);
  if(clean(v)&&!c&&!pc.length)continue;
  if(punch.length&&!pc.length)continue;
  const result=pc[0]||c||'W',dailyShift=shift(punch.find(x=>shift(x.shift))?.shift)||(/^(D|DAY|N|NIGHT)$/i.test(clean(v))?shift(v):'')||shift(r?.shift)||shift(p.shift);
  out.push({key:matchesRows[0]?.[0]||k,code:result,shift:dailyShift,source:pc.length?'punch':c?'roster':'assumed',day,person:p});
 }
 return out;
}
const api={plan,shift,code,matches};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.SECAttendanceFill=api;
})(typeof window!=='undefined'?window:globalThis);
