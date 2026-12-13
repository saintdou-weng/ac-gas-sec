/* Patrol scheduling and recorded manual rounds. Scheduled times never create attendance. */
(function (g) {
  'use strict';
  const clean=v=>String(v??'').trim();
  const key=v=>clean(v).normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
  const minutes=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?+s.slice(0,2)*60+ +s.slice(3):null;
  const hm=n=>[Math.floor(n/60)%24,n%60].map(x=>String(x).padStart(2,'0')).join(':');
  function offset(day,n){
    return new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
  }
  function validDate(s){
    if(!/^20\d{2}-\d\d-\d\d$/.test(s))return false;
    const d=new Date(s+'T00:00:00Z');
    return !isNaN(d)&&d.toISOString().slice(0,10)===s;
  }
  const validTime=s=>minutes(s)!==null;
  const emptyRule=()=>({dayStart:'06:00',nightStart:'18:00',D:{mode:'off',min:0,times:[]},N:{mode:'off',min:0,times:[]}});
  function ruleFor(rules,day){
    const effective=Object.keys(rules||{}).filter(d=>d<=day).sort().pop();
    return effective?rules[effective]:null;
  }
  function shiftFor(time,rule){
    const n=minutes(time),d=minutes(rule.dayStart),e=minutes(rule.nightStart);
    return n>=d&&n<e?'D':'N';
  }
  const staffKey=p=>key(p.empId||p.id);
  function shiftBounds(rule,sh){
    const day=minutes(rule.dayStart),night=minutes(rule.nightStart);
    return sh==='D'?[day,night]:[night,1440+day];
  }
  function windowFor(rule,sh,cfg){
    const [begin,finish]=shiftBounds(rule,sh);
    const toShift=n=>n!==null&&sh==='N'&&n<begin?n+1440:n;
    const start=cfg.from?toShift(minutes(cfg.from)):begin;
    const end=cfg.to?toShift(minutes(cfg.to)):finish;
    return start===null||end===null||start<begin||end>finish||start>=end?null:[start,end];
  }
  function shiftContext(rules,day,time){
    const prior=offset(day,-1),prev=ruleFor(rules,prior)||emptyRule();
    if(validTime(time)&&minutes(time)<minutes(prev.dayStart))return {day:prior,shift:'N',rule:prev};
    const rule=ruleFor(rules,day)||emptyRule();
    return {day,shift:shiftFor(time||rule.dayStart,rule),rule};
  }
  const pointGuards=(p,shift)=>p.guardsByShift?.[shift]||p.guards||[];
  function assignedPoints(sites,day,shift,guardId,fallback){
    const plan=ruleFor(sites,day);
    if(!plan||!Array.isArray(plan.points)||!plan.points.length)return fallback;
    return plan.points.filter(p=>(p.shifts||['D','N']).includes(shift)&&
      (!pointGuards(p,shift).length||!guardId||pointGuards(p,shift).some(id=>key(id)===key(guardId))));
  }
  function shiftIds(plan,shift){
    const team=plan?.teams?.[shift]||[];
    if(!team.length)return [];
    return [...new Set([...team,...(plan?.points||[]).filter(p=>(p.shifts||['D','N']).includes(shift)).flatMap(p=>pointGuards(p,shift))].map(key))];
  }
  function guardTarget(rule,shift,value){
    const from=clean(value.from),to=clean(value.to),min=Number(value.min||1);
    if(!Number.isInteger(min)||min<1||min>12||!windowFor(rule,shift,{from,to}))return null;
    return {mode:'hour',min,from,to};
  }
  function normalizeRule(input){
    const dayStart=clean(input.dayStart),nightStart=clean(input.nightStart);
    if(!validTime(dayStart)||!validTime(nightStart)||minutes(dayStart)>=minutes(nightStart))return null;
    const rule={dayStart,nightStart};
    for(const sh of ['D','N']){
      const r=input[sh]||{},mode=r.mode,min=Number(r.min);
      if(!['off','shift','hour','times'].includes(mode))return null;
      const times=[...new Set((Array.isArray(r.times)?r.times:clean(r.times).split(/[\s,，、]+/)).filter(Boolean))].sort();
      if(mode==='times'&&(!times.length||times.some(t=>!validTime(t)||shiftFor(t,rule)!==sh)))return null;
      if((mode==='hour'||mode==='shift')&&(!Number.isInteger(min)||min<1||min>(mode==='hour'?12:99)))return null;
      const from=mode==='hour'?clean(r.from):'',to=mode==='hour'?clean(r.to):'';
      if(mode==='hour'&&!windowFor(rule,sh,{from,to}))return null;
      rule[sh]={mode,min:mode==='hour'||mode==='shift'?min:0,times:mode==='times'?times:[]};
      if(from)rule[sh].from=from;
      if(to)rule[sh].to=to;
    }
    return rule;
  }
  const stamp=(day,time)=>day+' '+time;
  const nameKey=r=>[r.date,r.time,key(r.guard)].join('|');
  const eventKey=r=>r.round?.confirmation?.slot?'shift-confirmed|'+r.round.confirmation.slot:r.guardId?[r.date,r.time,'id:'+key(r.guardId)].join('|'):nameKey(r);
  const sameEvent=(a,b)=>a.round?.confirmation?.slot||b.round?.confirmation?.slot?!!a.round?.confirmation?.slot&&a.round.confirmation.slot===b.round?.confirmation?.slot:a.date===b.date&&a.time===b.time&&(a.guardId&&b.guardId?key(a.guardId)===key(b.guardId):key(a.guard)===key(b.guard));
  function actualRounds(manual,wand,isComplete){
    const records=[],seen=new Set();
    const allManual=(manual||[]).filter(r=>r.round&&r.round.points?.length>0&&r.round.points.every(p=>p.checked));
    const countRows=(manual||[]).filter(r=>r.round?.confirmation?.timeBasis==='shift-total');
    const batches=allManual.filter(r=>!r.round.confirmation),attested=allManual.filter(r=>r.round.confirmation&&r.round.confirmation.timeBasis!=='shift-total');
    const byName=new Map();
    for(const r of batches){
      const k=nameKey(r),matches=byName.get(k)||new Set();
      matches.add(eventKey(r));byName.set(k,matches);
    }
    const add=(r,source)=>{
      if(!validDate(r.date)||!validTime(r.time)||!clean(r.guard))return;
      const id=eventKey(r);
      if(seen.has(id))return;
      seen.add(id);records.push({...r,source});
    };
    const matched=new Set();
    (wand||[]).filter(isComplete).forEach(r=>{
      const event={date:r.date,time:r.start.slice(11,16),guard:r.g},named=nameKey(event);
      if(byName.get(named)?.size===1)matched.add([...byName.get(named)][0]);
      add(event,'wand');
    });
    batches.filter(r=>!matched.has(eventKey(r))).forEach(r=>add(r,'manual'));
    // Later real scans replace the count contribution of attestations in the same window.
    const counted=new Set(),groups=new Map(),real=records.slice();
    for(const r of attested){const c=r.round.confirmation,k=c.windowStart+'|'+c.windowEnd;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
    for(const list of groups.values()){
      const c=list[0].round.confirmation;
      let realCount=0;
      real.forEach((r,i)=>{const t=stamp(r.date,r.time);if(!counted.has(i)&&t>=c.windowStart&&t<c.windowEnd){counted.add(i);realCount++;}});
      list.sort((a,b)=>eventKey(a).localeCompare(eventKey(b))).slice(0,Math.max(0,Math.max(...list.map(r=>Number(r.round.confirmation.target)||0))-realCount)).forEach(r=>add(r,'manual'));
    }
    // Count-only attestations are shift totals. Expand only for aggregate reporting;
    // never represent their reference time as a wand scan or hourly coverage.
    const countSeen=new Set(),known=records.slice();
    for(const r of countRows.slice().sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))){
      const c=r.round.confirmation,slot=c.slot;if(!slot||countSeen.has(slot))continue;countSeen.add(slot);
      const actual=known.filter(x=>sameGuard(x,r)&&stamp(x.date,x.time)>=c.windowStart&&stamp(x.date,x.time)<c.windowEnd).length;
      const count=Math.max(0,Math.min(99,Number(c.count)||0)-actual);
      for(let j=0;j<count;j++)add({...r,countOnly:true,round:{...r.round,confirmation:{...c,slot:slot+'#'+j}}},'manual');
    }
    return records.sort((a,b)=>stamp(a.date,a.time).localeCompare(stamp(b.date,b.time)));
  }
  const sameGuard=(a,b)=>a.guardId&&b.guardId?key(a.guardId)===key(b.guardId):key(a.guard)===key(b.guard);
  function coverage(rule,day,shift,events,asOf){
    const cfg=rule[shift];
    const [begin,finish]=(cfg.mode==='hour'&&windowFor(rule,shift,cfg))||shiftBounds(rule,shift);
    const day2=offset(day,1);
    const moment=n=>stamp(n<1440?day:day2,hm(n));
    const totalOnly=events.filter(r=>r.countOnly&&(r.shiftDate||r.date)===day&&r.shift===shift).length;
    const slots=events.filter(r=>{
      const dt=stamp(r.date,r.time);return !r.countOnly&&dt>=moment(begin)&&dt<moment(finish);
    }).map(r=>({r,m:minutes(r.time)+(r.date===day?0:1440)}));
    if(cfg.mode==='off')return {target:0,actual:slots.length+totalOnly,met:0,due:0,countOnly:totalOnly,rows:[]};
    if(cfg.mode==='shift')return {target:cfg.min,actual:slots.length+totalOnly,met:Math.min(cfg.min,slots.length+totalOnly),due:asOf>=moment(finish)?cfg.min:0,countOnly:totalOnly,rows:[]};
    const rows=[];
    if(cfg.mode==='hour'){
      for(let start=begin;start<finish;start+=60){
        const end=Math.min(start+60,finish);
        const n=slots.filter(r=>r.m>=start&&r.m<end).length;
        rows.push({date:start<1440?day:day2,time:hm(start),end:hm(end),target:cfg.min,actual:n,due:asOf>=moment(end)});
      }
    }else{
      const starts=cfg.times.map(time=>minutes(time)).map(n=>n<begin?n+1440:n).sort((a,b)=>a-b);
      const used=new Set();
      for(const start of starts){
        const index=slots.findIndex((x,i)=>!used.has(i)&&Math.abs(x.m-start)<=10);
        if(index>=0)used.add(index);
        rows.push({date:start<1440?day:day2,time:hm(start),end:'',target:1,actual:index>=0?1:0,due:asOf>=moment(Math.min(finish,start+10))});
      }
    }
    return {target:rows.reduce((n,r)=>n+r.target,0),actual:slots.length+totalOnly,countOnly:totalOnly,
      met:rows.reduce((n,r)=>n+Math.min(r.target,r.actual),0),
      due:rows.filter(r=>r.due).reduce((n,r)=>n+Math.max(0,r.target-r.actual),0),rows};
  }


  /* One shift attestation: planned times and rotation are references, not measured scan evidence. */
  function batchWindows(rule,day,sh,asOf){
    const cfg=rule[sh],bounds=(cfg.mode==='hour'&&windowFor(rule,sh,cfg))||shiftBounds(rule,sh),[begin,finish]=bounds;
    const at=n=>stamp(n<1440?day:offset(day,1),hm(n));
    const windows=[];
    if(cfg.mode==='hour'){
      for(let n=begin;n<finish;n+=60){const end=Math.min(n+60,finish);windows.push({start:at(n),end:at(end),target:cfg.min,anchor:n,length:end-n,due:asOf>=at(end)});}
    }else if(cfg.mode==='shift'){
      windows.push({start:at(begin),end:at(finish),target:cfg.min,anchor:begin,length:finish-begin,due:asOf>=at(finish)});
    }else if(cfg.mode==='times'){
      for(const t of cfg.times){let n=minutes(t);if(n<begin)n+=1440;const a=Math.max(begin,n-10),b=Math.min(finish,n+11);windows.push({start:at(a),end:at(b),target:1,anchor:n,length:1,due:asOf>=at(b)});}
    }
    return windows.sort((a,b)=>a.start.localeCompare(b.start));
  }
  function batchPlan(rule,day,sh,asOf,events,issues){
    const used=new Set();
    return batchWindows(rule,day,sh,asOf).map(w=>{
      const matches=events.filter((r,i)=>{if(used.has(i))return false;const t=stamp(r.date,r.time);if(t<w.start||t>=w.end)return false;used.add(i);return true;});
      const blocked=(issues||[]).some(r=>stamp(r.date,r.time)>=w.start&&stamp(r.date,r.time)<w.end);
      const remaining=Math.max(0,w.target-matches.length);
      return {...w,actual:matches.length,remaining,blocked,eligible:w.due&&!blocked&&remaining>0};
    });
  }


  const twoShift=v=>/^(a|b|d|day|day shift|morning|afternoon|日班|早班|午班|中班|វេនថ្ងៃ)$/i.test(clean(v))?'D':/^(c|n|night|night shift|夜班|វេនយប់)$/i.test(clean(v))?'N':'';
  const empKey=v=>{const k=key(v);return /^a?\d+$/.test(k)?k.replace(/^a/,'').replace(/^0+(?=\d)/,''):k;};
  const gatePost=v=>/front\s*gate|main\s*gate|大門|正門|ច្រកធំ|ច្រកមុខ/i.test(clean(v));
  function attendanceTeam(day,sh,staff,rows,raw,info,schedule={}){
    const m=day.slice(0,7),d=day.slice(8),month=rows[m]||{};
    const active=(staff||[]).filter(p=>!gatePost(p.post));
    const result=[],unknown=[];
    for(const p of active){
      const aliases=[p.empId,p.id,p.name,p._attKey].filter(Boolean).map(empKey);
      const matches=k=>aliases.includes(empKey(k));
      const ks=Object.keys(month).filter(k=>matches(k));const k=ks.find(k=>clean(month[k]?.[d]||month[k]?.[String(Number(d))]))??ks[0];
      const code=k===undefined?'':clean(month[k]?.[d]||month[k]?.[String(Number(d))]).toUpperCase();
      const punches=(raw||[]).filter(r=>r.date===day&&(matches(r.empId)||matches(r.name)));
      const working=punches.filter(r=>/^[WO]$/.test(clean(r.status).toUpperCase())||(!r.status&&(r.inTime||r.outTime)));
      const planned=Object.entries(schedule[m]||{}).filter(([k,r])=>matches(k)||matches(r?.empId)||matches(r?.id)||matches(r?.name));const rv=planned.length===1?clean(planned[0][1]?.days?.[d]||planned[0][1]?.days?.[String(Number(d))]).toUpperCase():'';
      const daily=twoShift(info?.[m+'|'+k]?.dayShift?.[d]);const rosterShift=daily||(/^(D|N|DAY|NIGHT)$/.test(rv)?twoShift(rv):'')||twoShift(p.shift||info?.[m+'|'+k]?.shift);
      const shifts=[...new Set(working.map(r=>twoShift(r.shift)).filter(Boolean))];
      const assigned=shifts.length===1?shifts[0]:rosterShift;
      if(assigned!==sh)continue;
      if(code&&!/^[WO]$/.test(code))continue;
      if(shifts.length>1){unknown.push(p);continue;}
      if(/^[WO]$/.test(code)||working.length)result.push(p);
      else if(!code&&!punches.length&&!/^(R|REST|OFF|L|LEAVE|A|ABSENT|H|HOLIDAY)$/.test(rv))unknown.push(p);
    }
    return {people:result,unknown};
  }


  // Averages are computed from observed complete patrols in Jul–Sep of the selected year.
  // No invented zero days; fallback is the same-shift mean per observed guard-day.
  function historySuggestions(events,rules,year,sh){
    const from=year+'-07-01',to=year+'-10-01',groups=new Map();
    for(const r of events||[]){
      if(r.countOnly||r.round?.confirmation||!validDate(r.date)||!validTime(r.time)||!clean(r.guard))continue;
      const c=shiftContext(rules,r.date,r.time);
      if(c.shift!==sh||c.day<from||c.day>=to)continue;
      const id=key(r.guard),k=id+'|'+c.day;
      groups.set(k,{id,count:(groups.get(k)?.count||0)+1});
    }
    const by=new Map();let total=0;
    for(const g of groups.values()){const v=by.get(g.id)||{sum:0,days:0};v.sum+=g.count;v.days++;by.set(g.id,v);total+=g.count;}
    return {by,shiftMean:groups.size?Math.round(total/groups.size):null,guardDays:groups.size};
  }
  function makeShiftDraft(day,sh,people,events,history,stored=[]){
    return {schemaVersion:1,status:'draft',date:day,attendanceDate:day,shift:sh,rows:people.map(p=>{
      const own=history.by.get(key(p.name)),suggested=own?Math.round(own.sum/own.days):history.shiftMean;
      const actual=events.filter(r=>sameGuard(r,{guardId:p.empId||p.id,guard:p.name})).length;
      const measured=events.filter(r=>!r.countOnly&&sameGuard(r,{guardId:p.empId||p.id,guard:p.name})).length;
      const saved=stored.find(r=>sameGuard(r,{guardId:p.empId||p.id,guard:p.name}));
      return {id:staffKey(p),guardId:p.empId||p.id,guard:p.name,suggested,source:own?'person':suggested===null?'none':'shift',samples:own?.days||history.guardDays,actual,measured,count:Math.max(measured,saved?.round?.confirmation?.count??Math.max(actual,suggested??0)),issue:saved?.status==='issue',note:saved?.note||'',photos:(saved?.photos||[]).slice(0,4),confirmed:!!saved};
    })};
  }


  function hourlyHistory(events,rules,year,sh){
    const days=new Map();
    for(const r of events||[]){
      if(r.countOnly||r.round?.confirmation||!validDate(r.date)||!validTime(r.time))continue;
      const c=shiftContext(rules,r.date,r.time);
      if(c.shift!==sh||c.day<year+'-07-01'||c.day>=year+'-10-01')continue;
      days.set(c.day,(days.get(c.day)||0)+1);
    }
    let hours=0,total=0;
    for(const [d,n] of days){const [a,b]=shiftBounds(ruleFor(rules,d)||emptyRule(),sh);hours+=(b-a)/60;total+=n;}
    return {days:days.size,hours,total,rate:hours?total/hours:null};
  }
  function hourlyDraft(day,sh,rule,history,people,events,asOf){
    const [begin,finish]=shiftBounds(rule,sh),cfg=rule[sh]||{},windows=[];
    const at=n=>stamp(n<1440?day:offset(day,1),hm(n));
    const legacy=events.some(r=>r.countOnly);
    const rate=history.rate??(cfg.mode==='hour'?cfg.min:cfg.mode==='shift'?cfg.min/((finish-begin)/60):null);
    for(let n=begin,i=0;n<finish;n+=60,i++){
      const end=Math.min(n+60,finish),start=at(n),stop=at(end);
      const actual=events.filter(r=>!r.countOnly&&stamp(r.date,r.time)>=start&&stamp(r.date,r.time)<stop).length;
      const target=rate===null?null:Math.max(0,Math.round((end-begin)/60*rate)-Math.round((n-begin)/60*rate));
      windows.push({start,end:stop,anchor:n,target,actual,count:Math.max(actual,target??0),due:asOf>=stop,guard:people.length?people[i%people.length]:null,legacy});
    }
    return {windows,rate,legacy};
  }

  if(typeof module!=='undefined'&&module.exports){
    module.exports={validDate,validTime,offset,ruleFor,shiftFor,emptyRule,normalizeRule,actualRounds,coverage,eventKey,sameEvent,shiftContext,assignedPoints,windowFor,guardTarget,pointGuards,shiftIds,batchWindows,batchPlan,attendanceTeam,twoShift,historySuggestions,makeShiftDraft,hourlyHistory,hourlyDraft};
    return;
  }

  const $=id=>document.getElementById(id);
  const E=v=>g.SEC.esc(v);
  const L=(...v)=>g.SEC.L(...v);
  const now=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Phnom_Penh',dateStyle:'short',timeStyle:'short',hourCycle:'h23'}).format(new Date()).replace(',','');
  const today=()=>now().slice(0,10);
  const LABELS={
    D:['日班','Day shift','វេនថ្ងៃ'],N:['夜班','Night shift','វេនយប់'],
    off:['未設定','Off','មិនបានកំណត់'],shift:['每班最低趟數','Minimum per shift','ចំនួនក្នុងមួយវេន'],
    hour:['每小時趟數','Rounds per hour','ជុំក្នុងមួយម៉ោង'],times:['指定時間','Scheduled times','ម៉ោងកំណត់']
  };
  const label=k=>L(...LABELS[k]);
  const escL=(...v)=>E(L(...v));
  let api,roster=[],busy=false,editing='',seq=0,triedRosterCloud=false;
  const btn=(id,...text)=>'<button type="button" class="btn sm gh" id="'+id+'">'+escL(...text)+'</button>';
  function route(day,shift,guardId){
    const points=api.points(day,shift,guardId);
    return points.map(p=>({...p,checked:false}));
  }



  let quickShift='D',quickNotice='',quickBusy=false,quickDraft=null,quickEdited=new Map(),hourEdits=new Map(),hourDay='',hourMode=true;
  let attRows={},attRaw=[],attInfo={},attSchedule={},attLoading=true,attCloudTried=false,attRemote=[];
  function currentDraft(day,sh){
    const rules=api.rules(),staff=guardsFor(day),att=attendanceTeam(day,sh,staff,attRows,attRaw,attInfo,attSchedule);
    const events=api.rounds(day).filter(r=>{const c=shiftContext(rules,r.date,r.time);return c.day===day&&c.shift===sh;});
    const history=historySuggestions(api.history?api.history():[],rules,day.slice(0,4),sh);
    const stored=api.countRecords?api.countRecords(day,sh):[];
    const candidates=att.people.concat(att.unknown.map(p=>({...p,_provisional:true})));const draft=makeShiftDraft(day,sh,candidates,events,history,stored);
    return {draft,att,events,history};
  }
  function renderQuick(){
    const host=$('patrolQuick'),planDate=$('patrolPlanDate');if(!host||!planDate)return;
    if(hourMode){renderHourly(host,planDate);return;}
    const day=planDate.value||offset(today(),-1),sh=quickShift,rules=api.rules(),rule=ruleFor(rules,day)||emptyRule();
    const {draft,att,events,history}=currentDraft(day,sh),scope=day+'|'+sh;
    if(quickDraft?.date!==day||quickDraft?.shift!==sh)quickEdited.clear();
    for(const r of draft.rows){const old=quickEdited.get(r.id);if(old)Object.assign(r,old);}
    quickDraft=draft;
    const [begin,finish]=shiftBounds(rule,sh),until=stamp(finish<1440?day:offset(day,1),hm(finish)),finished=now()>=until;
    const route=api.chips(day),total=draft.rows.reduce((n,r)=>n+r.count,0),cov=coverage(rule,day,sh,events,now());
    const noHistory=draft.rows.some(r=>r.suggested===null&&!r.confirmed&&!r.actual&&!quickEdited.has(r.id));
    host.innerHTML='<button class="btn sm gh" id="hourBack">🕒 '+escL('返回24小時表','24-hour table','តារាង ២៤ ម៉ោង')+'</button><h3>🛡️ '+escL('每日巡邏人員確認','Daily guard patrol confirmation','បញ្ជាក់ការល្បាតប្រចាំថ្ងៃ')+'</h3>'+
      '<div class="row"><label class="f">'+escL('巡邏日期','Patrol date','ថ្ងៃល្បាត')+'<input type="date" id="quickDate" value="'+E(day)+'" max="'+E(today())+'"></label></div>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn '+(sh==='D'?'':'gh')+'" id="quickDay">☀️ '+E(label('D'))+'</button><button class="btn '+(sh==='N'?'':'gh')+'" id="quickNight">🌙 '+E(label('N'))+'</button></div>'+
      '<p class="hint">'+E(hm(begin)+'–'+hm(finish)+(sh==='N'?' +1':''))+' · '+escL('出勤日期','Attendance date','ថ្ងៃវត្តមាន')+' '+E(day)+' · '+escL('整廠','Whole factory','រោងចក្រទាំងមូល')+' '+route.length+'</p>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><div class="card" style="margin:0;padding:8px"><small>'+escL('建議確認總趟數','Proposed total','ចំនួនជុំស្នើ')+'</small><h2 id="quickTotal" style="margin:0">'+total+'</h2></div><div class="card" style="margin:0;padding:8px"><small>'+escL('輪巡人員','Patrol guards','អ្នកល្បាត')+'</small><h2 style="margin:0">'+draft.rows.length+'</h2></div></div>'+
      '<p class="hint">'+escL('建議＝7–9月同班每人有實績日的平均，四捨五入；新人用同班平均，無實績則需手動設定。','Suggestion = rounded Jul–Sep mean per recorded guard-day; new staff use same-shift mean, no history requires manual entry.','ចំនួនស្នើគិតពីមធ្យមខែកក្កដា–កញ្ញា។ បើគ្មានប្រវត្តិ សូមបញ្ចូលដោយដៃ។')+'</p>'+
      (att.unknown.length?'<p class="hint">⚠️ '+escL('出勤未確認','Unconfirmed attendance','វត្តមានមិនទាន់បញ្ជាក់')+' '+att.unknown.length+'</p>':'')+
      '<div id="quickPeople">'+draft.rows.map((r,i)=>'<article style="border-bottom:1px solid var(--line);padding:10px 0" data-quick-person="'+i+'"><div style="display:flex;gap:8px;align-items:center"><strong style="flex:1;min-width:0;overflow-wrap:anywhere">'+E(r.guard)+'<small style="display:block">'+E(r.guardId||'')+' · '+escL('建議','Suggested','ស្នើ')+' '+(r.suggested??'—')+' · '+escL('已記錄','Recorded','បានកត់ត្រា')+' '+r.actual+'</small></strong><button class="btn sm gh" type="button" data-minus aria-label="−">−</button><output style="min-width:24px;text-align:center;font-size:20px;font-weight:800" data-count>'+r.count+'</output><button class="btn sm gh" type="button" data-plus aria-label="+">＋</button></div>'+
      '<label style="display:flex;align-items:center;gap:6px;margin-top:6px"><input type="checkbox" data-issue '+(r.issue?'checked':'')+'>⚠️ '+escL('異常','Issue','បញ្ហា')+'</label><div data-exception '+(r.issue?'':'hidden')+'><label class="f">'+escL('異常備註','Issue note','កំណត់ចំណាំបញ្ហា')+'<textarea rows="2" data-note>'+E(r.note)+'</textarea></label><button type="button" class="btn sm gh" data-photo>📷 '+escL('拍照／選圖','Photo','រូបថត')+'</button><div data-photos></div></div></article>').join('')+'</div>'+
      '<button type="button" class="btn" style="width:100%;min-height:48px;margin-top:8px" id="quickSave" '+(!draft.rows.length||!route.length||!finished||quickBusy||noHistory?'disabled':'')+'>✅ '+escL('整班依建議完成','Confirm whole shift','បញ្ជាក់វេនទាំងមូល')+'</button>'+
      '<p id="quickStatus" class="hint" role="status">'+E(quickNotice||(!draft.rows.length?(attLoading?L('讀取出勤中','Reading attendance','កំពុងអានវត្តមាន'):L('沒有已出勤輪巡人員','No attending patrol guards','គ្មានអ្នកល្បាតមានវត្តមាន')):!finished?L('班次尚未結束，不可預先確認','Shift not finished; no advance confirmation','វេនមិនទាន់ចប់'):noHistory?L('部分人員無歷史趟數，請用＋／－確認','Some guards have no history; adjust with +/−','គ្មានប្រវត្តិ សូមកែចំនួនជុំ'):L('只確認已實際完成的趟數，不會建立假巡更棒時間。','Confirm actual completed counts only; no fabricated scan times.','បញ្ជាក់តែចំនួនជុំដែលបានធ្វើពិត។')) )+'</p>'+
      '<div class="row"><button class="btn sm gh" id="quickExcel">📥 Excel</button><button class="btn sm gh" id="quickPhotoImport">📷 '+escL('照片辨識','Photo recognition','ស្គាល់ពីរូបថត')+'</button><button class="btn sm gh" id="quickSummary">📤 '+escL('群組摘要','Group summary','សង្ខេបក្រុម')+'</button></div>'+
      '<details><summary>⚙️ '+escL('設定及出勤更新','Settings and attendance refresh','កំណត់ និងវត្តមាន')+'</summary><div class="row"><button class="btn sm gh" id="quickRules">'+escL('時段／頻率','Hours / frequency','ម៉ោង / ចំនួនជុំ')+'</button><button class="btn sm gh" id="quickStaff">'+escL('更新出勤','Refresh attendance','ធ្វើបច្ចុប្បន្នភាពវត្តមាន')+'</button></div></details>'+
      '<details><summary>❔ '+escL('操作教學','How to use','របៀបប្រើ')+'</summary><p>1️⃣ '+escL('選日期及班別，核對出勤名單。','Select date and shift; check attendance.','ជ្រើសថ្ងៃ និងវេន។')+'</p><p>2️⃣ '+escL('趟數不同用＋／－，異常才拍照寫備註。','Adjust counts with +/−; add notes/photos only for issues.','កែចំនួនជុំ និងថតរូបតែបញ្ហា។')+'</p><p>3️⃣ '+escL('整班確認後，隔日發摘要。','Confirm the shift; send its summary the next day.','បញ្ជាក់វេន រួចផ្ញើសង្ខេបថ្ងៃបន្ទាប់។')+'</p></details>';
    function remember(r){quickEdited.set(r.id,{count:r.count,issue:r.issue,note:r.note,photos:r.photos.slice()});}
    function updateTotal(){ $('quickTotal').textContent=draft.rows.reduce((n,r)=>n+r.count,0);$('quickSave').disabled=!draft.rows.length||!route.length||!finished||quickBusy||draft.rows.some(r=>r.suggested===null&&!r.confirmed&&!r.actual&&!quickEdited.has(r.id));}
    host.querySelectorAll('[data-quick-person]').forEach(el=>{
      const r=draft.rows[+el.dataset.quickPerson],q=x=>el.querySelector(x);
      const change=n=>{r.count=Math.max(r.measured,Math.min(99,r.count+n));remember(r);q('[data-count]').textContent=r.count;updateTotal();};
      q('[data-minus]').onclick=()=>change(-1);q('[data-plus]').onclick=()=>change(1);
      q('[data-issue]').onchange=e=>{r.issue=e.target.checked;q('[data-exception]').hidden=!r.issue;remember(r);};
      q('[data-note]').oninput=e=>{r.note=e.target.value;remember(r);};
      function photos(){const p=q('[data-photos]');p.innerHTML=g.SEC.photoListHtml(r.photos,true);p.querySelectorAll('.del').forEach((b,i)=>b.onclick=()=>{r.photos.splice(i,1);remember(r);photos();});}
      photos();q('[data-photo]').onclick=()=>{if(r.photos.length>=4)return;g.SEC.pickPhoto(p=>{if(r.photos.length<4){r.photos.push(p);remember(r);photos();}},760,4-r.photos.length);};
    });
    function choose(sh){quickShift=sh;quickNotice='';renderQuick();}
    $('hourBack').onclick=()=>{hourMode=true;renderQuick();};$('quickDay').onclick=()=>choose('D');$('quickNight').onclick=()=>choose('N');
    $('quickDate').onchange=e=>{if(validDate(e.target.value)){planDate.value=e.target.value;quickNotice='';renderCounts();}};
    $('quickRules').onclick=openRules;$('quickStaff').onclick=()=>readStaff(true);$('quickSummary').onclick=()=>g.openPatrolTelegram?.();
    $('quickExcel').onclick=()=>importCountExcel(draft);
    $('quickPhotoImport').onclick=()=>importCountPhoto(draft);
    $('quickSave').onclick=async()=>{
      if(quickBusy||!finished)return;
      if(draft.rows.some(r=>r.issue&&!r.note.trim())){$('quickStatus').textContent=L('異常列必須填寫備註','Issue rows need a note','ជួរមានបញ្ហាត្រូវមានកំណត់ចំណាំ');return;}
      if(!g.confirm(L('確認以上 '+draft.rows.length+' 人的實際巡邏趟數？','Confirm the actual counts for '+draft.rows.length+' guards?','បញ្ជាក់ចំនួនជុំរបស់អ្នកល្បាត '+draft.rows.length+' នាក់?')))return;
      const confirmedAt=new Date().toISOString(),start=stamp(day,hm(begin)),end=until;
      const out=draft.rows.map(r=>({date:day,shiftDate:day,time:hm(begin),shift:sh,guard:r.guard,guardId:r.guardId,status:r.issue?'issue':'ok',note:r.issue?r.note.trim():'',photos:r.issue?r.photos:[],location:'Shift total',round:{source:'shift-count-confirmed',points:route.map(p=>({...p,checked:r.count>0})),confirmation:{slot:[day,sh,'count',key(r.guardId)].join('|'),windowStart:start,windowEnd:end,target:r.count,count:r.count,confirmedAt,shiftDate:day,timeBasis:'shift-total',guardBasis:'confirmed'}}}));
      quickBusy=true;$('quickSave').disabled=true;
      try{const n=await api.save(out,'');quickNotice=L('✅ 已確認 '+n+' 人','✅ Confirmed '+n+' guards','✅ បានបញ្ជាក់ '+n+' នាក់');quickEdited.clear();}
      catch(e){quickNotice=e.message;}
      finally{quickBusy=false;renderCounts();}
    };
  }

  function renderHourly(host,planDate){
    const day=planDate.value||offset(today(),-1),rules=api.rules(),rule=ruleFor(rules,day)||emptyRule(),time=now(),route=api.chips(day);
    if(hourDay!==day){hourEdits.clear();hourDay=day;}
    const staff=guardsFor(day),history=api.history?api.history():[],blocks=['D','N'].map(sh=>{
      const att=attendanceTeam(day,sh,staff,attRows,attRaw,attInfo,attSchedule),people=att.people.concat(att.unknown.map(p=>({...p,_provisional:true})));
      const events=api.rounds(day).filter(r=>{const c=shiftContext(rules,r.date,r.time);return c.day===day&&c.shift===sh;});
      const hist=hourlyHistory(history,rules,day.slice(0,4),sh),draft=hourlyDraft(day,sh,rule,hist,people,events,time);
      const issues=api.manualIssues?api.manualIssues(day,sh):[];
      for(const w of draft.windows){w.blocked=issues.some(r=>stamp(r.date,r.time)>=w.start&&stamp(r.date,r.time)<w.end);const old=hourEdits.get(w.start);if(old!==undefined)w.count=Math.max(w.actual,old);if(w.blocked&&old===undefined)w.count=w.actual;}
      return {sh,att,people,events,hist,...draft,legacy:draft.legacy||!!api.countRecords?.(day,sh)?.length};
    });
    const ready=b=>!attLoading&&b.people.length>0&&route.length>0&&!b.legacy&&b.windows.some(w=>w.due&&w.count>w.actual)&&b.windows.every(w=>w.target!==null||hourEdits.has(w.start));
    const sum=b=>b.windows.reduce((n,w)=>n+w.count,0),guard=p=>p?(p.name||p.empId)+(p._provisional?' *':''):'—';
    host.innerHTML='<h3>🛡️ '+escL('每日整廠巡邏','Daily factory patrol','ការល្បាតរោងចក្រប្រចាំថ្ងៃ')+'</h3>'+
      '<div class="row"><input id="quickDate" type="date" value="'+E(day)+'" max="'+E(today())+'"><button id="hourYesterday" class="btn sm gh">'+escL('昨天','Yesterday','ម្សិលមិញ')+'</button><button id="hourBoth" class="btn" '+(!blocks.every(b=>b.windows.every(w=>w.due))||!blocks.some(ready)||blocks.some(b=>!b.people.length||b.legacy||b.windows.some(w=>w.target===null&&!hourEdits.has(w.start)))||quickBusy?'disabled':'')+'>✅ '+escL('日夜班一鍵全巡','Confirm both shifts','បញ្ជាក់វេនទាំងពីរ')+'</button></div>'+
      (attLoading?'<p class="hint">'+escL('讀取出勤中','Reading attendance','កំពុងអានវត្តមាន')+'</p>':'')+
      blocks.map(b=>'<section style="margin:10px 0;padding:8px;border:1px solid var(--line);border-radius:12px"><div style="border-radius:8px;padding:8px;background:'+(b.sh==='D'?'#fff0be;color:#674400':'#dae6ff;color:#183b78')+'"><b>'+(b.sh==='D'?'☀️ ':'🌙 ')+E(label(b.sh))+'</b> · '+b.people.length+' '+escL('人','guards','នាក់')+' · '+sum(b)+' '+escL('趟','rounds','ជុំ')+'<br><small>'+escL('7–9月平均','Jul–Sep average','មធ្យម កក្កដា–កញ្ញា')+' '+(b.hist.rate===null?'—':b.hist.rate.toFixed(2))+' / h · '+b.hist.days+' '+escL('班次','shifts','វេន')+(b.hist.rate===null&&b.rate!==null?' · '+escL('沿用設定','Saved rule','ការកំណត់ចាស់'):'')+'</small><div style="overflow-wrap:anywhere;font-size:12px">'+E(b.people.map(guard).join(' · '))+'</div></div>'+
      (b.att.unknown.length?'<small>⚠️ '+escL('* 出勤未登記，暫依名冊建議；確認前核對人員。','* Attendance missing; roster suggested. Verify before confirming.','* មិនទាន់មានវត្តមាន សូមពិនិត្យបញ្ជីឈ្មោះ។')+'</small>':'')+
      (b.legacy?'<p class="hint">⚠️ '+escL('已有整班趟數確認，請用人員明細核對，避免重複。','Existing shift totals: review guard details to avoid duplicates.','មានចំនួនជុំតាមវេនរួច។ សូមពិនិត្យលម្អិត។')+'</p>':'')+
      '<table style="width:100%;table-layout:fixed;font-size:12px"><thead><tr><th style="width:30%">'+escL('時間','Hour','ម៉ោង')+'</th><th>'+escL('輪巡建議','Suggested guard','អ្នកល្បាត')+'</th><th style="width:35%">'+escL('趟數','Rounds','ជុំ')+'</th></tr></thead><tbody>'+
      b.windows.map((w,i)=>'<tr data-hour="'+E(w.start)+'" style="background:'+(w.actual>0?'rgba(22,163,74,.15)':i%2?'rgba(128,128,128,.07)':'transparent')+'"><td>'+E(w.start.slice(11)+'–'+w.end.slice(11))+(w.blocked?' ⚠️':'')+'</td><td style="overflow-wrap:anywhere">'+E(guard(w.guard))+'</td><td><div style="display:flex;align-items:center;justify-content:center;gap:3px"><button type="button" class="btn sm gh" data-hminus '+(!w.due||b.legacy?'disabled':'')+'>−</button><b>'+w.count+'</b><button type="button" class="btn sm gh" data-hplus '+(!w.due||b.legacy?'disabled':'')+'>＋</button></div><small>'+escL('已記','Recorded','បានកត់')+' '+w.actual+'</small></td></tr>').join('')+
      '</tbody></table><button class="btn" type="button" data-shift-save="'+b.sh+'" style="width:100%" '+(!ready(b)||quickBusy?'disabled':'')+'>✅ '+escL('整班確認已巡','Confirm completed shift','បញ្ជាក់ការល្បាតតាមវេន')+'</button></section>').join('')+
      '<p class="hint" id="quickStatus">'+E(quickNotice||'')+'</p><div class="row"><button class="btn sm gh" id="hourDetail">👥 '+escL('人員明細／異常／匯入','Guard details / issues / import','លម្អិត / បញ្ហា / នាំចូល')+'</button><button class="btn sm gh" id="hourSummary">📤 '+escL('群組摘要','Group summary','សង្ខេបក្រុម')+'</button></div><details><summary>⚙️ '+escL('設定','Settings','កំណត់')+'</summary><div class="row"><button class="btn sm gh" id="hourRules">'+escL('巡邏規則','Patrol rules','កំណត់ការល្បាត')+'</button><button class="btn sm gh" id="hourRefresh">'+escL('更新出勤','Refresh attendance','ធ្វើបច្ចុប្បន្នភាពវត្តមាន')+'</button></div></details>';
    $('quickDate').onchange=e=>{if(validDate(e.target.value)){planDate.value=e.target.value;renderCounts();readStaff();}};
    $('hourYesterday').onclick=()=>{planDate.value=offset(today(),-1);renderCounts();readStaff();};
    $('hourRules').onclick=openRules;$('hourRefresh').onclick=()=>readStaff(true);$('hourSummary').onclick=()=>g.openPatrolTelegram?.();$('hourDetail').onclick=()=>{hourMode=false;renderQuick();};
    host.querySelectorAll('[data-hour]').forEach(el=>{const w=blocks.flatMap(b=>b.windows).find(x=>x.start===el.dataset.hour);const change=n=>{hourEdits.set(w.start,Math.max(w.actual,Math.min(99,w.count+n)));renderHourly(host,planDate);};el.querySelector('[data-hminus]').onclick=()=>change(-1);el.querySelector('[data-hplus]').onclick=()=>change(1);});
    async function confirmBlocks(selected){
      if(quickBusy||!selected.some(ready))return;
      if(!g.confirm(L('確認表列巡邏確實完成？有漏巡先減趟；輪值與時段是人工確認。','Confirm the listed patrols actually happened? Reduce missed rounds first; rotation and hour are manually confirmed.','បញ្ជាក់ថាការល្បាតក្នុងតារាងបានធ្វើពិត?')))return;
      const out=[],confirmedAt=new Date().toISOString();
      for(const b of selected.filter(ready))for(const w of b.windows.filter(w=>w.due&&w.count>w.actual)){
        if(!w.guard)continue;
        for(let j=w.actual;j<w.count;j++){const p=b.people[(b.windows.indexOf(w)+j-w.actual)%b.people.length];out.push({date:w.start.slice(0,10),time:w.start.slice(11),shiftDate:day,shift:b.sh,guard:p.name,guardId:p.empId||p.id,status:'ok',note:'',photos:[],location:'Whole factory',round:{source:'hour-confirmed',points:route.map(p=>({...p,checked:true})),confirmation:{slot:[day,b.sh,w.start,'hour',j].join('|'),windowStart:w.start,windowEnd:w.end,target:w.count,confirmedAt,shiftDate:day,timeBasis:'hour-window',guardBasis:p._provisional?'roster-suggested':'attendance-rotation'}}});}
      }
      quickBusy=true;try{const n=await api.save(out,'');quickNotice=L('✅ 已確認 '+n+' 趟','✅ Confirmed '+n+' rounds','✅ បានបញ្ជាក់ '+n+' ជុំ');hourEdits.clear();}catch(e){quickNotice=e.message;}finally{quickBusy=false;renderCounts();}
    }
    host.querySelectorAll('[data-shift-save]').forEach(b=>b.onclick=()=>confirmBlocks(blocks.filter(x=>x.sh===b.dataset.shiftSave)));$('hourBoth').onclick=()=>confirmBlocks(blocks);
  }

  function countImportPreview(draft,entries,caption){
    const matched=[],unmatched=[],seen=new Map(),conflicts=new Set();
    for(const e of entries){
      const id=empKey(e.id),hits=draft.rows.filter(r=>id&&(empKey(r.guardId)===id||key(r.guard)===key(e.id)));
      if(hits.length!==1||!Number.isInteger(e.count)||e.count<0||e.count>99||e.count<hits[0]?.measured){unmatched.push(e);continue;}
      const k=hits[0].id;if(seen.has(k)&&seen.get(k).count!==e.count){conflicts.add(k);unmatched.push(e);continue;}seen.set(k,{r:hits[0],count:e.count,unsure:e.unsure});
    }
    for(const [k,x] of seen)if(!conflicts.has(k))matched.push(x);else unmatched.push({id:x.r.guardId,count:x.count});
    if(!matched.length){g.alert(L('無可配對資料，未寫入','No matching entries; nothing written','គ្មានទិន្នន័យផ្គូផ្គង'));return;}
    const d=document.createElement('dialog');d.className='patrol-rule-dialog';
    d.innerHTML='<h3>'+E(caption)+'</h3><p>'+E(draft.date)+' · '+E(label(draft.shift))+'</p><p>'+escL('以下只更新草稿，最後仍需整班確認。','This updates the draft only; shift confirmation is still required.','កែសេចក្តីព្រាងប៉ុណ្ណោះ។')+'</p><div style="max-height:55vh;overflow:auto">'+matched.map(x=>'<p>'+(x.unsure?'⚠️ ':'')+E(x.r.guard)+' · '+x.r.count+' → '+x.count+'</p>').join('')+unmatched.map(x=>'<p>⚠️ '+E(x.id)+' · '+E(x.count)+'</p>').join('')+'</div><div class="row"><button class="btn" data-apply>'+escL('套用草稿','Apply draft','អនុវត្តសេចក្តីព្រាង')+'</button><button class="btn gh" data-cancel>'+escL('取消','Cancel','បោះបង់')+'</button></div>';
    document.body.append(d);d.showModal();d.querySelector('[data-cancel]').onclick=()=>d.close();
    d.querySelector('[data-apply]').onclick=()=>{for(const x of matched)quickEdited.set(x.r.id,{count:x.count,issue:x.r.issue,note:x.r.note,photos:x.r.photos.slice()});d.close();renderQuick();};
    d.addEventListener('close',()=>d.remove(),{once:true});
  }
  function importCountExcel(draft){
    g.SEC.pickExcel(sheets=>{
      const entries=[];
      for(const sheet of sheets){const rows=sheet.rows||[];let id=-1,c=-1,dateCol=-1,shiftCol=-1,header=-1;
        for(let i=0;i<Math.min(rows.length,15);i++){const cells=(rows[i]||[]).map(v=>key(v));
          id=cells.findIndex(x=>/^(id|emp id|employee id|empid|guard|name|姓名|工號|巡邏員|អត្តលេខ|ឈ្មោះ)$/.test(x));c=cells.findIndex(x=>/^(count|rounds|patrol rounds|趟數|巡邏趟數|圈數|ចំនួនជុំ)$/.test(x));if(id>=0&&c>=0){dateCol=cells.findIndex(x=>/^(date|patrol date|日期|巡邏日期|កាលបរិច្ឆេទ)$/.test(x));shiftCol=cells.findIndex(x=>/^(shift|班別|班次|វេន)$/.test(x));header=i;break;}}
        if(header>=0)for(const r of rows.slice(header+1)){if(!clean(r[id])||!clean(r[c]))continue;if(dateCol>=0&&clean(r[dateCol])){const dt=g.SEC.parseD(r[dateCol]);if(!dt||g.SEC.ymd(dt)!==draft.date)continue;}if(shiftCol>=0&&clean(r[shiftCol])&&twoShift(r[shiftCol])!==draft.shift)continue;entries.push({id:clean(r[id]),count:Number(r[c])});}
      }
      countImportPreview(draft,entries,L('Excel 匯入預覽','Excel import preview','មើល Excel ជាមុន'));
    });
  }
  function logScan(){
    if(g.VRTLogScan)return Promise.resolve(g.VRTLogScan);
    return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='../ac-ga-exp/shared/vrt-log-scan.js?v=20261213.t180';s.onload=()=>resolve(g.VRTLogScan);s.onerror=reject;document.head.append(s);});
  }
  async function smartCounts(file){
    const S=await logScan();if(!S||!S.smart||!await S.smart.available())return null;
    const pages=await S.read(file,{smartModule:'sec-patrol',title:'Patrol rounds count sheet',
      smartHint:'One row per guard: employee ID (or name when no ID is written) and the number of patrol rounds.',
      fields:[{key:'id',label:'Employee ID or name',type:'text',alias:['ID','Name']},{key:'count',label:'Rounds',type:'number',alias:['Count','Rounds']}]});
    const page=pages[0];if(!page||!page.smart)return null;
    return page.rows.filter(r=>r.id&&r.count!=='').map(r=>({id:String(r.id).trim(),count:Number(r.count),unsure:(r._uncertain||[]).length>0}));
  }
  async function importCountPhoto(draft){
    const input=document.createElement('input');input.type='file';input.accept='image/*';
    input.onchange=async()=>{
      if(!input.files?.[0])return;let worker;
      const status=$('quickStatus');status.textContent=L('照片辨識中，首次需下載辨識工具','Recognising photo; first use downloads OCR','កំពុងស្គាល់រូបថត');
      try{
        // Shared AI scan first (only when the owner has switched it on); every row still goes to the preview.
        const smart=await smartCounts(input.files[0]).catch(()=>null);
        if(smart){status.textContent='';countImportPreview(draft,smart,L('AI 照片辨識預覽（請核對）','AI photo preview (check each row)','មើលលទ្ធផល AI'));return;}
        if(!g.Tesseract)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.0/tesseract.min.js';s.onload=resolve;s.onerror=reject;document.head.append(s);});
        worker=await g.Tesseract.createWorker('eng');const result=await worker.recognize(input.files[0]);
        const d=document.createElement('dialog');d.className='patrol-rule-dialog';d.innerHTML='<h3>'+escL('辨識結果：核對工號及趟數','OCR result: review ID and count','ពិនិត្យអត្តលេខ និងចំនួនជុំ')+'</h3><p class="hint">'+escL('每行工號＋趟數，必要時修改。','One employee ID and count per line; edit as needed.','កែអត្តលេខ និងចំនួនជុំមួយជួរ។')+'</p><textarea rows="12" style="width:100%"></textarea><div class="row"><button class="btn" data-next>'+escL('預覽配對','Preview matches','មើលការផ្គូផ្គង')+'</button><button class="btn gh" data-close>'+escL('取消','Cancel','បោះបង់')+'</button></div>';
        d.querySelector('textarea').value=result.data.text||'';document.body.append(d);d.showModal();
        d.querySelector('[data-close]').onclick=()=>d.close();d.querySelector('[data-next]').onclick=()=>{const rows=d.querySelector('textarea').value.split(/\n/).flatMap(l=>{const m=l.trim().match(/^([A-Za-z]?\d+)\s+.*?(\d+)\s*$/);return m?[{id:m[1],count:Number(m[2])}]:[];});d.close();countImportPreview(draft,rows,L('照片匯入預覽','Photo import preview','មើលរូបថតជាមុន'));};
        d.addEventListener('close',()=>d.remove(),{once:true});status.textContent='';
      }catch(e){status.textContent=L('辨識失敗，未寫入任何資料','OCR failed; nothing written','ស្គាល់រូបថតមិនបាន')+' · '+e.message;}
      finally{if(worker)await worker.terminate();}
    };input.click();
  }

  function renderCounts(){
    const host=$('patrolCounts'),input=$('patrolPlanDate');
    if(!host||!input)return;
    const day=validDate(input.value)?input.value:today(),rules=api.rules(),rule=ruleFor(rules,day);
    const staff=guardsFor(day);
    const guardList=$('patrolStaffList');
    guardList.innerHTML=staff.map(p=>'<option value="'+E(p.name)+'" label="'+E(p.empId||'')+'"></option>').join('');
    api.onStaff(staff);
    renderSetup(day,staff);
    if($('patrolAdvanced'))$('patrolAdvanced').querySelector('summary').textContent=L('詳細補登／巡邏點與統計設定','Detailed entry / checkpoint and target settings','កំណត់ត្រាលម្អិត / កំណត់ចំណុច');
    renderQuick();
    if(!rule&&!ruleFor(api.sites(),day)?.duty){host.textContent=L('尚未設定日夜規定。可直接登記已完成的巡邏。','Set shift targets when ready. Completed rounds can already be logged.','អាចកត់ត្រាការល្បាតដែលបានបញ្ចប់។');return;}
    const schedule=rule||emptyRule(),events=api.rounds(day),plan=ruleFor(api.sites(),day);
    const people=new Map(staff.map(p=>[staffKey(p),p.name]));
    host.innerHTML=['D','N'].map(sh=>{
      const inShift=events.filter(r=>{
        const ctx=shiftContext(rules,r.date,r.time);
        return ctx.day===day&&ctx.shift===sh;
      });
      const c=coverage(schedule,day,sh,inShift,now()),mode=schedule[sh].mode;
      const labelTime=sh==='D'?schedule.dayStart+'–'+schedule.nightStart:schedule.nightStart+'–'+schedule.dayStart+' +1';
      const head=E(label(sh))+' · '+E(labelTime)+' · '+escL('實做','Actual','បានធ្វើ')+' '+c.actual+
        (c.target?' · '+escL('達成','Met','គ្រប់')+' '+c.met+'/'+c.target:'');
      const missing=c.rows.length?c.due:Math.max(0,c.due-c.met);
      const note=c.countOnly?escL('整班趟數已確認，逐小時未核實','Shift total confirmed; hourly coverage unverified','ចំនួនជុំបានបញ្ជាក់ តាមម៉ោងមិនទាន់ផ្ទៀងផ្ទាត់'):mode==='off'?E(label(mode)):missing?escL('已到期未達','Due and short','ខ្វះ')+' '+missing:escL('已到期時段無缺','No shortfall in elapsed slots','គ្មានចន្លោះខ្វះ');
      const guardByName=new Map();
      for(const p of staff){const name=key(p.name);guardByName.set(name,guardByName.has(name)?'':staffKey(p));}
      const personal=Object.entries(plan?.duty?.[sh]||{}).flatMap(([id,value])=>{
        const target=guardTarget(schedule,sh,value);
        if(!target)return [];
        const matching=inShift.filter(r=>key(r.guardId||guardByName.get(key(r.guard)))===id);
        const result=coverage({...schedule,[sh]:target},day,sh,matching,now());
        return '<li>'+E(people.get(id)||id)+' · '+E(target.from||labelTime.split('–')[0])+'–'+
          E(target.to||(sh==='D'?schedule.nightStart:schedule.dayStart))+' · '+target.min+' '+escL('趟／小時','per hour','ជុំក្នុងមួយម៉ោង')+
          ' · '+result.met+'/'+result.target+(result.due?' · ⚠ '+result.due:'')+'</li>';
      }).join('');
      const rows=c.rows.map(s=>'<li>'+E(s.date===day?s.time:s.date.slice(5)+' '+s.time)+(s.end?'–'+E(s.end):'')+' · '+s.actual+'/'+s.target+' '+(s.actual>=s.target?'✓':s.due?'⚠':'…')+'</li>').join('');
      return '<section><b>'+head+'</b><small style="display:block">'+note+'</small>'+
        (rows?'<details><summary>'+escL('查看各時段','View time slots','មើលតាមម៉ោង')+'</summary><ul>'+rows+'</ul></details>':'')+
        (personal?'<details><summary>'+escL('人員巡邏時段','Guard schedules','ម៉ោងអ្នកល្បាត')+'</summary><ul>'+personal+'</ul></details>':'')+'</section>';
    }).join('');
  }
  function guardsFor(day){
    if(!validDate(day))day=today();
    return g.SEC.Personnel.list(roster,day.slice(0,7),true).filter(p=>
      (!p.joinDate||p.joinDate<=day)&&(!p.resignDate||day<p.resignDate)&&
      (p.status==='active'||p.status==='resigned'&&p.resignDate&&day<p.resignDate));
  }
  async function readStaff(force=false){
    attLoading=true;
    try {
      const data=await g.SEC.Personnel.read();
      roster=Array.isArray(data.db)?data.db:[];
      if(!roster.length&&!triedRosterCloud&&g.navigator.onLine){
        triedRosterCloud=true;
        g.SEC.Personnel.pull({auto:true,silent:true}).then(readStaff).catch(()=>{});
      }
    }catch(_){roster=[];}
    try{
      const [rows,raw,info,meta,schedule]=await Promise.all([g.SEC.dbGet('ac_sec_att_db',{}),g.SEC.dbGet('ac_sec_att_raw',[]),g.SEC.dbGet('ac_sec_att_staff_info_v1',{}),g.SEC.dbGet('ac_sec_att_meta_v1',{}),g.SEC.dbGet('ac_sec_roster_schedule',{})]);
      attRows=rows||{};attRaw=Array.isArray(raw)?raw:[];attInfo=info||{};attSchedule=schedule||{};attLoading=false;renderCounts();
      if(g.navigator.onLine&&(force===true||!attCloudTried)){
        attCloudTried=true;
        const remote=await g.SEC.cloudPull('attendance',{force:true});
        if(remote)attRemote=remote;else attRemote=[];
      }
      if(attRemote.length){
          const remote=attRemote;
          const local=Object.entries(attRows).flatMap(([month,people])=>Object.entries(people).map(([k,detail])=>{const p=attInfo[month+'|'+k]||{};return {month,_attKey:k,empId:p.empId||'',name:p.name||k,shift:p.shift||'',post:p.post||'',dayShift:p.dayShift||{},fillSource:p.fillSource||{},detail,updatedAt:meta?.[month+'|'+k],_recordKey:'attendance|month|'+month+'|'+k};})).concat(attRaw.map(r=>({...r,_k:'raw'})));
          const incoming=Array.from(remote),ex=remote._cloudExtra||{};
          for(const [month,people] of Object.entries(ex.attendance||{}))for(const [k,detail] of Object.entries(people))incoming.push({month,_attKey:k,detail,_recordKey:'attendance|month|'+month+'|'+k});
          if(Array.isArray(ex.raw))incoming.push(...ex.raw.map(r=>({...r,_k:'raw'})));
          const merged=g.SEC.mergeRecords('attendance',local,incoming,{persistTombstones:false}).records;
          const next={},rawNext=[];
          for(const r of merged){if(r.month&&r.detail){const k=r._attKey||r.empId||r.name;if(!k)continue;(next[r.month]??={})[k]=r.detail;attInfo[r.month+'|'+k]={...attInfo[r.month+'|'+k],...r};}else if(r._k==='raw'||/^AR-/.test(r.id||''))rawNext.push(r);}
          attRows=next;attRaw=rawNext;
      }
    }catch(_){}
    attLoading=false;renderCounts();
  }
  function shiftStaff(day,shift){
    return attendanceTeam(day,shift,guardsFor(day),attRows,attRaw,attInfo,attSchedule).people;
  }
  function matchGuard(day,name,id){
    const staff=guardsFor(day);
    const matches=staff.filter(p=>id?staffKey(p)===key(id):key(p.name)===key(name));
    return matches.length===1?matches[0]:null;
  }
  function addRow(row={}){
    const host=$('patrolBatchRows'),index=++seq;
    const day=row.date||$('patrolPlanDate').value||today(),entry=document.createElement('article');
    const initial=shiftContext(api.rules(),day,row.time);
    entry.className='card patrol-round-entry';
    entry.dataset.index=String(index);
    entry.innerHTML='<div class="row patrol-round-tools"><b>'+escL('巡邏趟次','Patrol round','ជុំល្បាត')+'</b>'+
      '<button type="button" class="btn sm gh" data-r-remove>'+escL('移除這列','Remove row','ដកជួរនេះ')+'</button></div>'+
      '<div class="grid g3"><label class="f">'+escL('實際日期','Actual date','កាលបរិច្ឆេទ')+'<input data-r-date type="date" value="'+E(day)+'"></label>'+
      '<label class="f">'+escL('實際時間','Actual time','ម៉ោងពិត')+'<input data-r-time type="time" value="'+E(row.time||'')+'"></label>'+
      '<label class="f">'+escL('班別','Shift','វេន')+'<output data-r-shift>'+E(label(initial.shift))+'</output></label>'+
      '<label class="f">'+escL('巡邏員','Guard','អ្នកល្បាត')+'<select data-r-roster><option value="">'+escL('請選巡邏員','Select guard','ជ្រើសអ្នកល្បាត')+'</option></select></label>'+
      '</div><div data-r-route><div class="row patrol-route-head"><strong>'+escL('巡邏地點（可複選）','Patrol locations (multiple)','ទីតាំងល្បាត')+
      '</strong><span data-r-route-title></span></div><div class="row patrol-route-actions">'+
      '<button type="button" class="btn sm ok" data-r-ok>'+escL('✓ 全選地點','✓ Select all locations','✓ ជ្រើសទីតាំងទាំងអស់')+'</button>'+
      '<button type="button" class="btn sm gh" data-r-clear>'+escL('全取消','Clear all','លុបទាំងអស់')+'</button></div>'+
      '<div class="patrol-route-list"></div><div class="patrol-route-issues"></div></div>'+
      '<label class="f">'+escL('異常／漏巡備註','Issue or missed-point note','កំណត់ចំណាំ')+'<textarea data-r-note rows="1" placeholder="'+escL('有異常再填','Fill if there is an issue','បំពេញបើមានបញ្ហា')+'">'+E(row.note||'')+'</textarea></label>'+
      '<details><summary>'+escL('其他選項・照片','More options · photos','ជម្រើស និងរូបថត')+'</summary><div class="grid g3">'+
      '<label class="f">'+escL('名冊外姓名','Name outside roster','ឈ្មោះក្រៅបញ្ជី')+'<input data-r-guard list="patrolStaffList" autocomplete="off" value="'+E(row.guard||'')+'"></label>'+
      '<label class="f">'+escL('巡更棒狀態','Wand status','ស្ថានភាពឧបករណ៍')+'<select data-r-wand><option value="failed">'+escL('故障／無法打點','Unavailable','មិនដំណើរការ')+'</option><option value="manual">'+escL('一般人工補登','Other manual entry','បញ្ចូលដោយដៃ')+'</option></select></label>'+
      '<label class="f">'+escL('巡邏結果','Result','លទ្ធផល')+'<select data-r-result><option value="">'+escL('待確認','Review required','ត្រូវពិនិត្យ')+'</option><option value="ok">'+escL('正常','OK','ធម្មតា')+'</option><option value="issue">'+escL('異常','Issue','បញ្ហា')+'</option></select></label></div>'+
      '<button type="button" class="btn sm gh" data-r-add-photo>'+escL('拍照或選圖','Camera or album','ថត ឬជ្រើសរូប')+'</button><div data-r-photos></div></details>';
    let photos=(row.photos||[]).slice(0,4),personId=row.guardId||'', points=row.round?.points?.map(p=>({...p}))||route(initial.day,initial.shift,personId);
    const find=s=>entry.querySelector(s),date=find('[data-r-date]'), guard=find('[data-r-guard]');
    const result=find('[data-r-result]'),status=find('[data-r-wand]'),rosterSelect=find('[data-r-roster]');
    const list=find('.patrol-route-list'),issues=find('.patrol-route-issues'),summary=find('[data-r-route-title]'),clock=find('[data-r-time]');
    if(row.status)result.value=row.status;
    status.value=row.round?.source==='failed'?'failed':'manual';
    function paintRoster(){
      if(!validDate(date.value))return;
      const context=shiftContext(api.rules(),date.value,clock.value);
      find('[data-r-shift]').textContent=label(context.shift);
      const staff=shiftStaff(context.day,context.shift),selected=staff.find(p=>staffKey(p)===key(personId));
      rosterSelect.innerHTML='<option value="">'+escL('請選巡邏員','Select guard','ជ្រើសអ្នកល្បាត')+'</option>'+
        staff.map(p=>'<option value="'+E(p.empId||p.id)+'">'+E([p.empId,p.name].filter(Boolean).join(' · '))+'</option>').join('');
      if(selected)rosterSelect.value=selected.empId||selected.id;
      entry.dataset.hasGuard=String(!!guard.value.trim());
    }
    function updateSelection(){
      const visited=points.filter(p=>p.checked);
      summary.textContent=visited.length+'/'+points.length;
      find('[data-r-ok]').disabled=!points.length;
      find('[data-r-clear]').disabled=!visited.length;
      issues.innerHTML=visited.length?'<details'+(issues.querySelector('details')?.open||points.some(p=>p.issue)?' open':'')+'><summary>'+
        escL('標記異常','Mark issues','សម្គាល់បញ្ហា')+'</summary><div class="row">'+
        points.map((p,i)=>p.checked?'<button type="button" data-r-issue="'+i+'" class="btn sm '+(p.issue?'err':'gh')+'" aria-pressed="'+!!p.issue+'">⚠ '+E(p.label)+'</button>':'').join('')+
        '</div></details>':'';
    }
    function paintRoute(){
      list.innerHTML=points.map((p,i)=>'<label class="patrol-location-pill"><input type="checkbox" data-r-point="'+i+'" '+(p.checked?'checked':'')+
        '><span>'+E(p.label)+(p.place?' · '+E(p.place):'')+(p.devices?.length?' · '+E(p.devices.join(' / ')):'')+'</span></label>').join('')||
        '<p class="hint">'+escL('這個班別或人員沒有指派巡邏點。','No checkpoints are assigned to this shift or guard.','មិនមានចំណុចសម្រាប់វេននេះ។')+'</p>';
      updateSelection();
    }
    function paintPhotos(){
      const host=find('[data-r-photos]');
      host.innerHTML=g.SEC.photoListHtml(photos,true);
      host.querySelectorAll('.del').forEach((b,i)=>b.onclick=()=>{photos.splice(i,1);paintPhotos();});
      find('[data-r-add-photo]').disabled=photos.length>=4;
    }
    find('[data-r-add-photo]').onclick=()=>g.SEC.pickPhoto(d=>{
      if(entry.isConnected&&photos.length<4){photos.push(d);paintPhotos();}
    },760,4-photos.length);
    paintPhotos();
    function updateResult(){
      if(points.some(p=>p.issue))result.value='issue';
      else if(result.value==='issue')result.value='';
      updateSelection();
    }
    list.addEventListener('change',e=>{
      if(!e.target.matches('[data-r-point]'))return;
      const point=points[+e.target.dataset.rPoint];
      point.checked=e.target.checked;
      if(!point.checked)point.issue=false;
      updateResult();
    });
    issues.addEventListener('click',e=>{
      const b=e.target.closest('[data-r-issue]');
      if(!b)return;
      const point=points[+b.dataset.rIssue];
      point.issue=!point.issue;
      updateResult();
      issues.querySelector('[data-r-issue="'+b.dataset.rIssue+'"]')?.focus({preventScroll:true});
    });
    function updateRoute(){
      if(!validDate(date.value))return;
      const context=shiftContext(api.rules(),date.value,clock.value),old=new Map(points.map(p=>[p.id,p]));
      const person=matchGuard(context.day,guard.value,personId);
      const candidates=route(context.day,context.shift,personId||person?.empId||person?.id||(guard.value.trim()?'unlisted':''));
      points=candidates.map(p=>({...p,checked:!!old.get(p.id)?.checked,issue:!!old.get(p.id)?.issue}));
      paintRoute();paintRoster();
    }
    date.addEventListener('change',updateRoute);
    clock.addEventListener('change',updateRoute);
    guard.addEventListener('input',()=>{personId='';rosterSelect.value='';});
    guard.addEventListener('change',updateRoute);
    rosterSelect.addEventListener('focus',paintRoster);
    rosterSelect.addEventListener('change',()=>{
      if(!validDate(date.value))return;
      const context=shiftContext(api.rules(),date.value,clock.value);
      const p=shiftStaff(context.day,context.shift).find(p=>(p.empId||p.id)===rosterSelect.value);
      if(p){personId=p.empId||p.id;guard.value=p.name;updateRoute();}
      else{personId='';guard.value='';updateRoute();}
    });
    find('[data-r-remove]').onclick=()=>{if(editing)cancelEdit();else entry.remove();};
    find('[data-r-ok]').onclick=()=>{
      points.forEach(p=>{p.checked=true;});
      if(result.value!=='issue')result.value='ok';
      paintRoute();
    };
    find('[data-r-clear]').onclick=()=>{
      points.forEach(p=>{p.checked=false;p.issue=false;});
      result.value='';
      paintRoute();
    };
    entry.collect=()=>{
      const d=date.value,time=find('[data-r-time]').value,who=guard.value.trim(),note=find('[data-r-note]').value.trim();
      if(!time&&!who&&!note&&!result.value&&!points.some(p=>p.checked)&&!photos.length)return null;
      if(!validDate(d))return {date:d,time,guard:who,round:{points,source:status.value},status:result.value,note,photos};
      const ctx=shiftContext(api.rules(),d,time),staff=matchGuard(ctx.day,who,personId);
      const guardId=personId||staff?.empId||staff?.id||'';
      const allowed=shiftIds(ruleFor(api.sites(),ctx.day),ctx.shift);
      return {date:d,shiftDate:ctx.day,time,guard:who,guardId,shift:ctx.shift,assigned:!allowed.length||allowed.includes(key(guardId)),
        status:points.some(p=>p.issue)||points.some(p=>p.checked)&&points.some(p=>!p.checked)?'issue':
          result.value||(points.length&&points.every(p=>p.checked)?'ok':''),
        note,photos,round:{source:status.value,points},location:'Manual round'};
    };
    host.append(entry);paintRoute();paintRoster();
  }
  function cancelEdit(){
    editing='';$('patrolBatchRows').replaceChildren();addRow();$('patrolBatchStatus').textContent='';
  }
  function edit(row){
    editing=row.id;$('patrolBatchRows').replaceChildren();addRow(row);
    $('patrolBatchStatus').textContent=L('編輯已存的巡邏趟次','Editing a saved patrol round','កែជុំល្បាតដែលបានរក្សាទុក');
    if($('patrolAdvanced'))$('patrolAdvanced').open=true;
    $('patrolBatch').scrollIntoView({block:'start'});
  }
  async function save(){
    if(busy)return;
    const cards=[...$('patrolBatchRows').children],out=[],message=$('patrolBatchStatus');
    for(const card of cards){
      const row=card.collect();
      if(!row)continue;
      if(row.assigned===false){
        message.textContent=L('請選當班名單內的巡邏員。','Choose a guard assigned to this shift.','ជ្រើសអ្នកល្បាតសម្រាប់វេននេះ។');return;
      }
      delete row.assigned;
      if(!validDate(row.date)||!validTime(row.time)||!row.guard||!row.status||!row.round.points.some(p=>p.checked)||
        ((row.status==='issue'||row.round.points.some(p=>!p.checked))&&!row.note)){
        message.textContent=L('請填實際日期、時間及人員，至少確認一個已巡點。異常或漏巡要附原因。','Enter the actual date, time and guard. Mark visited checkpoints. Add a reason for issues or missed points.','បំពេញថ្ងៃ ម៉ោង អ្នកល្បាត និងចំណុចដែលបានទៅ។ បន្ថែមមូលហេតុបើមានបញ្ហា។');
        card.scrollIntoView({block:'center'});return;
      }
      if(stamp(row.date,row.time)>now()){
        message.textContent=L('請只登記已完成的巡邏，時間不可在未來。','Enter completed patrols only. Time cannot be in the future.','បញ្ចូលជុំល្បាតដែលបានបញ្ចប់ប៉ុណ្ណោះ។');return;
      }
      if(out.some(other=>sameEvent(row,other))){
        message.textContent=L('同一人同一時間有兩列，請先核對。','The same guard and time appear twice. Review the rows.','អ្នកល្បាត និងម៉ោងដូចគ្នាមានពីរជួរ។');return;
      }
      if(row.round.points.some(p=>!p.checked))row.status='issue';
      out.push(row);
    }
    if(!out.length){message.textContent=L('請填至少一趟已完成的巡邏。','Enter at least one completed patrol.','បញ្ចូលយ៉ាងហោចណាស់មួយជុំ។');return;}
    busy=true;
    try{
      const n=await api.save(out,editing);
      cancelEdit();renderCounts();
      message.textContent=L('已儲存 '+n+' 趟，重複略過 '+(out.length-n)+' 趟。','Saved '+n+' rounds. Skipped '+(out.length-n)+' duplicates.','បានរក្សាទុក '+n+' ជុំ។');
    }catch(e){message.textContent=e.message;}
    finally{busy=false;}
  }
  function openRules(){
    const day=$('patrolPlanDate').value||today(),dialog=document.createElement('dialog');
    dialog.className='patrol-rule-dialog';
    dialog.innerHTML='<form><h3>'+escL('日夜巡邏規定','Day and night patrol targets','ច្បាប់ល្បាតថ្ងៃនិងយប់')+'</h3>'+
      '<p class="hint">'+escL('指定時間前後 10 分鐘內的完整趟次可計入該時段。一趟只算一次。','A complete round within 10 minutes of a scheduled time can count for that slot. Each round counts once.','ជុំពេញលេញក្នុងរយៈពេល ១០ នាទីជុំវិញម៉ោងកំណត់។')+'</p>'+
      '<div class="grid g3"><label class="f">'+escL('生效日期','Effective date','ថ្ងៃចាប់ផ្តើម')+'<input type="date" name="effective" value="'+E(day)+'" required></label>'+
      '<label class="f">'+escL('日班開始','Day shift starts','ចាប់ផ្តើមវេនថ្ងៃ')+'<input type="time" name="dayStart" required></label>'+
      '<label class="f">'+escL('夜班開始','Night shift starts','ចាប់ផ្តើមវេនយប់')+'<input type="time" name="nightStart" required></label></div>'+
      ['D','N'].map(sh=>'<fieldset><legend>'+E(label(sh))+'</legend><div class="grid g3">'+
        '<label class="f">'+escL('計算方式','Target type','ប្រភេទគោលដៅ')+'<select name="'+sh+'Mode">'+['off','shift','hour','times'].map(m=>'<option value="'+m+'">'+E(label(m))+'</option>').join('')+'</select></label>'+
        '<label class="f" data-rule-count="'+sh+'">'+escL('最低趟數','Minimum rounds','ចំនួនអប្បបរមា')+'<input name="'+sh+'Min" type="number" min="1" step="1"></label>'+
        '<div class="grid g2" data-rule-window="'+sh+'" style="grid-column:1/-1">'+
        '<label class="f">'+escL('起始時間（可留空）','From (optional)','ចាប់ពីម៉ោង')+'<input name="'+sh+'From" type="time"></label>'+
        '<label class="f">'+escL('結束時間（可留空）','To (optional)','ដល់ម៉ោង')+'<input name="'+sh+'To" type="time"></label></div>'+
        '<label class="f" data-rule-times="'+sh+'">'+escL('巡邏時間（以逗號隔開）','Patrol times (comma-separated)','ម៉ោងល្បាត បំបែកដោយក្បៀស')+'<input name="'+sh+'Times" placeholder="HH:MM, HH:MM"></label></div></fieldset>').join('')+
      '<p data-rule-note role="status"></p><div class="row"><button type="submit" class="btn">'+escL('儲存規定','Save targets','រក្សាទុក')+'</button>'+
      '<button type="button" class="btn gh" data-rule-close>'+escL('關閉','Close','បិទ')+'</button></div></form>';
    document.body.append(dialog);dialog.showModal();
    const form=dialog.querySelector('form'),f=form.elements,close=()=>dialog.close(),error=dialog.querySelector('[data-rule-note]');
    dialog.querySelector('[data-rule-close]').onclick=close;
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    function display(){
      for(const sh of ['D','N']){
        const mode=f[sh+'Mode'].value;
        dialog.querySelector('[data-rule-count="'+sh+'"]').style.display=mode==='shift'||mode==='hour'?'':'none';
        dialog.querySelector('[data-rule-window="'+sh+'"]').style.display=mode==='hour'?'':'none';
        dialog.querySelector('[data-rule-times="'+sh+'"]').style.display=mode==='times'?'':'none';
      }
    }
    function load(){
      const rule=ruleFor(api.rules(),f.effective.value)||emptyRule();
      f.dayStart.value=rule.dayStart;f.nightStart.value=rule.nightStart;
      for(const sh of ['D','N']){
        f[sh+'Mode'].value=rule[sh].mode;f[sh+'Min'].value=rule[sh].min||'';f[sh+'Times'].value=rule[sh].times.join(', ');
        f[sh+'From'].value=rule[sh].from||'';f[sh+'To'].value=rule[sh].to||'';f[sh+'Mode'].onchange=display;
      }
      display();
    }
    f.effective.onchange=load;load();
    form.onsubmit=async e=>{
      e.preventDefault();
      const input={dayStart:f.dayStart.value,nightStart:f.nightStart.value};
      for(const sh of ['D','N'])input[sh]={mode:f[sh+'Mode'].value,min:f[sh+'Min'].value,times:f[sh+'Times'].value,from:f[sh+'From'].value,to:f[sh+'To'].value};
      const rule=normalizeRule(input);
      if(!rule||!validDate(f.effective.value)){
        error.textContent=L('請核對日夜班起始時間、最低趟數及指定時間是否屬於該班。','Check shift boundaries, target counts and whether listed times are in the right shift.','ពិនិត្យម៉ោងវេន និងចំនួនល្បាត។');return;
      }
      const button=form.querySelector('[type="submit"]');button.disabled=true;
      try{await api.saveRule(f.effective.value,rule);renderCounts();close();}
      catch(e){error.textContent=e.message;button.disabled=false;}
    };
  }
  let cameraChoices=[];
  function renderSetup(day,staff){
    const host=$('patrolSetup'),pointsHost=$('patrolLocationList');
    const plan=ruleFor(api.sites(),day),names=new Map(staff.map(p=>[staffKey(p),p]));
    host.innerHTML='<div class="row"><button class="btn sm gh" id="patrolGotoPoints">'+escL('📍 巡邏點／負責人','📍 Checkpoints and guards','📍 ចំណុច និងអ្នកល្បាត')+'</button>'+
      btn('patrolSetupButton','班別與個人班表','Shift and guard schedules','វេន និងកាលវិភាគ')+'</div>';
    $('patrolGotoPoints').onclick=api.showLocations;
    $('patrolSetupButton').onclick=openSetup;
    if(!pointsHost)return;
    const points=plan?.points?.length?plan.points:api.chips(day).map(p=>({...p,chip:p.id}));
    const guardLabels=(p,sh)=>{
      const ids=pointGuards(p,sh);
      if(!(p.shifts||['D','N']).includes(sh))return escL('不巡','Not scheduled','មិនល្បាត');
      if(!ids.length)return escL('全班／未指定','Whole shift / unassigned','វេនទាំងមូល');
      return ids.map(id=>E(names.get(key(id))?.name||id)).join('、');
    };
    pointsHost.innerHTML='<div class="row">'+btn('patrolLocationButton','＋ 新增巡邏點','＋ Add checkpoint','＋ បន្ថែមចំណុច')+
      '<label class="f">'+escL('查看日期','View date','ថ្ងៃមើល')+'<input type="date" id="patrolPointDate" value="'+E(day)+'"></label>'+
      '<a class="btn sm gh" href="ac_sec_personnel_v1.html" target="_blank" rel="noopener">'+escL('保安名冊','Guard roster','បញ្ជីសន្តិសុខ')+' ↗</a></div>'+
      '<div class="grid g2 patrol-point-cards">'+points.map(p=>'<article class="card patrol-point-card"><strong>'+E(p.label)+'</strong>'+
        (p.place?'<div>'+E(p.place)+'</div>':'')+(p.devices?.length?'<div class="hint">'+E(p.devices.join(' · '))+'</div>':'')+
        '<div>☀️ '+E(label('D'))+' · '+guardLabels(p,'D')+'</div><div>🌙 '+E(label('N'))+' · '+guardLabels(p,'N')+'</div>'+
        '<button type="button" class="btn sm gh" data-point-people="'+E(p.id)+'">👥 '+escL('人員／設定','People / settings','បុគ្គលិក / កំណត់')+'</button></article>').join('')+'</div>';
    $('patrolLocationButton').onclick=()=>editPoint(day);
    $('patrolPointDate').onchange=e=>{if(validDate(e.target.value)){$('patrolPlanDate').value=e.target.value;renderCounts();}};
    pointsHost.querySelectorAll('[data-point-people]').forEach(b=>b.onclick=()=>editPoint(day,b.dataset.pointPeople));
  }
  function editPoint(day,id){
    const current=ruleFor(api.sites(),day)||{teams:{D:[],N:[]},duty:{}};
    const points=current.points?.length?current.points:api.chips(day).map(p=>({...p,chip:p.id,shifts:['D','N'],guards:[],devices:[]}));
    const old=points.find(p=>p.id===id)||{},dialog=document.createElement('dialog');
    dialog.className='patrol-rule-dialog';
    const field=(name,caption,value,extra='')=>'<label class="f">'+E(caption)+'<input name="'+name+'" value="'+E(value||'')+'" '+extra+'></label>';
    const checks=sh=>{
      const ids=pointGuards(old,sh).map(key),all=new Map(guardsFor(day).map(p=>[staffKey(p),[p.empId,p.name].filter(Boolean).join(' · ')]));
      ids.forEach(id=>{if(!all.has(id))all.set(id,id);});
      return '<fieldset><legend>'+E(label(sh))+'</legend><label><input type="checkbox" name="enabled'+sh+'" '+((old.shifts||['D','N']).includes(sh)?'checked':'')+'> '+escL('這班要巡','Patrol this shift','ល្បាតវេននេះ')+'</label>'+
        '<div class="grid g2">'+[...all].map(([id,n])=>'<label><input name="staff'+sh+'" type="checkbox" value="'+E(id)+'" '+(ids.includes(id)?'checked':'')+'> '+E(n)+'</label>').join('')+'</div></fieldset>';
    };
    dialog.innerHTML='<form><h3>'+E(old.label||L('新增巡邏點','Add checkpoint','បន្ថែមចំណុច'))+'</h3>'+
      '<div class="grid g2">'+field('effective',L('生效日期','Effective date','ថ្ងៃចាប់ផ្តើម'),day,'type="date" required')+
      field('name',L('巡邏點名稱','Checkpoint name','ឈ្មោះចំណុច'),old.label,'required')+field('place',L('地點','Place','ទីតាំង'),old.place)+'</div>'+
      checks('D')+checks('N')+'<details><summary>'+escL('設備／巡更棒（選填）','Equipment / wand (optional)','ឧបករណ៍ (ជម្រើស)')+'</summary>'+
      field('chip',L('晶片碼','Chip ID','លេខឈីប'),old.chip,'list="pointChips"')+
      field('devices',L('設備編號或名稱（逗號分隔）','Equipment IDs or names (comma separated)','លេខឧបករណ៍'),(old.devices||[]).join(', '),'list="pointDevices"')+
      '<datalist id="pointChips">'+api.chips(day).map(p=>'<option value="'+E(p.id)+'" label="'+E(p.label)+'"></option>').join('')+'</datalist>'+
      '<datalist id="pointDevices">'+cameraChoices.map(p=>'<option value="'+E(p.code||p.name)+'" label="'+E(p.name||'')+'"></option>').join('')+'</datalist></details>'+
      '<p role="status"></p><div class="row"><button type="submit" class="btn">'+escL('儲存','Save','រក្សាទុក')+'</button>'+
      '<button type="button" class="btn gh" data-close>'+escL('取消','Cancel','បោះបង់')+'</button></div></form>';
    document.body.append(dialog);dialog.showModal();dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    const form=dialog.querySelector('form'),note=dialog.querySelector('[role=status]');
    form.onsubmit=async e=>{
      e.preventDefault();
      const f=form.elements,target=f.effective.value;
      if(!validDate(target)||!f.name.value.trim())return;
      const latest=ruleFor(api.sites(),target)||current;
      const saved=(latest.points?.length?latest.points:points).slice(),existing=saved.find(p=>p.id===id)||old;
      const shifts=['D','N'].filter(sh=>f['enabled'+sh].checked);
      const chip=f.chip.value.trim().toUpperCase();
      if(chip&&saved.some(p=>p.id!==id&&key(p.chip)===key(chip))){
        note.textContent=L('這個晶片碼已用在另一個點。','This chip ID belongs to another checkpoint.','លេខឈីបប្រើរួច។');return;
      }
      const point={...existing,id:id||'site-'+crypto.randomUUID(),label:f.name.value.trim(),place:f.place.value.trim(),chip,shifts,guards:[],
        guardsByShift:Object.fromEntries(['D','N'].map(sh=>[sh,[...form.querySelectorAll('[name=staff'+sh+']:checked')].map(b=>b.value)])),
        devices:[...new Set(f.devices.value.split(/[,，、]+/).map(s=>s.trim()).filter(Boolean))]};
      const i=saved.findIndex(p=>p.id===id);if(i<0)saved.push(point);else saved[i]=point;
      const button=form.querySelector('button[type=submit]');button.disabled=true;
      try{
        await api.saveSetup(target,{...latest,points:saved});
        $('patrolPlanDate').value=target;
        if(!editing&&[...$('patrolBatchRows').children].every(c=>!c.collect()))cancelEdit();
        renderCounts();dialog.close();
      }catch(err){note.textContent=err.message;button.disabled=false;}
    };
  }
  function openSetup(){
    const dialog=document.createElement('dialog');
    dialog.className='patrol-rule-dialog';
    dialog.innerHTML='<form><h3>'+escL('日夜班名單、巡邏點與設備','Shift rosters, checkpoints and equipment','វេន ចំណុច និងឧបករណ៍')+'</h3>'+
      '<label class="f">'+escL('生效日期','Effective date','ថ្ងៃចាប់ផ្តើម')+'<input name="effective" type="date" required value="'+E($('patrolPlanDate').value||today())+'"></label>'+
      '<div data-teams class="grid g2"></div><p data-setup-note role="status"></p>'+
      '<div class="row"><button class="btn" type="submit">'+escL('儲存','Save','រក្សាទុក')+'</button>'+
      '<button class="btn gh" type="button" data-close>'+escL('取消','Cancel','បោះបង់')+'</button></div>'+
      '<datalist id="patrolChips">'+api.chips().map(x=>'<option value="'+E(x.id)+'" label="'+E(x.label)+'"></option>').join('')+'</datalist>'+
      '<datalist id="patrolDevices">'+cameraChoices.map(x=>'<option value="'+E(x.code||x.name)+'" label="'+E(x.name||'')+'"></option>').join('')+'</datalist></form>';
    document.body.append(dialog);dialog.showModal();
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    const form=dialog.querySelector('form'),day=form.elements.effective,note=dialog.querySelector('[data-setup-note]');
    const teams=dialog.querySelector('[data-teams]');
    function teamPeople(sh,plan){
      const ids=plan?.teams?.[sh]||[],duty=plan?.duty?.[sh]||{};
      const people=new Map(guardsFor(day.value).map(p=>[staffKey(p),[p.empId,p.name].filter(Boolean).join(' · ')]));
      ids.forEach(id=>{if(!people.has(id))people.set(id,id);});
      return [...people].map(([id,name])=>{
        const work=duty[id]||{},field=(key,caption,type)=>'<label class="f">'+E(caption)+
          '<input data-duty-'+key+' type="'+type+'" value="'+E(work[key]||'')+'"></label>';
        return '<div class="patrol-duty-row" data-duty-id="'+E(id)+'" data-duty-shift="'+sh+'"><label><input type="checkbox" data-team-'+sh+
          ' value="'+E(id)+'" '+(ids.includes(id)?'checked':'')+'> '+E(name)+'</label>'+
          '<details '+(work.min?'open':'')+'><summary>'+escL('個人時段／趟數（選填）','Individual hours and target (optional)','ម៉ោង និងចំនួនជុំ')+'</summary>'+
          '<div class="grid g3">'+field('from',L('從','From','ចាប់ពី'),'time')+field('to',L('到','To','ដល់'),'time')+
          field('min',L('每小時趟數','Rounds per hour','ជុំក្នុងមួយម៉ោង'),'number')+'</div></details></div>';
      }).join('');
    }
    const selected=(root,key)=>[...root.querySelectorAll('input['+key+']:checked')].map(x=>x.value);
    function load(){
      if(!validDate(day.value))return;
      const plan=ruleFor(api.sites(),day.value);
      teams.innerHTML=['D','N'].map(sh=>'<details><summary>'+E(label(sh))+' · '+escL('選人員','Select guards','ជ្រើសអ្នកល្បាត')+
        '</summary><div>'+teamPeople(sh,plan)+'</div></details>').join('');
    }
    day.onchange=load;load();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!validDate(day.value))return;
      const plan=ruleFor(api.sites(),day.value);
      const target=day.value,button=form.querySelector('[type="submit"]');
      const duty={D:Object.create(null),N:Object.create(null)},rule=ruleFor(api.rules(),target)||emptyRule();
      for(const item of teams.querySelectorAll('[data-duty-id]')){
        if(!item.querySelector('input[type=checkbox]').checked)continue;
        const value=Object.fromEntries(['from','to','min'].map(k=>[k,item.querySelector('[data-duty-'+k+']').value]));
        if(!Object.values(value).some(Boolean))continue;
        const sh=item.dataset.dutyShift,normalized=guardTarget(rule,sh,value);
        if(!normalized){
          note.textContent=L('請核對個人時段屬於所選班別，並填入每小時 1–12 趟。','Keep individual hours within the shift and enter 1–12 rounds per hour.','ម៉ោងត្រូវស្ថិតក្នុងវេន និងបញ្ចូល ១–១២ ជុំ។');return;
        }
        duty[sh][item.dataset.dutyId]=normalized;
      }
      button.disabled=true;
      try{
        await api.saveSetup(target,{teams:{D:selected(teams,'data-team-D'),N:selected(teams,'data-team-N')},points:plan?.points||[],duty});
        $('patrolPlanDate').value=target;
        if(!editing&&[...$('patrolBatchRows').children].every(c=>!c.collect()))cancelEdit();
        renderCounts();dialog.close();
      }catch(err){note.textContent=err.message;button.disabled=false;}
    };
  }

  function init(options){
    api=options;let lastWake=0;const refresh=()=>{if(document.hidden||Date.now()-lastWake<3000)return;lastWake=Date.now();readStaff(true);};g.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
    $('patrolCountsHost').innerHTML='<div class="row patrol-round-tools"><label class="f">'+escL('巡邏班別日期','Patrol shift date','ថ្ងៃវេនល្បាត')+'<input type="date" id="patrolPlanDate" value="'+today()+'"></label>'+
      btn('patrolRuleButton','⚙ 巡邏時間與趟數','⚙ Patrol times and targets','⚙ ម៉ោង និងចំនួនជុំ')+
      '<a class="btn sm gh" href="ac_sec_personnel_v1.html" target="_blank" rel="noopener">'+escL('保安名冊','Guard roster','បញ្ជីសន្តិសុខ')+' ↗</a></div><div class="grid g2" id="patrolCounts"></div><datalist id="patrolStaffList"></datalist>';
    $('patrolBatch').innerHTML='<h3>'+escL('人工巡邏 · 整趟登記','Manual patrol · log completed rounds','កត់ត្រាជុំល្បាតដោយដៃ')+'</h3><p class="hint">'+
      escL('選巡邏員和實際時間，再勾已巡的地點。可全選、全取消或逐點增減。','Choose the guard and actual time, then select the locations visited. Use Select all, Clear all or individual locations.','ក្រោយបញ្ចប់ ត្រូវបញ្ចូលម៉ោងពិត និងអ្នកល្បាត រួចរក្សាទុកទាំងអស់។')+
      '</p><div id="patrolBatchRows"></div><div class="row">'+btn('patrolBatchAdd','＋ 再加一趟','＋ Add another round','＋ បន្ថែមជុំ')+
      '<button type="button" class="btn" id="patrolBatchSave">'+escL('儲存已完成趟次','Save completed rounds','រក្សាទុកជុំដែលបានបញ្ចប់')+'</button></div><p class="hint" id="patrolBatchStatus" role="status"></p>';
    $('patrolRuleButton').onclick=openRules;
    $('patrolPlanDate').onchange=()=>{if(validDate($('patrolPlanDate').value)){renderCounts();if(!editing&&[...$('patrolBatchRows').children].every(c=>!c.collect()))cancelEdit();}};
    $('patrolBatchAdd').onclick=()=>{
      if(editing)return;
      const previous=$('patrolBatchRows').lastElementChild?.querySelector('[data-r-date]').value;
      addRow({date:previous||$('patrolPlanDate').value});
    };
    $('patrolBatchSave').onclick=save;
    const n=now(),initialShift=shiftContext(api.rules(),n.slice(0,10),n.slice(11,16));
    $('patrolPlanDate').value=offset(today(),-1);
    const quick=document.createElement('section');quick.id='patrolQuick';quick.className='card';
    const setup=$('patrolSetup'),batch=$('patrolBatch'),counts=$('patrolCountsHost');
    setup.before(quick);
    const advanced=document.createElement('details');advanced.className='card';advanced.id='patrolAdvanced';
    const summary=document.createElement('summary');summary.textContent=L('詳細補登／巡邏點與統計設定','Detailed entry / checkpoint and target settings','កំណត់ត្រាលម្អិត / កំណត់ចំណុច');advanced.append(summary);
    quick.after(advanced);advanced.append(setup,batch,counts);
    cancelEdit();renderCounts();readStaff();
    g.SEC.dbGet('ac_sec_cctv_db',[]).then(cams=>{
      cameraChoices=Array.isArray(cams)?cams.filter(c=>c&&!(c._deleted||c._del)&&c.status!=='removed'):[];
    }).catch(()=>{});
    g.addEventListener('sec-personnel-updated',()=>readStaff(true));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)readStaff();});
  }
  g.SECPatrolOps={init,edit,shiftIds,coverage,ruleFor,emptyRule,hourlyHistory,hourlyDraft,makeShiftDraft:(day,shift)=>currentDraft(day,shift).draft,openCount:(day,shift)=>{hourMode=false;quickShift=shift;$('patrolPlanDate').value=day;quickEdited.clear();renderCounts();$('patrolQuick').scrollIntoView({block:'start'});},refresh:()=>api&&renderCounts(),actualRounds,eventKey,sameEvent,validDate,shiftContext,assignedPoints,guardIdFor:(day,name)=>{const p=matchGuard(day,name,'');return p?staffKey(p):'';}};
})(typeof window==='undefined'?globalThis:window);
