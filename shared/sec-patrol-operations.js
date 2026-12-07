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
      rule[sh]={mode,min:mode==='hour'||mode==='shift'?min:0,times:mode==='times'?times:[]};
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
    const cfg=rule[shift],dn=minutes(rule.dayStart),nn=minutes(rule.nightStart);
    const begin=shift==='D'?dn:nn, finish=shift==='D'?nn:1440+dn;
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
    module.exports={validDate,validTime,offset,ruleFor,shiftFor,emptyRule,normalizeRule,actualRounds,coverage,eventKey,sameEvent};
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
  function route(day){
    const points=api.points(day);
    return points.map(p=>({...p,checked:false}));
  }
  function renderCounts(){
    const host=$('patrolCounts'),input=$('patrolPlanDate');
    if(!host||!input)return;
    const day=validDate(input.value)?input.value:today(), rule=ruleFor(api.rules(),day);
    const staff=guardsFor(day);
    const guardList=$('patrolStaffList');
    guardList.innerHTML=staff.map(p=>'<option value="'+E(p.name)+'" label="'+E(p.empId||'')+'"></option>').join('');
    api.onStaff(staff);
    if(!rule){host.textContent=L('尚未設定日夜規定。可直接登記已完成的巡邏。','Set shift targets when ready. Completed rounds can already be logged.','អាចកត់ត្រាការល្បាតដែលបានបញ្ចប់។');return;}
    const events=api.rounds();
    host.innerHTML=['D','N'].map(sh=>{
      const c=coverage(rule,day,sh,events,now()),mode=rule[sh].mode;
      const labelTime=sh==='D'?rule.dayStart+'–'+rule.nightStart:rule.nightStart+'–'+rule.dayStart+' +1';
      const head=E(label(sh))+' · '+E(labelTime)+' · '+escL('實做','Actual','បានធ្វើ')+' '+c.actual+
        (c.target?' · '+escL('達成','Met','គ្រប់')+' '+c.met+'/'+c.target:'');
      const missing=c.rows.length?c.due:Math.max(0,c.due-c.met);
      const note=mode==='off'?E(label(mode)):missing?escL('已到期未達','Due and short','ខ្វះ')+' '+missing:escL('已到期時段無缺','No shortfall in elapsed slots','គ្មានចន្លោះខ្វះ');
      const rows=c.rows.map(s=>'<li>'+E(s.date===day?s.time:s.date.slice(5)+' '+s.time)+(s.end?'–'+E(s.end):'')+' · '+s.actual+'/'+s.target+' '+(s.actual>=s.target?'✓':s.due?'⚠':'…')+'</li>').join('');
      return '<section><b>'+head+'</b><small style="display:block">'+note+'</small>'+
        (rows?'<details><summary>'+escL('查看各時段','View time slots','មើលតាមម៉ោង')+'</summary><ul>'+rows+'</ul></details>':'')+'</section>';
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
  function matchGuard(day,name,id){
    const staff=guardsFor(day);
    const matches=staff.filter(p=>id?String(p.empId)===id:key(p.name)===key(name));
    return matches.length===1?matches[0]:null;
  }
  function addRow(row={}){
    const host=$('patrolBatchRows'),index=++seq;
    const day=row.date||$('patrolPlanDate').value||today(),entry=document.createElement('article');
    entry.className='card patrol-round-entry';
    entry.dataset.index=String(index);
    entry.innerHTML='<div class="row patrol-round-tools"><b>'+escL('巡邏趟次','Patrol round','ជុំល្បាត')+'</b><button type="button" class="btn sm ok" data-r-ok>'+escL('✅ 這趟全 OK','✅ All OK for this round','✅ ជុំនេះធម្មតា')+'</button>'+
      '<button type="button" class="btn sm gh" data-r-remove>'+escL('移除這列','Remove row','ដកជួរនេះ')+'</button></div>'+
      '<div class="grid g3"><label class="f">'+escL('實際日期','Actual date','កាលបរិច្ឆេទ')+'<input data-r-date type="date" value="'+E(day)+'"></label>'+
      '<label class="f">'+escL('實際時間','Actual time','ម៉ោងពិត')+'<input data-r-time type="time" value="'+E(row.time||'')+'"></label>'+
      '<label class="f">'+escL('巡邏員','Guard','អ្នកល្បាត')+'<input data-r-guard list="patrolStaffList" autocomplete="off" value="'+E(row.guard||'')+'"></label>'+
      '<label class="f">'+escL('保安名冊','Guard roster','បញ្ជីសន្តិសុខ')+'<select data-r-roster><option value="">'+escL('選人員或輸入姓名','Choose or type a name','ជ្រើស ឬបញ្ចូលឈ្មោះ')+'</option></select></label>'+
      '<label class="f">'+escL('巡更棒狀態','Wand status','ស្ថានភាពឧបករណ៍')+'<select data-r-wand><option value="failed">'+escL('故障／無法打點','Unavailable','មិនដំណើរការ')+'</option><option value="manual">'+escL('一般人工補登','Other manual entry','បញ្ចូលដោយដៃ')+'</option></select></label>'+
      '<label class="f">'+escL('巡邏結果','Result','លទ្ធផល')+'<select data-r-result><option value="">'+escL('待確認','Review required','ត្រូវពិនិត្យ')+'</option><option value="ok">'+escL('正常','OK','ធម្មតា')+'</option><option value="issue">'+escL('異常','Issue','បញ្ហា')+'</option></select></label></div>'+
      '<details data-r-route><summary></summary><div class="patrol-route-list"></div></details>'+
      '<label class="f">'+escL('備註／漏巡原因','Note / reason for missed checkpoints','កំណត់ចំណាំ')+'<textarea data-r-note rows="2">'+E(row.note||'')+'</textarea></label>'+
      '<details><summary>'+escL('照片（選填）','Photos (optional)','រូបថត')+'</summary><button type="button" class="btn sm gh" data-r-add-photo>'+escL('拍照或選圖','Camera or album','ថត ឬជ្រើសរូប')+'</button><div data-r-photos></div></details>';
    let photos=(row.photos||[]).slice(0,4),personId=row.guardId||'', points=row.round?.points?.map(p=>({...p}))||route(day);
    const find=s=>entry.querySelector(s),date=find('[data-r-date]'), guard=find('[data-r-guard]');
    const result=find('[data-r-result]'),status=find('[data-r-wand]'),rosterSelect=find('[data-r-roster]');
    const list=find('.patrol-route-list'),summary=find('summary');
    if(row.status)result.value=row.status;
    status.value=row.round?.source==='manual'?'manual':'failed';
    function paintRoster(){
      const staff=guardsFor(date.value), selected=staff.find(p=>p.id===personId||p.empId&&p.empId===personId);
      rosterSelect.innerHTML='<option value="">'+escL('選人員或輸入姓名','Choose or type a name','ជ្រើស ឬបញ្ចូលឈ្មោះ')+'</option>'+
        staff.map(p=>'<option value="'+E(p.empId||p.id)+'">'+E([p.empId,p.name].filter(Boolean).join(' · '))+'</option>').join('');
      if(selected)rosterSelect.value=selected.empId||selected.id;
    }
    function updateCount(){summary.textContent=L('已確認巡邏點','Checkpoints visited','ចំណុចបានទៅ')+' '+points.filter(p=>p.checked).length+'/'+points.length;}
    function paintRoute(){
      list.innerHTML=points.map((p,i)=>'<label><input type="checkbox" data-r-point="'+i+'" '+(p.checked?'checked':'')+'> '+E(p.label)+'</label>').join('');
      updateCount();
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
    list.addEventListener('change',e=>{
      if(e.target.matches('[data-r-point]')){
        points[+e.target.dataset.rPoint].checked=e.target.checked;updateCount();
      }
    });
    date.addEventListener('change',()=>{if(validDate(date.value)){points=route(date.value);paintRoute();paintRoster();}});
    guard.addEventListener('input',()=>{personId='';rosterSelect.value='';});
    rosterSelect.addEventListener('focus',paintRoster);
    rosterSelect.addEventListener('change',()=>{
      const p=guardsFor(date.value).find(p=>(p.empId||p.id)===rosterSelect.value);
      if(p){personId=p.empId||p.id;guard.value=p.name;}
    });
    find('[data-r-remove]').onclick=()=>{if(editing)cancelEdit();else entry.remove();};
    find('[data-r-ok]').onclick=()=>{
      points.forEach(p=>{p.checked=true;});
      if(result.value!=='issue')result.value='ok';
      paintRoute();
    };
    entry.collect=()=>{
      const d=date.value,time=find('[data-r-time]').value,who=guard.value.trim(),note=find('[data-r-note]').value.trim();
      if(!time&&!who&&!note&&!result.value&&!points.some(p=>p.checked)&&!photos.length)return null;
      const rule=ruleFor(api.rules(),d)||emptyRule();
      const staff=matchGuard(d,who,personId);
      return {date:d,time,guard:who,guardId:personId||staff?.empId||'',shift:shiftFor(time,rule),status:result.value,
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
    $('patrolBatch').scrollIntoView({block:'start'});
  }
  async function save(){
    if(busy)return;
    const cards=[...$('patrolBatchRows').children],out=[],message=$('patrolBatchStatus');
    for(const card of cards){
      const row=card.collect();
      if(!row)continue;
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
        dialog.querySelector('[data-rule-times="'+sh+'"]').style.display=mode==='times'?'':'none';
      }
    }
    function load(){
      const rule=ruleFor(api.rules(),f.effective.value)||emptyRule();
      f.dayStart.value=rule.dayStart;f.nightStart.value=rule.nightStart;
      for(const sh of ['D','N']){
        f[sh+'Mode'].value=rule[sh].mode;f[sh+'Min'].value=rule[sh].min||'';f[sh+'Times'].value=rule[sh].times.join(', ');
        f[sh+'Mode'].onchange=display;
      }
      display();
    }
    f.effective.onchange=load;load();
    form.onsubmit=async e=>{
      e.preventDefault();
      const input={dayStart:f.dayStart.value,nightStart:f.nightStart.value};
      for(const sh of ['D','N'])input[sh]={mode:f[sh+'Mode'].value,min:f[sh+'Min'].value,times:f[sh+'Times'].value};
      const rule=normalizeRule(input);
      if(!rule||!validDate(f.effective.value)){
        error.textContent=L('請核對日夜班起始時間、最低趟數及指定時間是否屬於該班。','Check shift boundaries, target counts and whether listed times are in the right shift.','ពិនិត្យម៉ោងវេន និងចំនួនល្បាត។');return;
      }
      const button=form.querySelector('[type="submit"]');button.disabled=true;
      try{await api.saveRule(f.effective.value,rule);renderCounts();close();}
      catch(e){error.textContent=e.message;button.disabled=false;}
    };
  }
  function init(options){
    api=options;
    $('patrolCountsHost').innerHTML='<div class="row patrol-round-tools"><label class="f">'+escL('巡邏班別日期','Patrol shift date','ថ្ងៃវេនល្បាត')+'<input type="date" id="patrolPlanDate" value="'+today()+'"></label>'+
      btn('patrolRuleButton','⚙ 巡邏時間與趟數','⚙ Patrol times and targets','⚙ ម៉ោង និងចំនួនជុំ')+
      '<a class="btn sm gh" href="ac_sec_personnel_v1.html" target="_blank" rel="noopener">'+escL('保安名冊','Guard roster','បញ្ជីសន្តិសុខ')+' ↗</a></div><div class="grid g2" id="patrolCounts"></div><datalist id="patrolStaffList"></datalist>';
    $('patrolBatch').innerHTML='<h3>'+escL('巡更棒故障 · 整趟登記','Wand unavailable · log completed rounds','ឧបករណ៍ខូច · កត់ត្រាជុំល្បាត')+'</h3><p class="hint">'+
      escL('巡完再填。每趟各填實際時間及人員，正常時可點「這趟全 OK」。多趟填完一次儲存。','Enter rounds after completing them. Record the actual time and guard on each row, then save together.','ក្រោយបញ្ចប់ ត្រូវបញ្ចូលម៉ោងពិត និងអ្នកល្បាត រួចរក្សាទុកទាំងអស់។')+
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
    cancelEdit();renderCounts();readStaff();
    g.addEventListener('sec-personnel-updated',readStaff);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)readStaff();});
  }
  g.SECPatrolOps={init,edit,refresh:()=>api&&renderCounts(),actualRounds,eventKey,sameEvent,validDate};
})(typeof window==='undefined'?globalThis:window);
