/* Gate, warehouse and forklift share the SEC ledger. The summary also reads the GA generator ledger. */
(function(){
'use strict';
const S=window.SEC,A=window.SECAccessModel,T=window.SECEntryTime,L=(...v)=>S.L(...v),E=S.esc,$=id=>document.getElementById(id);
const toolbar=[
  ['gate','🚪','大門人車','Gate people & vehicles','ច្រកចេញចូល'],
  ['warehouse','📦','倉庫人員','Warehouse staff','បុគ្គលិកឃ្លាំង'],
  ['forklift','🚜','叉車','Forklift','រថយន្តលើក'],
  ['generator','⚡','發電機供電','Generator power','ម៉ាស៊ីនភ្លើង'],
  ['summary','📋','整合總表','Combined ledger','បញ្ជីរួម']
];
const params=new URLSearchParams(location.search);
const aliases={wh:'warehouse',fk:'forklift'};
const periods=['day','week','month','year'];
const accessTitle=()=>L('進出登記','Access registers','បញ្ជីចេញចូល');
function requestedTab(q){
  const value=q.get('tab')||aliases[q.get('type')];
  return toolbar.some(tab=>tab[0]===value)?value:'gate';
}
let page=requestedTab(params);
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Phnom_Penh',dateStyle:'short'}).format(new Date());
const typeMap=[['personal','個人','Individual','បុគ្គល'],['company','公司','Company','ក្រុមហ៊ុន'],['government','政府','Government','រដ្ឋាភិបាល'],['employee','員工','Employee','បុគ្គលិក'],['other','其他','Other','ផ្សេងៗ']];
const warehouses=[['finished','成品倉','Finished goods','ឃ្លាំងទំនិញសម្រេច'],['material','主料倉','Main materials','ឃ្លាំងវត្ថុធាតុដើម']];
const knownWarehouse=k=>warehouses.some(w=>w[0]===k);
const validWarehouseTab=k=>knownWarehouse(k)||k==='legacy';
let warehouseScope=validWarehouseTab(params.get('warehouse'))?params.get('warehouse'):'finished';
const warehouseTabFor=place=>knownWarehouse(normalWarehouse(place))?normalWarehouse(place):'legacy';
const factories=[['factoryA','A 廠','Factory A','រោងចក្រ A'],['factoryB','B 廠','Factory B','រោងចក្រ B']];
const factoryName=v=>translate(factories,v);
function factoryKey(value){
  const raw=A.text(value);
  if(/^(factory\s*b|b\s*廠|b|廠\s*b)$/i.test(raw))return 'factoryB';
  if(/^(factory\s*a|a\s*廠|a|廠\s*a)$/i.test(raw))return 'factoryA';
  return '';
}
let forkliftFactory=factoryKey(params.get('factory'))||'factoryA';
const work=[['load','上櫃／裝櫃','Container loading','ផ្ទុកកុងតឺន័រ'],['transport','運送','Transport','ដឹកជញ្ជូន']];
const reasons=[
  ['visit','拜訪／會議','Visit / meeting'],['delivery','收料／送貨','Delivery'],['pickup','取貨','Collection'],
  ['service','維修／施工','Service / repair'],['audit','稽查／驗廠','Inspection / audit'],['work','工作／公務','Work / official duty'],
  ['other','其他','Other']
];
const departments=['Admin','HR','GA','Compliance','Warehouse','Production','Cutting','Sewing','QC','IE','IT','Maintenance','Finance','Shipping'];
const translate=(p,v)=>{const x=p.find(a=>a[0]===v);return x?L(...x.slice(1)):v||'';};
const option=(pairs,v,empty=L('請選擇','Select','ជ្រើសរើស'))=>[['',empty],...pairs].map(([id,label])=>'<option value="'+E(id)+'" '+(id===v?'selected':'')+'>'+E(label)+'</option>').join('');
const labels=list=>list.map(x=>[x[0],L(...x.slice(1))]);
const dateValid=d=>window.VRTLogScan?.date(d)||'';
const exact=t=>window.VRTLogScan?.time(t,true)||'';
const warehouseName=v=>translate(warehouses,v)||'';
const categoryName=k=>{const x=toolbar.find(y=>y[0]===k);return x?L(...x.slice(2,5)):k;};
const labelsFor=(id)=>({
  inDate:L('進入日期','In date','ថ្ងៃចូល'),inTime:L('進入時間','In time','ម៉ោងចូល'),
  outDate:L('離開日期','Out date','ថ្ងៃចេញ'),outTime:L('離開時間','Out time','ម៉ោងចេញ'),
  name:L('姓名／駕駛','Name / driver','ឈ្មោះ'),emp:L('工號','Employee ID','លេខបុគ្គលិក'),
  dept:L('來訪部門','Department visited','ផ្នែក'),pass:L('訪客證號','Visitor pass','លេខប័ណ្ណ'),
  host:L('拜訪人員','Person visited','អ្នកជួប'),visitorType:L('來訪類別','Visitor type','ប្រភេទភ្ញៀវ'),
  org:L('公司／機關名稱','Company / agency','ក្រុមហ៊ុន / អង្គភាព'),reason:L('原因／用途','Reason / work','មូលហេតុ'),
  note:L('備註','Notes','កំណត់ចំណាំ'),plate:L('車牌／車號','Plate / vehicle','ស្លាកលេខ'),
  place:L('倉庫','Warehouse','ឃ្លាំង'),kind:L('類別','Type','ប្រភេទ')
})[id];
const root=$('accessRoot'),nav=$('accessNav'),genPanel=$('generatorPanel'),genRoot=$('useRoot'),TOOL='gatelog';
const PER=new S.Period(periods.includes(params.get('period'))?params.get('period'):'day');
PER.at=S.parseD(dateValid(params.get('date'))||day());
let rows=[],generators=[],hrPromise,employees=[],editId='',editBase,photos=[],busy=false,ready=false;
let generator,summarySynced=false;
const editorDrafts=new Map();
const filterKeys=toolbar.map(([key])=>key).concat(['warehouse:finished','warehouse:material','warehouse:legacy','forklift:factoryA','forklift:factoryB']);
const filtersByTab=Object.fromEntries(filterKeys.map(key=>[key,{kind:'',status:'',query:'',limit:80}]));
const panelKey=()=>page==='warehouse'?'warehouse:'+warehouseScope:page==='forklift'?'forklift:'+forkliftFactory:page;
let filters=filtersByTab[panelKey()];

function ref(){return S.ymd(PER.at);}
function routeURL(tab,date=ref(),period=PER.mode,scope=tab==='forklift'?forkliftFactory:warehouseScope){
  const url=new URL(location.href);
  url.searchParams.delete('type');
  url.searchParams.set('tab',tab);
  if(tab==='warehouse')url.searchParams.set('warehouse',scope);else url.searchParams.delete('warehouse');
  if(tab==='forklift')url.searchParams.set('factory',scope);else url.searchParams.delete('factory');
  url.searchParams.set('date',date);
  url.searchParams.set('period',period);
  return url;
}
function updateLocation(method){history[method](null,'',routeURL(page));}
function setDay(d){
  if(dateValid(d))PER.at=S.parseD(d);
  filters.limit=80;
  updateLocation('replaceState');
}
function paintNav(){
  nav.setAttribute('aria-label',accessTitle());
  if(!nav.children.length){
    for(const [id,icon] of toolbar){
      const b=document.createElement('button');
      b.type='button';b.className='btn access-tab';b.id='access-tab-'+id;b.dataset.tab=id;b.dataset.vrtMenuKey=id;
      b.setAttribute('role','tab');b.setAttribute('aria-controls',id==='generator'?'generatorPanel':'accessRoot');
      b.innerHTML='<span class="access-tab-icon" aria-hidden="true">'+icon+'</span><span class="access-tab-label" data-vrt-menu-label></span>';
      nav.append(b);
    }
  }
  for(const b of nav.children){
    const active=b.dataset.tab===page;
    b.classList.toggle('on',active);
    b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;
    b.querySelector('.access-tab-label').textContent=categoryName(b.dataset.tab);
  }
}
function rememberEditor(){
  const form=$('accessForm');
  if(form)editorDrafts.set(panelKey(),{id:editId,base:editBase,fields:Object.fromEntries(new FormData(form)),pairs:T.readIntervals(form),people:T.readPeople(form),photos:photos.slice(),details:!!form.querySelector('details')?.open});
  else editorDrafts.delete(panelKey());
}
function legacyWarehouse(){return page==='warehouse'&&warehouseScope==='legacy';}
function warehouseHeading(){
  return warehouseScope==='legacy'?L('舊倉紀錄','Legacy warehouse records','កំណត់ត្រាឃ្លាំងចាស់'):warehouseName(warehouseScope);
}
function locationTabs(){
  if(page!=='warehouse'&&page!=='forklift')return '';
  const wh=page==='warehouse',selected=wh?warehouseScope:forkliftFactory,options=wh?warehouses:factories;
  const showLegacy=wh&&(warehouseScope==='legacy'||rows.some(r=>A.live(r)&&r.kind==='wh'&&warehouseTabFor(r.place)==='legacy'));
  const icons=wh?['📦','🧵']:['🏭','🏭'];
  return '<div class="access-location-tabs" role="group" aria-label="'+E(wh?labelsFor('place'):L('廠別','Factory','រោងចក្រ'))+'">'+
    options.map(([id,...label],i)=>'<button class="access-location-pill" type="button" data-access-scope="'+id+'" aria-pressed="'+(id===selected)+'">'+icons[i]+' '+E(L(...label))+'</button>').join('')+
    (showLegacy?'<button class="access-location-pill" type="button" data-access-scope="legacy" aria-pressed="'+(warehouseScope==='legacy')+'">'+
      E(L('舊倉紀錄','Legacy warehouse records','កំណត់ត្រាឃ្លាំងចាស់'))+'</button>':'')+'</div>';
}
function setHeaderTools(){
  for(const [id,hide] of [['btnHub',['generator','summary'].includes(page)||legacyWarehouse()],['btnReport',true],['btnUp',page==='summary'],['btnSmart',page==='summary'||legacyWarehouse()]]){
    const b=$(id);if(b)b.style.display=hide?'none':'';
    document.querySelectorAll('[data-proxy="'+id+'"]').forEach(el=>{el.style.display=hide?'none':'';});
  }
}
let genPeriodRevision=0;
async function renderGeneratorPeriods(){
  if(page!=='generator'||!generator)return;
  generatorPeriod();
  updateLocation('replaceState');
  const host=$('accessGenPeriods'),order=++genPeriodRevision;
  host.hidden=PER.mode==='day';
  if(host.hidden){renderPeriods(host,[]);return;}
  try{
    const periods=await GAUsage.readGeneratorRuns();
    if(order===genPeriodRevision&&page==='generator'&&PER.mode!=='day')renderPeriods(host,periods);
  }catch(err){S.bootError(err);}
}
function mountGenerator(){
  if(!window.GAUsage){
    genRoot.textContent=L('發電機登記元件未載入，請重新整理。','Generator component could not load. Reload the page.','សូមផ្ទុកទំព័រម្តងទៀត។');
    return;
  }
  if(!generator){
    generator=GAUsage.mount(genRoot,{tabs:['gen'],tab:'gen',security:true,operatingLog:true,date:ref(),period:PER.mode,timePicker:T});
    const body=genRoot.querySelector('.gu-body');
    if(body)new MutationObserver(()=>{void renderGeneratorPeriods();}).observe(body,{childList:true});
    void renderGeneratorPeriods();
    return;
  }
  generator.state.day=ref();
  generator.state.month=ref().slice(0,7);
  generator.state.period=PER.mode;
  generator.render();
}
function generatorPeriod(){
  if(page!=='generator'||!generator)return;
  if(dateValid(generator.state.day))PER.at=S.parseD(generator.state.day);
  if(periods.includes(generator.state.period))PER.mode=generator.state.period;
}
function showTab(tab,{date,period,warehouse,factory,fromHistory=false}={}){
  if(busy||document.querySelector('.gu-ov, dialog[open]')){
    if(fromHistory)updateLocation('replaceState');
    return;
  }
  const nextWarehouse=validWarehouseTab(warehouse)?warehouse:warehouseScope;
  const nextFactory=factoryKey(factory)||forkliftFactory;
  const changePanel=tab!==page||tab==='warehouse'&&nextWarehouse!==warehouseScope||tab==='forklift'&&nextFactory!==forkliftFactory;
  if(!changePanel&&!date&&!period)return;
  generatorPeriod();
  if(page!=='generator')rememberEditor();
  if(dateValid(date))PER.at=S.parseD(date);
  if(periods.includes(period))PER.mode=period;
  if(!fromHistory&&changePanel)updateLocation('replaceState');
  page=tab;warehouseScope=nextWarehouse;forkliftFactory=nextFactory;filters=filtersByTab[panelKey()];editId='';
  if(!fromHistory)updateLocation('pushState');
  render();
  if(page==='summary')void readSummary();
}
nav.addEventListener('click',e=>{
  const b=e.target.closest('[data-tab]');
  if(b&&nav.contains(b))showTab(b.dataset.tab);
});
nav.addEventListener('keydown',e=>{
  const keys={ArrowRight:1,ArrowLeft:-1};
  const order=[...nav.querySelectorAll(':scope > button[data-tab]')].map(b=>b.dataset.tab);
  const i=order.indexOf(page);
  if(i<0)return;
  const j=e.key==='Home'?0:e.key==='End'?order.length-1:e.key in keys?(i+keys[e.key]+order.length)%order.length:-1;
  if(j<0)return;
  e.preventDefault();showTab(order[j]);$('access-tab-'+page).focus();
});
root.addEventListener('click',e=>{
  const place=e.target.closest('[data-access-scope]');
  if(place){
    const key=place.dataset.accessScope;
    showTab(page,page==='warehouse'?{warehouse:key}:{factory:key});
    root.querySelector('[data-access-scope="'+key+'"]')?.focus({preventScroll:true});
    return;
  }
  const a=e.target.closest('[data-access-link]');
  if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const q=new URL(a.href).searchParams;
  e.preventDefault();showTab(requestedTab(q),{date:q.get('date'),period:q.get('period'),warehouse:q.get('warehouse'),factory:q.get('factory')});
});
window.addEventListener('popstate',()=>{
  const q=new URLSearchParams(location.search);
  showTab(requestedTab(q),{date:q.get('date'),period:q.get('period'),warehouse:q.get('warehouse')||'finished',factory:q.get('factory')||'factoryA',fromHistory:true});
});
function savePhotoHtml(entries){
  return entries?.length?'<details><summary>📷 '+E(L('檢視照片','View photos','មើលរូបថត'))+'</summary>'+S.photoListHtml(entries,false)+'</details>':'';
}
function normalWarehouse(v){
  const s=String(v||'').trim();
  if(/^(finished|fg)$|成品|finished.?goods/i.test(s))return 'finished';
  if(/^(material|main|rm)$|主料|main.?materials?|raw.?materials?/i.test(s))return 'material';
  if(/^(wha|whb)$/i.test(s))return /^wha$/i.test(s)?'whA':'whB';
  if(/^(a|b)$|warehouse\s*[ab]|[ab]\s*(廠|倉)/i.test(s))return /^a$|warehouse\s*a|a\s*(廠|倉)/i.test(s)?'whA':'whB';
  return s;
}
function historicalPlace(v){
  return v==='whA'?L('舊稱 A 倉','Legacy Warehouse A','ឃ្លាំង A ចាស់'):v==='whB'?L('舊稱 B 倉','Legacy Warehouse B','ឃ្លាំង B ចាស់'):warehouseName(v);
}
function normalizeWork(v){
  const s=String(v||'').trim();
  if(/^(load|loading)$|裝櫃|装柜|上櫃|上柜|container loading/i.test(s))return 'load';
  if(/transport|delivery|運送|運輸|运输|搬運/i.test(s))return 'transport';
  return s;
}
function normalizeChoice(value,choices){
  const t=A.token(value);
  return choices.find(x=>x.some(v=>A.token(v)===t))?.[0]||A.text(value);
}
function forkliftNumber(v){
  const s=String(v||'').normalize('NFKC').trim(),m=s.match(/^(?:(?:forklift|叉車|堆高機|fk)\s*[-#]?\s*)?(?:no\.?\s*|#)?0*([12])(?:\s*(?:號車?|号车?))?$/i);
  return m?m[1]:s;
}
function findEmployee(no,d){
  const n=A.employeeId(no);
  if(!n)return;
  const matches=employees.filter(p=>A.employeeId(p.id)===n);
  const active=matches.filter(p=>!window.VRTPeople?.activeOn||VRTPeople.activeOn(p,d));
  return active.length===1?active[0]:matches.length===1?matches[0]:undefined;
}
function getHR(){
  if(hrPromise)return hrPromise;
  const api=()=>window.VRTPeople.loadHR().then(h=>{employees=h?.people||[];});
  hrPromise=(window.VRTPeople?api():new Promise((resolve,reject)=>{
    const e=document.createElement('script');e.src='../vrt-prod/vrt-people-v1.js?v=2.1.6';e.onload=()=>api().then(resolve,reject);e.onerror=reject;document.head.append(e);
  })).catch(()=>{hrPromise=null;});
  return hrPromise;
}
function resolved(row){
  const h=findEmployee(row.emp,row.inDate||row.outDate||row.date);
  if(h){row.name=row.name||h.name||h.en||'';row.staffDept=row.staffDept||h.grp||h.dept||'';}
  return row;
}
function mergeVersions(a,b){
  const list=new Map(a.filter(r=>r?.id).map(r=>[r.id,r]));
  for(const r of b||[]){
    if(!r?.id)continue;
    const prior=list.get(r.id);
    if(!prior||(r.updatedAt||'')>(prior.updatedAt||'')||((r.updatedAt||'')===(prior.updatedAt||'')&&(r._del||r._deleted)))list.set(r.id,r);
  }
  return [...list.values()];
}
let localQueue=Promise.resolve();
function write(change){
  const task=async()=>{
    const current=mergeVersions(rows,await S.dbGet(TOOL,[]));
    const next=change(current);
    if(await S.dbPut(TOOL,next)===false)throw Error(L('儲存失敗，請重試','Save failed, retry','រក្សាទុកមិនបាន'));
    rows=next;renderList();
  };
  const work=()=>navigator.locks?navigator.locks.request('sec-access-ledger',task):task();
  const pending=localQueue.then(work);localQueue=pending.catch(()=>{});return pending;
}
async function upload(){
  rows=mergeVersions(rows,await S.dbGet(TOOL,[]));
  const live=rows.filter(A.live);
  return S.cloudPush(TOOL,rows,{n:live.length,last:live.map(r=>r.date).sort().pop()||''});
}
async function download(opts){
  const remote=await S.cloudPull(TOOL,opts);
  await write(old=>mergeVersions(old,remote));
  return true;
}
function textField(key,value,type='text',opts={}){
  const attr=opts.required?' required':'';
  return '<label>'+E(opts.label||labelsFor(key))+'<input name="'+key+'" type="'+type+'" '+(type==='time'?'step="1" ':'')+
    (opts.list?'list="'+opts.list+'" ':'')+(opts.numeric?'inputmode="numeric" ':'')+'value="'+E(value||'')+'"'+attr+'></label>';
}
function selectField(key,value,choices,required=false,caption=''){
  return '<label>'+E(caption||labelsFor(key))+'<select name="'+key+'"'+(required?' required':'')+'>'+option(choices,value)+'</select></label>';
}
function filterForm(){
  return '<div class="access-controls"><label>'+E(L('日期','Date','ថ្ងៃ'))+'<input type="date" id="accessDate" value="'+E(ref())+'"></label>'+
    (page==='summary'?'<label>'+E(L('類別','Category','ប្រភេទ'))+'<select id="accessKind">'+option(toolbar.slice(0,4).map(x=>[x[0],categoryName(x[0])]),filters.kind,L('全部','All','ទាំងអស់'))+'</select></label>':'')+
    '<label>'+E(L('進出狀態','Status','ស្ថានភាព'))+'<select id="accessStatus">'+option([['open',L('已進，待補出','Entered / awaiting out','បានចូល')],['closed',L('已有進出','Both times','គ្រប់ម៉ោង')],['exit',L('僅有離開','Exit only','ចេញតែប៉ុណ្ណោះ')]],filters.status,L('全部','All','ទាំងអស់'))+'</select></label>'+
    '<label>'+E(L('搜尋紀錄','Search records','ស្វែងរក'))+'<input type="search" id="accessSearch" value="'+E(filters.query)+'" placeholder="'+E(L('工號／姓名／車牌／證號','ID / name / plate / pass'))+'"></label></div>';
}
function render(){
  if(!ready)return;
  document.title=accessTitle()+' | PSJ Security';
  const heading=document.querySelector('.hdr-t1');
  if(heading)heading.textContent=accessTitle();
  paintNav();setHeaderTools();
  root.hidden=page==='generator';genPanel.hidden=page!=='generator';
  root.setAttribute('aria-labelledby','access-tab-'+page);
  if(page==='generator'){
    root.replaceChildren();
    mountGenerator();
    return;
  }
  root.innerHTML='<h2>'+E(categoryName(page))+'</h2>'+locationTabs()+
    (page==='summary'||legacyWarehouse()?'':('<div class="row"><button class="btn" id="accessAdd">＋ '+E(L('登記當天','Log this day','កត់ត្រាថ្ងៃនេះ'))+'</button>'+
      '<button class="btn gh" id="accessPhoto">📷 '+E(L('直拍辨識','Scan with camera','ថតស្កេន'))+'</button>'+
      '<button class="btn gh" id="accessImport">📥 '+E(L('選照片／PDF／Excel','Photo / PDF / Excel','រូបថត / PDF / Excel'))+'</button></div>'))+(page==='summary'?'':'<section id="accessEditor"></section>')+
    '<div class="card" style="margin-top:8px">'+S.periodNavHtml('accessPeriod')+filterForm()+
    '<button class="btn sm gh" id="accessExport">⬇ Excel</button><div id="accessPeriods"></div><div id="accessList"></div></div>';
  S.bindPeriodNav('accessPeriod',PER,()=>{filters.limit=80;$('accessDate').value=ref();updateLocation('replaceState');renderList();});
  $('accessDate').onchange=e=>{
    setDay(e.target.value);
    root.querySelector('.plabel').textContent=PER.label();
    renderList();
  };
  for(const [id,key] of [['accessKind','kind'],['accessStatus','status'],['accessSearch','query']]){
    const field=$(id);
    if(field)field.onchange=e=>{filters[key]=e.target.value.trim();filters.limit=80;renderList();};
  }
  $('accessExport').onclick=exportRows;
  if(page!=='summary'){
    if(!legacyWarehouse()){
      $('accessAdd').onclick=()=>presentEditor();
      $('accessPhoto').onclick=()=>scan(true);
      $('accessImport').onclick=()=>scan(false);
    }
    const draft=editorDrafts.get(panelKey());
    if(draft){
      const original=draft.id?rows.find(r=>r.id===draft.id&&A.live(r)):null;
      if(original||!draft.id)presentEditor(draft.base||original,false,draft);
      else editorDrafts.delete(panelKey());
    }
  }
  renderList();
}
function listRows(limitPeriod=true){
  const types=A.distinctRows(rows.filter(A.live));
  const all=page==='summary'?types.concat(generators):types.filter(r=>A.pageKind(r)===page);
  const range=PER.range(),query=filters.query.toLowerCase();
  return all.filter(r=>{
    if(limitPeriod&&!A.within(r,range)||filters.kind&&A.pageKind(r)!==filters.kind)return false;
    if(page==='warehouse'&&warehouseTabFor(r.place)!==warehouseScope)return false;
    if(page==='forklift'&&A.forkliftFactory(r)!==forkliftFactory)return false;
    const t=A.stamps(r),state=t.inTime?(t.outTime?'closed':'open'):'exit';
    return (!filters.status||state===filters.status)&&(!query||[r.plate,r.emp,r.name,operatorText(r),r.pass,r.dept,r.staffDept,r.org,r.host,r.unit,r.reason,r.note].join(' ').toLowerCase().includes(query));
  }).sort((a,b)=>{
    const x=A.stamps(a),y=A.stamps(b);
    return ((y.inDate||y.outDate||b.date)+(y.inTime||y.outTime)).localeCompare((x.inDate||x.outDate||a.date)+(x.inTime||x.outTime));
  });
}
function rowScope(r){
  return r.kind==='wh'?warehouseTabFor(r.place):r.kind==='fk'?A.forkliftFactory(r):undefined;
}
function rowLabel(r){
  return r.kind==='wh'?historicalPlace(r.place):r.kind==='fk'?factoryName(A.forkliftFactory(r)):'';
}
function renderPeriods(host,records){
  if(!host||!S.periodTable)return;
  const m=(zh,en,km,color,v)=>({zh,en,km,color,v});
  const dateOf=r=>A.stamps(r).inDate||A.stamps(r).outDate||r.date;
  const clockOf=(r,k)=>{const stamp=A.stamps(r);return stamp[k+'Time']?(stamp[k+'Date']!==dateOf(r)?stamp[k+'Date']+' ':'')+stamp[k+'Time']:'';};
  const columns=[
    m('日期','Date','ថ្ងៃ','',dateOf),
    m('姓名／機台','Name / unit','ឈ្មោះ / ម៉ាស៊ីន','',r=>[operatorText(r)||r.name||r.emp,r.plate||r.unit].filter(Boolean).join(' · ')),
    m('進／開機','In / Start','ចូល / បើក','',r=>clockOf(r,'in')),
    m('出／關機','Out / Stop','ចេញ / បិទ','',r=>clockOf(r,'out')),
    m('原因／用途','Reason / work','មូលហេតុ','',r=>summaryDetails(r))
  ];
  S.periodTable(host,{per:PER,rows:records,date:dateOf,
    metrics:[
      m('筆數','Records','ជួរ','#2563eb',rs=>rs.length),
      m('進／開機','In / Start','ចូល / បើក','#15803d',rs=>rs.filter(r=>A.stamps(r).inTime).length),
      m('出／關機','Out / Stop','ចេញ / បិទ','#b91c1c',rs=>rs.filter(r=>A.stamps(r).outTime).length)
    ],bar:[1,2],onPick:()=>{updateLocation('replaceState');render();},
    list:{cols:columns,open:(r,drawer)=>{
      if(page==='summary'){
        drawer.close();showTab(A.pageKind(r),{date:r.date,period:'day',warehouse:r.kind==='wh'?rowScope(r):undefined,factory:r.kind==='fk'?rowScope(r):undefined});
      }else if(page==='generator'){
        drawer.close();
        PER.mode='day';PER.at=S.parseD(r.date);updateLocation('replaceState');render();
        [...genRoot.querySelectorAll('[data-act=edit]')].find(b=>b.dataset.id===r.id)?.click();
      }else{
        drawer.close();presentEditor(r);
      }
    }}});
}
function operatorText(r,key){
  if(!Array.isArray(r.operators))return '';
  return r.operators.map(p=>key?p[key]:[p.emp,p.name].filter(Boolean).join(' ')).filter(Boolean).join('、');
}
function summaryDetails(r){
  if(r.kind==='gen')return [r.reason,r.note].filter(Boolean).join(' · ');
  if(r.kind==='fk')return [rowLabel(r),translate(work,r.reason),r.staffDept,r.note].filter(Boolean).join(' · ');
  if(r.kind==='wh')return [historicalPlace(r.place),r.staffDept||r.dept,translate(reasons,r.reason),r.note].filter(Boolean).join(' · ');
  return [translate(typeMap,r.visitorType),r.org,r.pass,r.host,r.dept,translate(reasons,r.reason),r.note].filter(Boolean).join(' · ');
}
function showStamp(d,t,rowDate){return t?E(t)+(d&&d!==rowDate?' <small>'+E(d)+'</small>':''):'—';}
function renderList(){
  const host=$('accessList');if(!host)return;
  const list=listRows(),count=list.length;
  if(PER.mode!=='day')renderPeriods($('accessPeriods'),listRows(false));else renderPeriods($('accessPeriods'),[]);
  const captions=[L('日期','Date','ថ្ងៃ'),...(page==='summary'?[labelsFor('kind')]:[]),page==='summary'?L('進／開機','In / Start','ចូល / បើក'):L('進','In','ចូល'),
    page==='summary'?L('出／關機','Out / Stop','ចេញ / បិទ'):L('出','Out','ចេញ'),
    ...(page==='gate'?[labelsFor('name'),L('車牌','Plate','ស្លាកលេខ'),labelsFor('visitorType'),labelsFor('host'),labelsFor('dept'),labelsFor('reason'),labelsFor('pass'),labelsFor('org'),labelsFor('emp'),labelsFor('note')]:
      page==='warehouse'?[labelsFor('place'),labelsFor('emp'),L('姓名','Name','ឈ្មោះ'),L('部門','Department','ផ្នែក'),labelsFor('reason'),labelsFor('note')]:
      page==='forklift'?[L('叉車號','Forklift','រថយន្តលើក'),labelsFor('emp'),L('姓名','Name','ឈ្មោះ'),labelsFor('reason'),labelsFor('note')]:
      [L('人員／車號','Person / vehicle','អ្នក / យាន'),L('明細','Details','ព័ត៌មាន')])];
  host.innerHTML='<p class="access-summary">'+count+' '+E(L('筆','rows','ជួរ'))+'</p><div class="access-ledger"><table><thead><tr>'+
    captions.map(label=>'<th scope="col">'+E(label)+'</th>').join('')+'</tr></thead><tbody>'+
    list.slice(0,filters.limit).map(r=>{
      const t=A.stamps(r),who=[operatorText(r)||[r.emp,r.name].filter(Boolean).join(' · '),r.plate,r.unit].filter(Boolean).join(' · '),category=A.pageKind(r);
      const details=page==='gate'?[r.name,r.plate,translate(typeMap,r.visitorType),r.host,r.dept,translate(reasons,r.reason),r.pass,r.org,r.emp,r.note]:
        page==='warehouse'?[historicalPlace(r.place),r.emp,r.name,r.staffDept||r.dept,translate(reasons,r.reason),r.note]:
        page==='forklift'?[r.plate,r.emp,r.name,translate(work,r.reason),r.note]:[who,summaryDetails(r)];
      const action=t.outTime?showStamp(t.outDate,t.outTime,r.date):E(L('登記出','Record out','កត់ត្រាចេញ'));
      const out=page==='summary'?showStamp(t.outDate,t.outTime,r.date):'<button class="btn sm gh" data-open="'+E(r.id)+'" data-exit="'+(!t.outTime)+'" aria-label="'+E(t.outTime?L('編輯這一列','Edit row','កែជួរ'):L('登記出','Record out','កត់ត្រាចេញ'))+'">'+action+'</button>';
      return '<tr><td>'+E(r.date)+'</td>'+(page==='summary'?'<td><a data-access-link href="'+E(routeURL(category,r.date,'day',rowScope(r)).href)+'">'+E(categoryName(category))+'</a></td>':'')+
        '<td>'+showStamp(t.inDate,t.inTime,r.date)+'</td><td>'+out+'</td>'+details.map((v,i)=>'<td>'+E(v||'')+(i===details.length-1&&(r.scanId||r.photos?.length)?' 📎':'')+'</td>').join('')+'</tr>';
    }).join('')+(!count?'<tr><td colspan="'+captions.length+'">'+E(L('這段期間沒有紀錄','No records in this period','គ្មានកំណត់ត្រា'))+'</td></tr>':'')+
    '</tbody></table></div>'+(count>filters.limit?'<button class="btn gh sm" id="accessMore">'+E(L('更多紀錄','More records','កំណត់ត្រាបន្ថែម'))+'</button>':'');
  host.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{
    const r=rows.find(x=>x.id===b.dataset.open);
    presentEditor(r);
    if(b.dataset.exit==='true')$('accessForm').querySelector('[data-time-pair] [data-entry-time]:last-of-type select')?.focus();
  });
  if($('accessMore'))$('accessMore').onclick=()=>{filters.limit+=80;renderList();};
}
function exportRows(){
  const list=listRows();
  S.exportExcel([{name:'Ledger',rows:[['Type','Date','In Date','In Time','Out Date','Out Time','Employee ID','Name','Plate','Unit','Visitor Type','Visitor Pass','Organization','Person Visited','Department Visited','Warehouse / Factory','Reason','Note'],
    ...list.map(r=>{const t=A.stamps(r);return [A.pageKind(r),r.date,t.inDate,t.inTime,t.outDate,t.outTime,operatorText(r,'emp')||r.emp||'',operatorText(r,'name')||r.name||'',r.plate||'',r.unit||'',r.visitorType||'',r.pass||'',r.org||'',r.host||'',r.dept||'',r.kind==='fk'?A.forkliftFactory(r):r.place||'',r.reason||'',r.note||''];})]}],'sec_'+page+(page==='warehouse'?'_'+warehouseScope:'')+'_'+PER.key()+'.xlsx');
}
function formBody(row,draft){
  const t=A.stamps(row);
  const isGate=page==='gate',isFork=page==='forklift';
  const times=T.intervals({pairs:draft?.pairs||[[t.inTime,t.outTime]],labels:[labelsFor('inTime'),labelsFor('outTime')],multiple:!row.id,tr:L});
  const people=T.people({values:draft?.people||[row],labels:[isGate?labelsFor('name'):L('姓名','Name','ឈ្មោះ'),labelsFor('emp')],
    multiple:!row.id,datalist:'accessEmployees',tr:L});
  return '<div class="access-form-grid">'+
    textField('inDate',t.inDate||t.outDate||row.date||ref(),'date',{label:L('日期','Date','ថ្ងៃ'),required:true})+
    times+
    (t.inDate&&t.outDate&&t.inDate!==t.outDate?'<p class="hint">'+E(L('原離開日期','Recorded exit date','ថ្ងៃចេញដើម'))+' '+E(t.outDate)+'</p>':'')+
    people+
    (isGate?textField('plate',row.plate)+selectField('visitorType',row.visitorType,
      labels(typeMap).concat(row.visitorType&&!typeMap.some(v=>v[0]===row.visitorType)?[[row.visitorType,row.visitorType]]:[]),!row.id):
      isFork?selectField('plate',forkliftNumber(row.plate),[['1',L('1 號車','Forklift 1')],['2',L('2 號車','Forklift 2')]].concat(row.plate&&!['1','2'].includes(forkliftNumber(row.plate))?[[row.plate,row.plate]]:[]),true,L('叉車號','Forklift number')):'')+
    selectField('reason',row.reason,labels(isFork?work:reasons).concat(row.reason&&!(isFork?work:reasons).some(v=>v[0]===row.reason)?[[row.reason,row.reason]]:[]),!row.id&&isFork)+
    '</div><details'+(isGate&&(row.host||row.dept||row.pass||row.org||row.note||row.reason)?' open':'')+'><summary>'+E(L('選填資料','Optional details','ព័ត៌មានជាជម្រើស'))+'</summary><div class="access-form-grid">'+
    (isGate?textField('pass',row.pass)+textField('org',row.org)+textField('host',row.host)+textField('dept',row.dept,'text',{list:'accessDepartments'}):'')+
    textField('note',row.note)+'</div><button type="button" class="btn gh sm" id="accessAttach">📷 '+E(L('附照片','Attach photo','ភ្ជាប់រូបថត'))+'</button>'+
    '<div id="accessAttachments"></div></details>'+
    '<datalist id="accessEmployees"></datalist><datalist id="accessDepartments">'+departments.map(v=>'<option value="'+E(v)+'"></option>').join('')+'</datalist>';
}
function presentEditor(row,scroll=true,draft){
  const existing=row||{},section=$('accessEditor');if(!section||!row&&legacyWarehouse())return;
  editBase=existing;editId=existing.id||'';photos=(draft?.photos||existing.photos||[]).slice();
  const scan=rows.find(r=>r.id===existing.scanId);
  section.innerHTML='<form class="card" id="accessForm"><h3>'+E(editId?L('編輯這一列','Edit this row','កែជួរនេះ'):L('當日登記','Daily register','កត់ត្រាប្រចាំថ្ងៃ'))+'</h3>'+
    (page==='warehouse'||page==='forklift'?'<p><strong>'+E(page==='warehouse'?historicalPlace(existing.place)||warehouseHeading():factoryName(forkliftFactory))+'</strong></p>':'')+formBody(existing,draft)+'<p id="accessError" role="status"></p><div class="row"><button type="submit" class="btn">'+E(L('儲存','Save','រក្សាទុក'))+'</button>'+
    (!editId?'<button type="submit" class="btn gh" value="next">'+E(L('儲存並續登','Save & add next','រក្សាទុក និងបន្ថែម'))+'</button>':'<button type="button" id="accessDelete" class="btn err sm">'+E(L('刪除','Delete','លុប'))+'</button>')+
    '<button type="button" id="accessCancel" class="btn gh sm">'+E(L('關閉','Close','បិទ'))+'</button></div>'+savePhotoHtml(scan?.photos)+'</form>';
  const form=$('accessForm');
  if(draft){
    for(const [name,value] of Object.entries(draft.fields)){
      const input=form.elements.namedItem(name);
      if(input&&input.type==='select-one'&&value&&!Array.from(input.options).some(o=>o.value===value))input.add(new Option(value,value));
      if(input)input.value=value;
    }
    const details=form.querySelector('details');
    if(details)details.open=draft.details;
  }
  T.bind(form,L);
  form.querySelectorAll('input[type=date]').forEach(el=>{el.max=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Phnom_Penh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());});
  const attach=$('accessAttachments'),drawPhotos=()=>{
    attach.innerHTML=S.photoListHtml(photos,true);
    attach.querySelectorAll('.del').forEach((e,i)=>e.onclick=()=>{photos.splice(i,1);drawPhotos();});
  };
  drawPhotos();
  $('accessCancel').onclick=()=>{editorDrafts.delete(panelKey());editId='';section.replaceChildren();};
  $('accessAttach').onclick=()=>{if(photos.length<4)S.pickPhoto(img=>{if(!form.isConnected||photos.length>=4)return;photos.push(img);drawPhotos();},800,4-photos.length);};
  const lookup=async event=>{
    const input=event.target.closest('[data-person-id]');
    if(!input)return;
    await getHR();if(!input.isConnected)return;
    const key=A.employeeId(input.value),d=form.elements.inDate.value||ref();
    $('accessEmployees').innerHTML=employees.filter(p=>!key||A.employeeId(p.id).includes(key)).slice(0,45)
      .map(p=>'<option value="'+E(p.id)+'" label="'+E([p.name||p.en,p.grp||p.dept].filter(Boolean).join(' · '))+'"></option>').join('');
    const h=findEmployee(input.value,d),name=input.closest('[data-person]').querySelector('[data-person-name]');
    if(!name.value||name.value===name.dataset.autofill){
      name.value=h?.name||h?.en||'';name.dataset.autofill=name.value;
    }
  };
  form.addEventListener('input',lookup);
  form.addEventListener('focusin',lookup);
  form.onsubmit=async e=>{
    e.preventDefault();if(busy)return;
    const pairs=T.readIntervals(form,L)?.filter(pair=>pair.some(Boolean));
    if(!pairs)return;
    const people=T.readPeople(form).filter(p=>p.emp||p.name);
    if(!T.distinctPeople(people)){
      $('accessError').textContent=L('人員上限 10 位，請移除重複的工號或姓名。','Use up to 10 people and remove duplicate IDs or names.','អតិបរមា ១០ នាក់។ សូមលុបលេខ ឬឈ្មោះដដែល។');
      return;
    }
    const fields=Object.fromEntries(new FormData(form)),kind=page==='warehouse'?'wh':page==='forklift'?'fk':fields.plate?'vehicle':'person';
    const prior=A.stamps(existing);
    fields.outDate=prior.inDate&&prior.outDate&&prior.inDate!==prior.outDate?prior.outDate:fields.inDate;
    if(page==='warehouse')fields.place=existing.id?existing.place:warehouseScope;
    if(page==='forklift')fields.place=forkliftFactory;
    const entries=pairs.flatMap(([inTime,outTime])=>(people.length?people:[{name:'',emp:''}]).map(person=>
      normalize({...existing,...fields,...person,inTime,outTime,kind,photos,staffDept:person.emp===existing.emp?existing.staffDept:'',src:existing.src||'online'})));
    if(!entries.length||entries.some(entry=>!valid(entry,{historical:!!existing.id}))){reportInvalid();return;}
    busy=true;
    try{
      if(entries.some(entry=>entry.emp))await getHR();
      entries.forEach(resolved);
      const stamp=new Date().toISOString();
      const saved=entries.map(entry=>({...entry,id:existing.id||makeId(entry),updatedAt:stamp}));
      await write(current=>{
        const old=existing.id&&current.find(r=>r.id===existing.id);
        if(existing.id&&!A.live(old))throw Error(L('這筆已被刪除','This row was deleted','ជួរនេះបានលុប'));
        if(old&&(old.updatedAt||'')!==(existing.updatedAt||''))throw Error(L('這筆已在其他分頁更新，請重新開啟這列','This row changed. Open it again.','ជួរនេះបានផ្លាស់ប្តូរ'));
        const ids=new Set();
        for(const entry of saved){
          if(ids.has(entry.id)||current.some(r=>A.live(r)&&r.id!==existing.id&&A.match(r,entry)&&A.side(r,'in')===A.side(entry,'in')))
            throw Error(L('時間有重複或已有相同紀錄，請檢查後再儲存。','Check duplicate times or matching existing records before saving.','ពិនិត្យម៉ោង ឬកំណត់ត្រាស្ទួន។'));
          ids.add(entry.id);
        }
        return old?current.map(r=>r.id===old.id?saved[0]:r):current.filter(r=>!ids.has(r.id)).concat(saved);
      });
      saved.forEach(entry=>S.clearDeleted(TOOL,entry));schedule(saved[0]);
      editorDrafts.delete(panelKey());setDay(fields.inDate);editId='';render();
      S.toast('✓ '+L('已儲存','Saved','បានរក្សាទុក')+' · '+saved.length,'ok');
      if(e.submitter?.value==='next')presentEditor(page==='forklift'?{plate:fields.plate,reason:fields.reason}:undefined);
    }catch(err){$('accessError').textContent=err.message;}
    finally{busy=false;}
  };
  if($('accessDelete'))$('accessDelete').onclick=async()=>{
    if(busy||!confirm(L('刪除這一列？','Delete this row?','លុបជួរនេះ?')))return;
    busy=true;
    const tomb={...existing,_del:true,updatedAt:new Date().toISOString()};
    try{
      await write(list=>list.map(r=>r.id===tomb.id?tomb:r));S.markDeleted(TOOL,tomb);schedule(tomb);
      editorDrafts.delete(panelKey());editId='';render();
    }catch(e){$('accessError').textContent=e.message;}
    finally{busy=false;}
  };
  if(scroll)section.scrollIntoView({block:'nearest'});
}
function schedule(row){S.scheduleAutoCloudSync(TOOL,'access-edit',row.date||'');}
function makeId(row){
  return 'VIS-'+VRTLogScan.hash(JSON.stringify([A.scope(row),A.side(row,'in')||A.side(row,'out')]));
}
function normalize(row){
  const inTime=exact(row.inTime),outTime=exact(row.outTime);
  const inDate=inTime?dateValid(row.inDate||row.date):'',outDate=outTime?dateValid(row.outDate||row.date||inDate):'';
  const k=A.pageKind(row);
  return A.applyVisit({...row,inDate,inTime,outDate,outTime,
    place:k==='warehouse'?normalWarehouse(row.place):k==='forklift'?A.forkliftFactory(row):'gate',
    plate:k==='forklift'?forkliftNumber(row.plate):A.text(row.plate),
    reason:k==='forklift'?normalizeWork(row.reason):normalizeChoice(row.reason,reasons),
    visitorType:normalizeChoice(row.visitorType,typeMap)
  });
}
function valid(row,{historical=false,source=false}={}){
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Phnom_Penh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());if([row.date,row.inDate,row.outDate].some(v=>v&&v>today))return false;
  if(row.inTime&&!row.inDate||row.outTime&&!row.outDate||!A.chronological(row))return false;
  const k=A.pageKind(row);
  if(k==='gate')return Boolean(typeMap.some(v=>v[0]===row.visitorType)||(historical||source)&&(row.emp||row.name||row.plate||row.pass||row.visitorType));
  if(k==='warehouse')return Boolean((row.emp||row.name)&&(warehouses.some(v=>v[0]===row.place)||(historical||source)&&row.place));
  /* Imported rows keep whatever reason was written (Khmer text included); only the vehicle and a person are required. */
  return Boolean(row.plate&&(row.emp||(historical||source)&&row.name||historical)&&
    (historical||source||['1','2'].includes(row.plate)&&work.some(v=>v[0]===row.reason)));
}
function reportInvalid(){
  $('accessError').textContent=L('請確認日期、姓名或工號、車號及當天進出時間。','Check the date, name or ID, vehicle and same-day in/out times.','ពិនិត្យថ្ងៃ ម៉ោង និងលេខសម្គាល់។');
}
function scan(capture){
  if(legacyWarehouse())return;
  const scan=VRTLogScan,C=scan.common,gate=page==='gate',fk=page==='forklift',wh=page==='warehouse',targetWarehouse=warehouseScope,targetFactory=forkliftFactory;
  const f=(key,alias,type='text',other={})=>({key,label:labelsFor(key)||key,alias,type,...other});
  const fields=[
    f('date',C.date,'date',{hidden:true}),
    f('inDate',['In Date','Arrival Date','進入日期','入廠日期','入倉日期'],'date',{label:L('日期','Date','ថ្ងៃ')}),
    f('inTime',[...C.tin,'In','進','入','Arrival time','抵達時間','到廠時間'],'time',{preserveSeconds:true}),
    f('outDate',['Out Date','Departure Date','離開日期','出廠日期','出倉日期'],'date'),
    f('outTime',[...C.tout,'Out','出','離開','Departure Time'],'time',{preserveSeconds:true}),
    f('time',C.time,'time',{hidden:true}),f('dir',['Direction','In/Out','方向','進出'],'text',{hidden:true}),
    f('kind',['Type','Category','Kind','類別'],'text',{hidden:true}),
    ...(wh||fk?[f('place',['Warehouse','Warehouse / Factory','Factory','Place','Location','倉庫','廠別','工廠','地點'],'text',{hidden:true})]:[]),
    f('emp',C.emp),f('name',C.name),
    ...(!wh?[f('plate',[...C.plate,'Forklift No','Forklift','叉車號','堆高機號','Plate / vehicle'], 'text',fk?{options:[['1','1'],['2','2']]}:{})]:[]),
    ...(gate?[
      f('visitorType',['Visitor Type','Visitor Category','來訪類別','訪客類別','類別']),f('pass',C.pass),
      f('org',['Organization','Company','Agency','公司','機關']),f('host',['Person Visited','Contact','Host','拜訪人員','受訪人']),
      f('dept',[...C.dept,'Department Visited','部門','拜訪部門'])
    ]:[]),
    f('reason',[...C.reason,'Work','工作'],'text',fk?{options:labels(work)}:{}),f('note',C.note),
    ...(fk?[f('load',['Container loading','Loading','上櫃','裝櫃'],'text',{hidden:true}),f('transport',['Transport','運送'],'text',{hidden:true})]:[])
  ];
  const identify=o=>wh?'wh':fk?'fk':o.plate?'vehicle':'person';
  getHR();
  return scan.open({
    smartModule:wh?'sec-warehouse':fk?'sec-forklift':'sec-gate',
    smartHint:'Access log. One row per person or vehicle visit; a row can hold both the In time and the Out time. The same person can appear on several rows in one day. Keep times exactly as written. Dates are usually day.month.year with a two-digit year: 26 means 2026.',
    L,title:wh?warehouseName(targetWarehouse):fk?factoryName(targetFactory):categoryName(page),fields,identities:['emp','name','pass','plate'],detailKeys:['inTime','outTime','time'],
    carry:['inDate'],dateOptional:true,rotatePaper:true,accessFallback:wh,partialSave:true,
    blank:()=>({inDate:ref()}),
    prepare:(row,p)=>{
      const k=A.token(row.kind),file=A.token(p.label);
      if(['gate','warehouse','forklift','generator'].includes(k)&&k!==page)return [];
      const declaredWarehouse=wh&&(row.place||(/成品|finished/.test(file)?'finished':/主料|material/.test(file)?'material':''));
      if(declaredWarehouse&&warehouseTabFor(declaredWarehouse)!=='legacy'&&warehouseTabFor(declaredWarehouse)!==targetWarehouse)return [];
      if(wh&&/^\d{1,3}$/.test(String(row.place||'').trim()))row.note=[row.note,'Warehouse no. '+row.place].filter(Boolean).join(' · ');
      const declaredFactory=fk&&(factoryKey(row.place)||factoryKey(p.label));
      if(declaredFactory&&declaredFactory!==targetFactory)return [];
      const marks=['load','transport'].filter(v=>/^(1|x|v|p|yes|true|ok|✓|✔|√)$/i.test(A.text(row[v])));
      const arrived=exact(row.inTime),left=exact(row.outTime),other=exact(row.time),isOut=/^(out|出|離|ចេញ)$/i.test(A.text(row.dir));
      /* 12/15 Paul: keep the date and time exactly as read; anything doubtful is outlined in red with a hint for a person to check, never changed silently. */
      const unsure=new Set(row._uncertain||[]),hints={},doubt=(key,zh,en,km)=>{unsure.add(key);hints[key]=[hints[key],L(zh,en,km)].filter(Boolean).join(' · ');};
      /* 12/16 Paul：叉車進出（A／B 廠）司機柬文姓名不做 AI 辨識信心驗證，不加紅框；工號和人事資料對不上時照樣提醒（下面另外判）。 */
      if(fk&&/[\u1780-\u17FF]/.test(A.text(row.name)))unsure.delete('name');
      const readIn=dateValid(row.inDate||row.date),explicitOut=dateValid(row.outDate);
      /* A date over 200 days old may be a two-digit year read wrongly (28.11.26 as 2023), or a real old log: keep it and ask. */
      if(readIn){const now=new Date(),age=x=>(now-new Date(x+'T12:00:00'))/864e5;if(age(readIn)>200)for(const y of [now.getFullYear(),now.getFullYear()-1]){const c=y+readIn.slice(4);if(dateValid(c)===c&&age(c)>=-1&&age(c)<=200){doubt('inDate','超過 200 天的舊日期，若是近期紀錄可能是 '+c,'Date is over 200 days old; if recent it may be '+c,'កាលបរិច្ឆេទចាស់ជាង 200 ថ្ងៃ ប្រហែលជា '+c);break;}}}
      if(readIn)p.accessDate=readIn;
      const inDate=readIn||p.accessDate||'';
      let outDate=explicitOut||dateValid(row.date)||inDate;
      if(explicitOut&&inDate&&explicitOut.slice(0,4)!==inDate.slice(0,4)&&explicitOut.slice(4)===inDate.slice(4))doubt('outDate','離開日期年份和進入日期不同','Out date year differs from in date','ឆ្នាំថ្ងៃចេញខុសពីថ្ងៃចូល');
      if(explicitOut&&inDate&&explicitOut<inDate)doubt('outDate','離開日期早於進入日期','Out date is before in date','ថ្ងៃចេញមុនថ្ងៃចូល');
      let inT=arrived||(!isOut?other:''),outT=left||(isOut?other:'');
      /* Warehouse and forklift staff often write afternoon times without AM/PM (1:18 = 13:18). Keep what was written and ask. */
      const early=t=>{const m=/^(\d{2}):(\d{2})/.exec(t||'');return !!m&&+m[1]>=1&&+m[1]<=5;};
      const pmHint=t=>String(+t.slice(0,2)+12)+t.slice(2,5);
      if(wh||fk)for(const [key,t] of [['inTime',inT],['outTime',outT]])if(early(t))doubt(key,'凌晨時間，若是下午應為 '+pmHint(t),'Early-morning time; if afternoon it is '+pmHint(t),'ម៉ោងព្រឹកព្រលឹម បើរសៀលគឺ '+pmHint(t));
      /* Cross-midnight visit: out time earlier than in time with no out date written → out date is the next day (outlined for a check). */
      if(inT&&outT&&inDate&&!explicitOut&&outDate===inDate&&outT<inT&&!((wh||fk)&&(early(inT)||early(outT)))){outDate=A.nextDay(inDate);doubt('outDate','跨日進出：離開日期為隔天','Overnight visit: out date set to the next day','ចេញនៅថ្ងៃបន្ទាប់');}
      /* A short number is not proof of a row number. Never silently discard an
         employee ID. A known HR identity wins; ambiguous sequences require review. */
      const serialRows=(p.rows||[]).map(r=>A.text(r.emp));
      const serial=v=>{
        const s=A.text(v);
        if(!/^\d{1,3}$/.test(s)||findEmployee(s,inDate))return false;
        const nums=serialRows.filter(x=>/^\d{1,3}$/.test(x)).map(Number);
        return nums.length>=3&&nums.includes(Number(s))&&nums.every((n,i)=>i===0||n===nums[i-1]+1);
      };
      let emp=A.text(row.emp),name=A.text(row.name);
      if(emp&&serial(emp))doubt('emp','可能是流水號，請核對工號或清除該欄','Possible row number; verify employee ID or clear this field','អាចជាលេខរៀង សូមផ្ទៀងផ្ទាត់លេខបុគ្គលិក ឬលុបចេញ');
      if(emp&&employees.length){const h=findEmployee(emp,inDate);
        if(h){const hrNames=[h.name,h.en].map(A.token).filter(Boolean),t=A.token(name);
          if(!name)name=h.name||h.en||'';
          else if(!hrNames.some(x=>x.includes(t)||t.includes(x)))doubt('name','工號 '+emp+' 在人事資料是 '+(h.name||h.en),'Employee '+emp+' is '+(h.name||h.en)+' in HR','បុគ្គលិក '+emp+' គឺ '+(h.name||h.en));}
        else doubt('emp','人事資料找不到這個工號','Employee ID not found in HR','រកលេខបុគ្គលិកមិនឃើញ');}
      if(fk&&row.plate&&!['1','2'].includes(forkliftNumber(row.plate)))doubt('plate','叉車號不是 1 或 2','Forklift number is not 1 or 2','លេខរថយន្តលើកមិនមែន 1 ឬ 2');
      const out=normalize({...row,kind:identify(row),emp,name,
        place:wh?targetWarehouse:fk?targetFactory:row.place,
        inDate,outDate,inTime:inT,outTime:outT,
        reason:row.reason||(fk&&marks.length===1?marks[0]:'')
      });
      /* normalize keeps only times it can read exactly; outDate must still show in the review row. */
      if(out.outTime)out.outDate=out.outDate||outDate;
      if(unsure.size){Object.defineProperty(out,'_uncertain',{value:[...unsure],enumerable:false,writable:true});Object.defineProperty(out,'_hints',{value:hints,enumerable:false,writable:true});}
      return [out];
    },
    normalize:o=>normalize({...o,kind:identify(o),...(wh?{place:targetWarehouse}:fk?{place:targetFactory}:{})}),
    valid:r=>valid(r,{source:true}),
    invalid:L('請核對進出日期、時間和人員或車號。','Check entry/exit dates, times and identification.','ពិនិត្យថ្ងៃ ម៉ោង និងលេខសម្គាល់។'),
    commit:async(batch,file)=>{
      if(batch.some(x=>x.row.emp))await getHR();
      const stamp=new Date().toISOString();
      let added=0,updated=0,skipped=0,last='';
      await write(current=>{
        const next=current.slice();
        for(const {row,page:paper} of batch){
          let item=resolved({...row,src:file,updatedAt:stamp});
          const id=makeId(item),candidates=next.filter(r=>A.match(r,item));
          let old=candidates.find(r=>A.live(r)&&A.side(r,'in')===A.side(item,'in'))||
            (candidates.length===1&&A.live(candidates[0])?candidates[0]:null);
          /* 12/15: an exit-only row (補出廠) completes the latest open visit of the same person/vehicle that started before it (same day or the day before) instead of adding a second row. */
          if(!old&&item.outTime&&!item.inTime){
            const exitAt=A.side(item,'out'),earliest=new Date(Date.parse(item.outDate+'T12:00:00Z')-86400000).toISOString().slice(0,10);
            old=next.filter(r=>A.live(r)&&A.scope(r)===A.scope(item)&&A.side(r,'in')&&!A.side(r,'out')&&A.side(r,'in')<=exitAt&&A.stamps(r).inDate>=earliest)
              .sort((x,y)=>A.side(y,'in').localeCompare(A.side(x,'in')))[0]||null;
          }
          if(next.some(r=>!A.live(r)&&r.id===id)||(!old&&next.some(r=>r.id===id))){skipped++;continue;}
          if(old){
            const prior=A.stamps(old),arrives=item.inTime&&!prior.inTime,exits=item.outTime&&!prior.outTime;
            const needsLegacyPlace=old.place===''&&item.place;
            if(!arrives&&!exits&&!needsLegacyPlace){skipped++;continue;}
            item=normalize({...item,...old,...prior,inDate:prior.inDate||item.inDate,inTime:prior.inTime||item.inTime,outDate:prior.outDate||item.outDate,outTime:prior.outTime||item.outTime});
            if(!A.chronological(item)){skipped++;continue;}
          }
          if(paper.image){
            const proof='GS-'+scan.hash(paper.image);
            if(!next.some(r=>r.id===proof))next.push({id:proof,_type:'scan',date:item.date,photos:[paper.image],name:paper.label,updatedAt:stamp});
            item.scanId=item.scanId||proof;
          }
          item={...item,id:old?.id||id,updatedAt:stamp};
          if(old){next[next.indexOf(old)]=item;updated++;}else{next.push(item);added++;}
          if(item.date>last)last=item.date;
        }
        return next;
      });
      if(last){setDay(last);schedule({date:last});rememberEditor();render();}
      S.toast(L('新增 ','Added ')+added+' · '+L('補齊 ','Completed ')+updated+' · '+L('略過 ','Skipped ')+skipped,'ok');
    }
  },capture);
}
async function refreshSummary(options){
  const values=await Promise.allSettled([download(options),window.GAUsage?.readGeneratorRuns(options)]);
  if(values[1]?.status==='fulfilled'&&Array.isArray(values[1].value))generators=values[1].value;
  renderList();
  if(values[0].status==='rejected'&&values[1]?.status==='rejected')throw values[0].reason;
}
async function readSummary(){
  if(!window.GAUsage)return;
  try{
    generators=await GAUsage.readGeneratorRuns();
    if(page==='summary')renderList();
    if(summarySynced)return;
    summarySynced=true;
    generators=await GAUsage.readGeneratorRuns({auto:true,silent:true});
    if(page==='summary')renderList();
  }catch(err){summarySynced=false;S.bootError(err);}
}
$('hdr').innerHTML=S.headerHtml('🚪',accessTitle(),'PSJ SECURITY');
S.bindHeader(TOOL,{onUpload:upload,onDownload:download,onSmartImport:()=>scan(false)});
S.registerAutoUploader(TOOL,upload);
S.registerAutoDownloader(TOOL,download);
function bindSpecialSync(id,run){
  const button=$(id);
  if(!button)return;
  const standard=button.onclick;
  button.onclick=function(e){
    if(page!=='generator'&&page!=='summary')return standard?.call(button,e);
    const menu=$('secMoreMenu'),more=$('btnMore');
    if(menu)menu.hidden=true;
    more?.setAttribute('aria-expanded','false');
    if(button.disabled)return;
    button.disabled=true;
    Promise.resolve().then(run).catch(S.bootError).finally(()=>{button.disabled=false;});
  };
}
bindSpecialSync('btnDown',()=>page==='generator'?generator?.download():refreshSummary());
bindSpecialSync('btnUp',()=>page==='generator'?generator?.upload():undefined);
bindSpecialSync('btnSmart',()=>{if(page==='generator')genRoot.querySelector('[data-act=doc]')?.click();});
window.onLangChange=()=>{
  if(!ready)return;
  if(page==='generator')generatorPeriod();else rememberEditor();
  render();
};
S.dataReady().then(async()=>{
  rows=await S.dbGet(TOOL,[]);
  ready=true;
  if(params.has('type'))updateLocation('replaceState');
  render();
  if(page==='summary')void readSummary();
  void download({auto:true,silent:true}).catch(()=>{});
  S.markPageReady();
}).catch(S.bootError);
})();
