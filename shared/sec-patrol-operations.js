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
  const eventKey=r=>r.guardId?[r.date,r.time,'id:'+key(r.guardId)].join('|'):nameKey(r);
  const sameEvent=(a,b)=>a.date===b.date&&a.time===b.time&&(a.guardId&&b.guardId?key(a.guardId)===key(b.guardId):key(a.guard)===key(b.guard));
  function actualRounds(manual,wand,isComplete){
    const records=[],seen=new Set();
    const batches=(manual||[]).filter(r=>r.round&&r.round.points?.length>0&&r.round.points.every(p=>p.checked));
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
    return records.sort((a,b)=>stamp(a.date,a.time).localeCompare(stamp(b.date,b.time)));
  }
  function coverage(rule,day,shift,events,asOf){
    const cfg=rule[shift];
    const [begin,finish]=(cfg.mode==='hour'&&windowFor(rule,shift,cfg))||shiftBounds(rule,shift);
    const day2=offset(day,1);
    const moment=n=>stamp(n<1440?day:day2,hm(n));
    const slots=events.filter(r=>{
      const dt=stamp(r.date,r.time);return dt>=moment(begin)&&dt<moment(finish);
    }).map(r=>({r,m:minutes(r.time)+(r.date===day?0:1440)}));
    if(cfg.mode==='off')return {target:0,actual:slots.length,met:0,due:0,rows:[]};
    if(cfg.mode==='shift')return {target:cfg.min,actual:slots.length,met:Math.min(cfg.min,slots.length),due:asOf>=moment(finish)?cfg.min:0,rows:[]};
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
    return {target:rows.reduce((n,r)=>n+r.target,0),actual:slots.length,
      met:rows.reduce((n,r)=>n+Math.min(r.target,r.actual),0),
      due:rows.filter(r=>r.due).reduce((n,r)=>n+Math.max(0,r.target-r.actual),0),rows};
  }

  if(typeof module!=='undefined'&&module.exports){
    module.exports={validDate,validTime,offset,ruleFor,shiftFor,emptyRule,normalizeRule,actualRounds,coverage,eventKey,sameEvent,shiftContext,assignedPoints,windowFor,guardTarget,pointGuards,shiftIds};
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

  let quickShift='',quickDate='',quickClock='',quickActualDate='',quickGuard='',quickNotice='',quickBusy=false;
  function renderQuick(){
    const host=$('patrolQuick'),planDate=$('patrolPlanDate');
    if(!host||!planDate)return;
    const day=planDate.value||today(),rules=api.rules(),rule=ruleFor(rules,day),plan=ruleFor(api.sites(),day);
    const current=now(),ctx=shiftContext(rules,current.slice(0,10),current.slice(11,16));
    if(!quickShift)quickShift=ctx.shift;
    const sh=quickShift,base=rule||emptyRule(),cfg=base[sh];
    const events=api.rounds(day).filter(r=>{const c=shiftContext(rules,r.date,r.time);return c.day===day&&c.shift===sh;});
    const cov=coverage(base,day,sh,events,current);
    const team=plan?.teams?.[sh]||[],staff=guardsFor(day),people=team.map(id=>staff.find(p=>staffKey(p)===key(id))).filter(Boolean);
    const routePoints=api.chips(day);
    const suggested=people.length?staffKey(people[events.length%people.length]):'';
    if(quickDate!==day){quickDate=day;quickClock='';quickActualDate='';quickGuard='';}
    if(!people.some(p=>staffKey(p)===quickGuard))quickGuard=suggested;
    const bounds=(cfg.mode==='hour'&&windowFor(base,sh,cfg))||shiftBounds(base,sh),from=hm(bounds[0]),to=hm(bounds[1]);
    const freq=cfg.mode==='hour'?cfg.min+' '+L('趟／小時','rounds/hour','ជុំ/ម៉ោង'):cfg.mode==='shift'?cfg.min+' '+L('趟／班','rounds/shift','ជុំ/វេន'):cfg.mode==='times'?cfg.times.join(', '):L('尚未設定','Not configured','មិនទាន់កំណត់');
    const defaultDate=ctx.day===day&&ctx.shift===sh?current.slice(0,10):day;
    const defaultTime=ctx.day===day&&ctx.shift===sh?current.slice(11,16):'';
    const actualDate=quickActualDate||defaultDate,actualClock=quickClock||defaultTime;
    host.innerHTML='<h3>🛡️ '+escL('快速巡邏登記','Quick patrol log','កត់ត្រាល្បាតរហ័ស')+'</h3>'+
      '<div class="row"><button type="button" class="btn '+(sh==='D'?'':'gh')+'" id="quickDay">☀️ '+E(label('D'))+'</button><button type="button" class="btn '+(sh==='N'?'':'gh')+'" id="quickNight">🌙 '+E(label('N'))+'</button></div>'+
      '<div class="grid g2" style="margin-top:10px"><label class="f">'+escL('班別日期','Shift date','ថ្ងៃវេន')+'<input id="quickDate" type="date" value="'+E(day)+'"></label>'+
      '<div class="f"><label>'+escL('巡邏時段／頻率','Shift hours / frequency','ម៉ោងវេន / ចំនួនជុំ')+'</label><strong>'+E(from+'–'+to+(sh==='N'?' +1':''))+'</strong><small>'+E(freq)+'</small></div></div>'+
      '<div class="grid g2" style="margin-top:10px"><div class="card" style="margin:0"><small>'+escL('已完成／應巡','Completed / target','បានល្បាត / គោលដៅ')+'</small><h2 style="margin:4px 0">'+cov.actual+' / '+(cfg.mode==='off'?'—':cov.target)+'</h2></div><div class="card" style="margin:0"><small>'+escL('輪值巡邏員','Rotating patrol guards','អ្នកល្បាតប្តូរវេន')+'</small><h2 style="margin:4px 0">'+people.length+'</h2></div></div>'+
      '<p style="margin:10px 0"><b>📍 '+escL('整廠巡邏（包含全部有效巡更點）','Whole factory (all active wand checkpoints)','ល្បាតរោងចក្រទាំងមូល (គ្រប់ចំណុចសកម្ម)')+'</b> · '+routePoints.length+'</p>'+
      '<label class="f">'+escL('本趟巡邏員（依完成趟次輪值建議，可更換）','Guard for this round (suggested rotation; editable)','អ្នកល្បាតជុំនេះ (ប្តូរវេន អាចកែបាន)')+'<select id="quickGuard"><option value="">'+escL('請先設定當班巡邏員','Set shift patrol guards first','កំណត់អ្នកល្បាតជាមុន')+'</option>'+people.map(p=>'<option value="'+E(staffKey(p))+'">'+E([p.empId,p.name].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>'+
      '<details style="margin-top:8px" '+(defaultTime?'':'open')+'><summary>🕒 '+escL('實際完成時間／補登','Actual completion time / backfill','ម៉ោងបញ្ចប់ពិត / កត់ត្រាបន្ថែម')+'</summary><div class="grid g2"><label class="f">'+escL('實際日期','Actual date','ថ្ងៃពិត')+'<input type="date" id="quickActualDate" value="'+E(actualDate)+'"></label><label class="f">'+escL('實際時間','Actual time','ម៉ោងពិត')+'<input type="time" id="quickClock" value="'+E(actualClock)+'"></label></div><button type="button" class="btn sm gh" id="quickNow">'+escL('使用現在時間','Use current time','ប្រើម៉ោងឥឡូវ')+'</button></details>'+
      '<button type="button" class="btn" style="width:100%;margin-top:12px;min-height:48px" id="quickSave" '+(!people.length||!routePoints.length||quickBusy?'disabled':'')+'>✅ '+escL('確認已完成整廠巡邏','Confirm whole-factory round completed','បញ្ជាក់បានល្បាតរោងចក្រទាំងមូល')+'</button>'+
      '<p class="hint" id="quickStatus" role="status">'+E(quickNotice)+'</p>'+
      '<div class="row" style="margin-top:8px"><button type="button" class="btn sm gh" id="quickRules">⚙️ '+escL('時段與頻率','Hours & frequency','ម៉ោង និងចំនួនជុំ')+'</button><button type="button" class="btn sm gh" id="quickStaff">👥 '+escL('日夜班巡邏人員','Shift patrol guards','អ្នកល្បាតតាមវេន')+'</button><button type="button" class="btn sm gh" id="quickSummary">📤 '+escL('群組摘要','Group summary','សង្ខេបក្រុម')+'</button></div>'+
      '<details style="margin-top:10px"><summary>❔ '+escL('操作教學','How to use','របៀបប្រើ')+'</summary><p>1️⃣ '+escL('首次設定時段、頻率及日夜班輪值人員；固定大門值守者不要加入輪巡名單。','Set hours, frequency and rotating guards once; exclude fixed gate-duty staff from the rotation.','កំណត់ម៉ោង ចំនួនជុំ និងអ្នកល្បាត។ កុំបញ្ចូលអ្នកយាមច្រកថេរ។')+'</p><p>2️⃣ '+escL('選日班或夜班及日期，系統建議下一位巡邏員。','Choose shift and date; the system suggests the next guard.','ជ្រើសវេន និងថ្ងៃ ប្រព័ន្ធណែនាំអ្នកបន្ទាប់។')+'</p><p>3️⃣ '+escL('實際巡完全廠後按確認；有異常或漏點請用下方詳細補登。','Confirm only after completing the whole route. Use detailed entry for issues or missed points.','បញ្ជាក់ក្រោយល្បាតចប់។ ប្រើកំណត់ត្រាលម្អិតបើមានបញ្ហា ឬខកខាន។')+'</p><p>4️⃣ '+escL('班後開啟群組摘要，確認內容再發送。','After the shift, review the group summary before sending.','ក្រោយវេន ពិនិត្យសង្ខេបមុនផ្ញើ។')+'</p></details>';
    $('quickGuard').value=quickGuard;
    $('quickGuard').onchange=e=>{quickGuard=e.target.value;};
    $('quickActualDate').onchange=e=>{quickActualDate=e.target.value;};
    $('quickClock').onchange=e=>{quickClock=e.target.value;};
    $('quickNow').onclick=()=>{const n=now();quickActualDate=n.slice(0,10);quickClock=n.slice(11,16);$('quickActualDate').value=quickActualDate;$('quickClock').value=quickClock;};
    function switchShift(value){quickShift=value;quickActualDate='';quickClock='';quickGuard='';quickNotice='';renderQuick();}
    $('quickDay').onclick=()=>switchShift('D');$('quickNight').onclick=()=>switchShift('N');
    $('quickDate').onchange=e=>{if(validDate(e.target.value)){planDate.value=e.target.value;quickNotice='';renderCounts();}};
    $('quickRules').onclick=openRules;$('quickStaff').onclick=openSetup;
    $('quickSummary').onclick=()=>{if(typeof g.openPatrolTelegram==='function')g.openPatrolTelegram();};
    $('quickSave').onclick=async()=>{
      if(quickBusy)return;
      const person=people.find(p=>staffKey(p)===$('quickGuard').value),n=now();
      const live=shiftContext(rules,n.slice(0,10),n.slice(11,16)),useLive=!quickClock&&!quickActualDate&&live.day===day&&live.shift===sh;
      const d=useLive?n.slice(0,10):$('quickActualDate').value,time=useLive?n.slice(11,16):$('quickClock').value;
      const message=$('quickStatus');
      if(!person||!validDate(d)||!validTime(time)||stamp(d,time)>n){message.textContent=L('請選巡邏員及已完成的實際時間。','Select the guard and a valid past completion time.','ជ្រើសអ្នកល្បាត និងម៉ោងបញ្ចប់ពិត។');return;}
      const c=shiftContext(rules,d,time);
      if(c.day!==day||c.shift!==sh){message.textContent=L('實際日期及時間不屬於所選班次。夜班跨日請使用實際日期。','The actual time is outside this shift. For overnight patrols, use the actual calendar date.','ម៉ោងពិតមិនស្ថិតក្នុងវេននេះ។ វេនយប់ប្រើថ្ងៃពិត។');return;}
      if(!routePoints.length)return;
      const row={date:d,shiftDate:day,time,guard:person.name,guardId:person.empId||person.id,shift:sh,status:'ok',note:'',photos:[],location:'Manual round',round:{source:'failed',points:routePoints.map(p=>({...p,checked:true}))}};
      if(events.some(r=>sameEvent(r,row))){message.textContent=L('同一人同一時間已有完整巡邏紀錄。','A complete round already exists for this guard and time.','មានកំណត់ត្រាជុំពេញលេញរួច។');return;}
      if(!g.confirm(L('確認已實際巡完全廠所有有效巡邏點？','Confirm that all active factory checkpoints were actually visited?','បញ្ជាក់ថាបានល្បាតគ្រប់ចំណុចពិតប្រាកដ?')))return;
      quickBusy=true;$('quickSave').disabled=true;
      try{const count=await api.save([row],'');quickNotice=count?L('✅ 已儲存 1 趟','✅ Saved 1 round','✅ បានរក្សាទុក ១ ជុំ'):L('已略過重複紀錄','Duplicate skipped','រំលងកំណត់ត្រាស្ទួន');quickGuard='';quickClock='';quickActualDate='';}
      catch(err){quickNotice=err.message;}
      finally{quickBusy=false;renderCounts();}
    };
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
      const note=mode==='off'?E(label(mode)):missing?escL('已到期未達','Due and short','ខ្វះ')+' '+missing:escL('已到期時段無缺','No shortfall in elapsed slots','គ្មានចន្លោះខ្វះ');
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
  async function readStaff(){
    try {
      const data=await g.SEC.Personnel.read();
      roster=Array.isArray(data.db)?data.db:[];
      if(!roster.length&&!triedRosterCloud&&g.navigator.onLine){
        triedRosterCloud=true;
        g.SEC.Personnel.pull({auto:true,silent:true}).then(readStaff).catch(()=>{});
      }
    }catch(_){roster=[];}
    renderCounts();
  }
  function shiftStaff(day,shift){
    const list=guardsFor(day),ids=shiftIds(ruleFor(api.sites(),day),shift);
    return ids.length?list.filter(p=>ids.includes(staffKey(p))):list;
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
    api=options;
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
    $('patrolPlanDate').value=initialShift.day;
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
    g.addEventListener('sec-personnel-updated',readStaff);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)readStaff();});
  }
  g.SECPatrolOps={init,edit,shiftIds,refresh:()=>api&&renderCounts(),actualRounds,eventKey,sameEvent,validDate,shiftContext,assignedPoints,guardIdFor:(day,name)=>{const p=matchGuard(day,name,'');return p?staffKey(p):'';}};
})(typeof window==='undefined'?globalThis:window);
