/* SEC only; local display preferences. No business data or network calls. */
(function(){
'use strict';
const D=document,H=D.documentElement;
if(!H.hasAttribute('data-sec-fold-layout')||window.SECLocalFold||new URLSearchParams(location.search).has('qr'))return;
const ROOT='.page[id^="p-"],#accessRoot,#generatorPanel';
const SKIP='dialog,[role="dialog"],form,.modal,.mask,.drawer,nav,[data-sec-no-fold],#accessEditor';
const S={
 settings:'[data-sec-fold-kind="settings"],.settings-panel,.settings-card,.config-panel,.config-card',
 filter:'[data-sec-fold-kind="filter"],.fire-list-facets>div:not(.fire-list-facet-foot),.fire-filters>div,.commute-list-filter,.access-filters,.access-filter,.access-controls,.filters,.filter-bar,.filter-row,.filter-panel,.vrt-ff-wrap,.vrt-ff-details',
 cards:'[data-sec-fold-kind="cards"],#firePhotoPanel,[id^="gal-"],.grid:has(>.kpi),.kpis,.stats-grid,.summary-row,.emp-cards,.driver-card-grid,.driver-cards,.card-grid:has(>.kpi),.kpi',
 charts:'[data-sec-fold-kind="charts"],.chart-grid,.charts,.charts-row,.chart-wrap:has(canvas),.card:has(canvas),[id$="MonthBar"],canvas',
 list:'[data-sec-fold-kind="list"],.tw:has(table),.table-wrap:has(table),.tbl-wrap:has(table),.inv-table-wrap:has(table),.access-ledger,#accessList,#tbInsp,#firePeriodTable,.cmp-table,.vrt-period-table,table'
};
const ORDER=['filter','cards','charts','list','settings'];
const LABEL={
 filter:['篩選','Filters','តម្រង'],cards:['卡片','Cards','កាត'],charts:['圖表','Charts','ក្រាប'],list:['列表','Lists','បញ្ជី'],settings:['設定','Settings','ការកំណត់'],
 allOpen:['全部展開','Expand all','បើកទាំងអស់'],allClose:['全部收起','Collapse all','បិទទាំងអស់'],bar:['顯示區塊','Visible sections','ផ្នែកបង្ហាញ']
};
const STYLE='.sec-local-fold-hidden{display:none!important}.sec-local-foldbar{display:grid;gap:6px;margin:6px 0 10px;grid-column:1/-1}.sec-fold-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}.sec-fold-row-title{font:700 12px system-ui;color:var(--ink,#142d47);padding-inline:2px}.sec-fold-unit{margin:0}.sec-fold-unit summary{cursor:pointer;font:600 12px system-ui;padding:4px 2px}.sec-fold-unit .sec-fold-row{padding:4px 0}.sec-local-foldbar button{border:1px solid var(--line,#8d9eb4);border-radius:8px;background:var(--card,#eaf2f9);color:var(--ink,#142d47);font:600 12px system-ui;min-height:34px;padding:4px 8px;cursor:pointer;white-space:nowrap;max-width:100%}.sec-local-foldbar button[aria-expanded="false"]{opacity:.78}.sec-local-foldbar button:focus-visible{outline:2px solid #2478a0;outline-offset:1px}.sec-local-foldbar button:disabled{opacity:.45;cursor:default}.sec-local-foldbar .sec-fold-global{border-color:#6c92ae;font-weight:750}@media print{.sec-local-foldbar{display:none!important}}';
const dictionary=k=>LABEL[k][/^en/i.test(H.lang)?1:/^(km|kh)/i.test(H.lang)?2:0];
const mem=new Map(), cache=new WeakMap(), inheritedOld=new WeakSet();
let seq=0, pending=false;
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
     if(kind==='charts'&&x.matches('.card,.chart-grid,.charts,.charts-row')&&x.querySelector('table,input:not([type="checkbox"]),select,textarea,.fire-filters'))continue;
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
function make(tag,cls,text){
 const e=D.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;
}
function button(row,key,cls){
 let b=[...row.querySelectorAll(':scope > button')].find(e=>e.dataset.secFoldButton===key);
 if(!b){b=make('button',cls);b.type='button';b.dataset.secFoldButton=key;row.append(b);}
 return b;
}
function setButton(b,text,closed,ids){
 if(b.textContent!==text)b.textContent=text;
 b.setAttribute('aria-expanded',String(!closed));
 b.setAttribute('aria-controls',ids.join(' '));
}
function unitEntries(root,picked){
 const map=new Map(), counter={};
 for(const [el,n] of picked){
   const baseId=el.id&&!el.id.startsWith('sec-fold-part-')?el.id:'';
   const source=baseId||el.querySelector('input[id],select[id],canvas[id],tbody[id],table[id]')?.id||'';
   const stable=source||'part-'+(counter[n]=(counter[n]||0)+1);
   let key=n+'|'+stable, k=1;
   while(map.has(key))key=n+'|'+stable+'-'+(++k);
   const text=el.querySelector(':scope > label,:scope > h3,:scope > h4,:scope > legend')?.textContent.trim()||
     (el.matches('table,.tw,.chart-wrap,canvas')?el.closest('.card')?.querySelector(':scope > h3')?.firstChild?.textContent.trim():'')||'';
   if(!el.id)el.id='sec-fold-part-'+(++seq);
   map.set(key,{el,n,label:text&&text.length<34?text:dictionary(n)});
 }
 return map;
}
function toolbar(root){
 let bar=root.querySelector(':scope > .sec-local-foldbar');
 if(bar)return bar;
 bar=make('div','sec-local-foldbar');bar.setAttribute('role','group');root.prepend(bar);
 for(const key of ['global','groups','units']){const row=make('div',key==='units'?'sec-fold-unit-zone':'sec-fold-row');row.dataset.row=key;bar.append(row);}
 bar.addEventListener('click',ev=>{
   const btn=ev.target.closest('button[data-sec-fold-button]'),o=cache.get(root);if(!btn||!o)return;
   const k=btn.dataset.secFoldButton, next={...read(o.key)};next.units={...next.units};
   const u=o.units.get(k);
   if(k==='allOpen'||k==='allClose'){for(const n of ORDER)next[n]=k==='allClose';next.units={};}
   else if(u){next.units[k]=!closed(next,k,u.n);}
   else if(ORDER.includes(k)){next[k]=![...o.units].filter(([,x])=>x.n===k).every(([id])=>closed(next,id,k));for(const id of Object.keys(next.units))if(id.startsWith(k+'|'))delete next.units[id];}
   else return;
   save(o.key,next);paint(root);
   if(k==='allOpen'||k==='charts'||u?.n==='charts')requestAnimationFrame(()=>{for(const c of root.querySelectorAll('canvas'))if(c.getClientRects().length){try{window.Chart?.getChart?.(c)?.resize()}catch(_){}}});
 });
 return bar;
}
function closed(s,k,n){return typeof s.units?.[k]==='boolean'?s.units[k]:!!s[n];}
function cleanup(row,valid){for(const b of row.querySelectorAll(':scope > button'))if(!valid.includes(b.dataset.secFoldButton))b.remove();}
function paint(root){
 const picked=choose(root),prev=cache.get(root),k=key(root),s=read(k),units=unitEntries(root,picked);
 if(prev)for(const x of prev.picked.keys())if(!picked.has(x))x.classList.remove('sec-local-fold-hidden');
 if(!picked.size){root.querySelector(':scope > .sec-local-foldbar')?.remove();cache.set(root,{key:k,picked,units});return;}
 const groups=new Map(ORDER.map(n=>[n,[]]));
 for(const [unit,u] of units){
   const x=u.el,old=x.previousElementSibling;
   if(old?.matches('[data-vrt-fold-toggle]')&&!inheritedOld.has(x)){inheritedOld.add(x);old.remove();x.classList.remove('vrt-fold-hidden');}
   x.classList.toggle('sec-local-fold-hidden',closed(s,unit,u.n));
   groups.get(u.n).push([unit,u]);
 }
 const bar=toolbar(root);bar.setAttribute('aria-label',dictionary('bar'));
 const global=bar.querySelector('[data-row="global"]'),g=bar.querySelector('[data-row="groups"]'),unitZone=bar.querySelector('[data-row="units"]');
 const present=ORDER.filter(n=>groups.get(n).length);
 cleanup(g,present);
 for(const n of present){
   const entries=groups.get(n),shut=entries.every(([id])=>closed(s,id,n));
   setButton(button(g,n),(shut?words('展開','Expand ','បើក '):words('收起','Collapse ','បិទ '))+dictionary(n),shut,entries.map(([,u])=>u.el.id));
 }
 for(const n of ['allOpen','allClose']){
   const b=button(global,n,'sec-fold-global');if(b.textContent!==dictionary(n))b.textContent=dictionary(n);
   b.disabled=![...units].some(([id,u])=>n==='allOpen'?closed(s,id,u.n):!closed(s,id,u.n));
 }
 const many=present.filter(n=>groups.get(n).length>1);
 for(const old of [...unitZone.children])if(!many.includes(old.dataset.section))old.remove();
 for(const n of many){
   const entries=groups.get(n);let sub=[...unitZone.children].find(x=>x.dataset.section===n);
   if(!sub){sub=make('details','sec-fold-unit');sub.dataset.section=n;if(n==='filter')sub.open=true;sub.append(make('summary'),make('div','sec-fold-row'));unitZone.append(sub);}
   const su=sub.querySelector('summary'), title=dictionary(n)+words('：個別展開／收起',' · individual sections',' · ផ្នែកនីមួយៗ');
   if(su.textContent!==title)su.textContent=title;
   const row=sub.querySelector('.sec-fold-row');cleanup(row,entries.map(([id])=>id));
   entries.forEach(([id,u],i)=>{
     const shut=closed(s,id,n),same=entries.filter(([,x])=>x.label===u.label).length>1;
     setButton(button(row,id),(shut?words('展開','Expand ','បើក '):words('收起','Collapse ','បិទ '))+u.label+(same?' '+(i+1):''),shut,[u.el.id]);
   });
 }
 cache.set(root,{key:k,picked,units});
}
function refresh(){
 if(pending)return;
 pending=true;requestAnimationFrame(()=>{pending=false;D.querySelectorAll(ROOT).forEach(r=>{if(!r.hidden&&r.getClientRects().length)paint(r);})});
}
function boot(){
 const st=D.createElement('style');st.textContent=STYLE;D.head.append(st);
 new MutationObserver(events=>{
   if(events.some(e=>!e.target.closest?.('.sec-local-foldbar')&&(e.type==='attributes'?e.target.matches(ROOT+' ,#accessNav [role="tab"],html'): [...e.addedNodes,...e.removedNodes].some(n=>n.nodeType===1&&!n.matches('.sec-local-foldbar')))))refresh();
 }).observe(H,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','style','aria-selected','lang']});
 D.addEventListener('click',e=>{if(e.target.closest?.('[role="tab"],.tab,.access-nav'))refresh()},true);
 window.addEventListener('hashchange',refresh);window.addEventListener('popstate',refresh);
 refresh();
}
window.SECLocalFold={refresh};
if(!window.VRTSectionFold)window.VRTSectionFold=window.SECLocalFold;
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
