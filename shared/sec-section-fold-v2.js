/* SEC only; local display preferences. No business data or network calls. */
(function(){
'use strict';
const D=document,H=D.documentElement;
if(!H.hasAttribute('data-sec-fold-layout')||window.SECLocalFold||new URLSearchParams(location.search).has('qr'))return;
const ROOT='.page[id^="p-"],#accessRoot,#generatorPanel';
const SKIP='dialog,[role="dialog"],form,.modal,.mask,.drawer,nav,[data-sec-no-fold],#accessEditor';
const S={
 settings:'[data-sec-fold-kind="settings"],.settings-panel,.settings-card,.config-panel,.config-card',
 filter:'[data-sec-fold-kind="filter"],.fire-list-facets,.fire-filters,.commute-list-filter,.access-filters,.access-filter,.access-controls,.filters,.filter-bar,.filter-row,.filter-panel,.vrt-ff-wrap,.vrt-ff-details',
 cards:'[data-sec-fold-kind="cards"],#firePhotoPanel,[id^="gal-"],.grid:has(>.kpi),.kpis,.stats-grid,.summary-row,.emp-cards,.driver-card-grid,.driver-cards,.card-grid:has(>.kpi),.kpi',
 charts:'[data-sec-fold-kind="charts"],.grid:has(> .card canvas),.chart-grid,.charts,.charts-row,.chart-wrap:has(canvas),.card:has(canvas),[id$="MonthBar"],canvas',
 list:'[data-sec-fold-kind="list"],.tw:has(table),.table-wrap:has(table),.tbl-wrap:has(table),.inv-table-wrap:has(table),.access-ledger,#accessList,#tbInsp,#firePeriodTable,.cmp-table,.vrt-period-table,table'
};
const ORDER=['filter','cards','charts','list','settings'];
const LABEL={
 filter:['篩選','Filters','តម្រង'],cards:['卡片','Cards','កាត'],charts:['圖表','Charts','ក្រាប'],list:['列表','Lists','បញ្ជី'],settings:['設定','Settings','ការកំណត់'],
 allOpen:['全部展開','Expand all','បើកទាំងអស់'],allClose:['全部收起','Collapse all','បិទទាំងអស់'],bar:['顯示區塊','Visible sections','ផ្នែកបង្ហាញ']
};
const STYLE='.sec-local-fold-hidden{display:none!important}.sec-local-foldbar,.sec-local-section-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0 8px;padding:5px 8px;border:1px solid #648197;border-radius:9px;background:#1d3649;color:#edf8ff;box-sizing:border-box;grid-column:1/-1;min-width:0}.sec-local-section-head{justify-content:space-between}.sec-local-section-head>span{font:700 13px system-ui;overflow-wrap:anywhere;flex:1;min-width:0}.sec-local-foldbar button,.sec-local-section-head button,.sec-local-field-fold{border:1px solid #a2b4c4;border-radius:7px;background:#eaf0f7;color:#173044;font:700 12px system-ui;min-height:34px;padding:4px 9px;cursor:pointer;white-space:nowrap;max-width:100%}.sec-local-field-fold{min-height:29px;padding:3px 6px;margin:0 0 4px}.sec-local-foldbar button:focus-visible,.sec-local-section-head button:focus-visible,.sec-local-field-fold:focus-visible{outline:2px solid #58b2f1;outline-offset:1px}.sec-local-foldbar button:disabled{opacity:.55;cursor:default}.sec-fold-field-hidden>:not(label):not(.sec-local-field-fold){display:none!important}.sec-fold-field-hidden{align-self:start}@media print{.sec-local-foldbar,.sec-local-section-head,.sec-local-field-fold{display:none!important}}';
const dictionary=k=>LABEL[k][/^en/i.test(H.lang)?1:/^(km|kh)/i.test(H.lang)?2:0];
const mem=new Map(), cache=new WeakMap(), inheritedOld=new WeakSet();
let seq=0, pending=false,tabRestored=false;
function key(root){
 const sub=root.id==='accessRoot'||root.id==='generatorPanel'?(D.querySelector('#accessNav [aria-selected="true"]')?.id||''):'';
 return 'ac_sec_local_fold_v2:'+location.pathname+'|'+root.id+'|'+sub;
}
function read(k){
 if(mem.has(k))return mem.get(k);
 let s={};
 try{const x=JSON.parse(localStorage.getItem(k)||'{}');for(const n of ORDER)if(typeof x?.[n]==='boolean')s[n]=x[n];if(x?.units&&typeof x.units==='object')s.units=Object.fromEntries(Object.entries(x.units).filter(([k,v])=>typeof v==='boolean'&&/^(filter|cards|charts|list|settings)\|/.test(k)));}catch(_){}
 mem.set(k,s);return s;
}
function save(k,s){mem.set(k,s);try{localStorage.setItem(k,JSON.stringify(s));}catch(_){}}
function eligible(x,root){
 return x.closest(ROOT)===root&&!x.closest(SKIP)&&!x.closest('iframe,.sec-local-foldbar')&&!x.matches('tr,th,td,button,input,select,textarea,[hidden]');
}
function choose(root){
 const picked=new Map();
 function add(kind,selector){
   for(const x of root.querySelectorAll(selector)){
     if(!eligible(x,root)||picked.has(x)||[...picked.keys()].some(n=>n.contains(x)))continue;
     if(kind==='charts'&&x.matches('.card,.grid,.chart-grid,.charts,.charts-row')&&x.querySelector('table,input:not([type="checkbox"]),select,textarea,.fire-filters'))continue;
     picked.set(x,kind);
   }
 }
 add('settings',S.settings+(/(?:^p-data$|-(?:data|settings|config)$)/.test(root.id)?',.card':''));
 add('filter',S.filter);
 add('charts',S.charts);
 add('list',S.list);
 add('cards',S.cards);
 return picked;
}
function words(zh,en,km){return /^en/i.test(H.lang)?en:/^(km|kh)/i.test(H.lang)?km:zh;}
function make(tag,cls,text){const e=D.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
function directTitle(el){
 const t=el.querySelector(':scope > h3,:scope > h4,:scope > h2,:scope > legend');if(!t)return '';
 const h=t.querySelector(':scope > span[data-zh],:scope > span[data-en]');if(h)return h.textContent.trim();
 return [...t.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim();
}
function unitsFor(root,picked){
 const map=new Map(), counts={};
 function add(el,n,field,scope){
   const base=el.id&&!el.id.startsWith('sec-fold-part-')?el.id:'';
   const src=base||el.querySelector('input[id],select[id],canvas[id],tbody[id],table[id]')?.id||'';
   const stable=src||'part-'+(counts[n]=(counts[n]||0)+1);
   const id=n+'|'+(n==='filter'&&!field?'section-':'')+stable;
   let key=id,i=1;while(map.has(key))key=id+'-'+(++i);
   let text=field?el.querySelector(':scope>label')?.textContent.trim():directTitle(el)||directTitle(el.closest('.card')||el);
   if(el.id==='firePhotoPanel')text=words('消防設備照片','Fire equipment photos','រូបថតឧបករណ៍');
   if(el.matches('.fire-list-facets,.fire-filters'))text=words('設備篩選','Equipment filters','តម្រងឧបករណ៍');
   if(!el.id)el.id='sec-fold-part-'+(++seq);
   const inherited=field&&scope?scope:'';
   map.set(key,{el,n,field,label:text&&text.length<=42?text:dictionary(n),inherited,control:null,head:null});
   return key;
 }
 for(const [el,n] of picked){
   const k=add(el,n,false,'');
   if(n==='filter'&&el.matches('.fire-list-facets,.fire-filters'))for(const f of el.querySelectorAll(':scope>div:has(>label)'))add(f,n,true,k);
 }
 return map;
}
function closed(s,k,u){return typeof s.units?.[k]==='boolean'?s.units[k]:u.field?false:!!s[u.n];}
function setToggle(b,u,shut){
 const label=shut?words('▼ 展開','▼ Expand','▼ បើក'):words('▲ 收起','▲ Collapse','▲ បិទ');
 if(b.textContent!==label)b.textContent=label;
 b.setAttribute('aria-label',label+' '+u.label);
 b.setAttribute('aria-expanded',String(!shut));b.setAttribute('aria-controls',u.el.id);
}
function change(root,which){
 const o=cache.get(root);if(!o)return;
 const next={...read(o.key)};next.units={...next.units};
 const u=o.units.get(which);
 if(which==='allOpen'||which==='allClose'){
   for(const n of ORDER)next[n]=which==='allClose';
   next.units={};
 }else if(u)next.units[which]=!closed(next,which,u);else return;
 save(o.key,next);
 paint(root);
 if(which==='allOpen'||u?.n==='charts')requestAnimationFrame(()=>{for(const v of root.querySelectorAll('canvas'))if(v.getClientRects().length){try{window.Chart?.getChart?.(v)?.resize()}catch(_){}}});
}
function toolbar(root){
 let row=root.querySelector(':scope > .sec-local-foldbar');
 if(row)return row;
 row=make('div','sec-local-foldbar');row.setAttribute('role','group');
 root.prepend(row);
 for(const k of ['allOpen','allClose']){
   const b=make('button',null,dictionary(k));b.type='button';b.dataset.secFoldButton=k;
   b.onclick=()=>change(root,k);row.append(b);
 }
 return row;
}
function install(root,unit,k,prev){
 let h=prev?.head,b=prev?.control;
 if(unit.field){
   if(!b||b.parentElement!==unit.el){b=make('button','sec-local-field-fold');b.type='button';unit.el.querySelector(':scope > label').after(b);}
 }else{
   const old=unit.el.previousElementSibling;
   if(old?.matches('[data-vrt-fold-toggle]')&&!inheritedOld.has(unit.el)){inheritedOld.add(unit.el);old.remove();unit.el.classList.remove('vrt-fold-hidden');}
   if(!h||h.nextElementSibling!==unit.el){
     h?.remove();h=make('div','sec-local-section-head');h.append(make('span'));
     b=make('button');b.type='button';h.append(b);unit.el.before(h);
   }
   if(h.firstChild.textContent!==unit.label)h.firstChild.textContent=unit.label;
 }
 unit.control=b;unit.head=h;b.dataset.secFoldButton=k;b.onclick=()=>change(root,k);
}
function paint(root){
 const picked=choose(root),prev=cache.get(root),key0=key(root),s=read(key0),units=unitsFor(root,picked);
 if(prev)for(const [k,u] of prev.units)if(units.get(k)?.el!==u.el){u.el.classList.remove('sec-local-fold-hidden','sec-fold-field-hidden');u.head?.remove();if(u.field)u.control?.remove();}
 if(!units.size){root.querySelector(':scope > .sec-local-foldbar')?.remove();cache.set(root,{key:key0,units});return;}
 const row=toolbar(root);row.setAttribute('aria-label',dictionary('bar'));
 for(const [k,u] of units){
   install(root,u,k,prev?.units.get(k)?.el===u.el?prev.units.get(k):null);
   const shut=closed(s,k,u);
   u.el.classList.toggle(u.field?'sec-fold-field-hidden':'sec-local-fold-hidden',shut);
   setToggle(u.control,u,shut,[u.el.id]);
 }
 for(const k of ['allOpen','allClose']){
   const b=row.querySelector('[data-sec-fold-button="'+k+'"]');
   if(b.textContent!==dictionary(k))b.textContent=dictionary(k);
   b.disabled=![...units].some(([id,u])=>k==='allOpen'?closed(s,id,u):!u.field&&!closed(s,id,u));
 }
 cache.set(root,{key:key0,units});
}
const TABKEY='ac_sec_last_tab_v1:'+location.pathname;
function tabButtons(){return [...D.querySelectorAll('#tabs .tab[data-p],#accessNav [role="tab"][id]')];}
function tabValue(b){return b.dataset.p||b.id;}
function recallTab(){
 if(tabRestored)return;
 const q=new URLSearchParams(location.search);
 if(location.hash||['tab','view','section','page','kind','category','cat','panel','qr','tool'].some(k=>q.has(k))){tabRestored=true;return;}
 const a=tabButtons();if(!a.length)return;
 tabRestored=true;
 let pick;try{const value=localStorage.getItem(TABKEY);pick=a.find(b=>tabValue(b)===value&&!b.disabled&&b.getClientRects().length);}catch(_){}
 if(pick&&!pick.matches('.on,[aria-selected="true"]'))pick.click();
}
function refresh(){
 if(pending)return;
 pending=true;requestAnimationFrame(()=>{pending=false;recallTab();D.querySelectorAll(ROOT).forEach(r=>{if(!r.hidden&&r.getClientRects().length)paint(r);})});
}
function boot(){
 const st=D.createElement('style');st.textContent=STYLE;D.head.append(st);
 new MutationObserver(events=>{
   if(events.some(e=>!e.target.closest?.('.sec-local-foldbar,.sec-local-section-head')&&(e.type==='attributes'?e.target.matches(ROOT+' ,#accessNav [role="tab"],html'): [...e.addedNodes,...e.removedNodes].some(n=>n.nodeType===1&&!n.matches('.sec-local-foldbar,.sec-local-section-head,.sec-local-field-fold')))))refresh();
 }).observe(H,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','style','aria-selected','lang']});
 D.addEventListener('click',e=>{const b=e.target.closest?.('#tabs .tab[data-p],#accessNav [role="tab"][id]');if(b&&e.isTrusted&&!b.disabled){try{localStorage.setItem(TABKEY,tabValue(b));}catch(_){}}if(e.target.closest?.('[role="tab"],.tab,.access-nav'))refresh()},true);
 window.addEventListener('hashchange',refresh);window.addEventListener('popstate',refresh);
 refresh();
}
window.SECLocalFold={refresh};
if(!window.VRTSectionFold)window.VRTSectionFold=window.SECLocalFold;
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
