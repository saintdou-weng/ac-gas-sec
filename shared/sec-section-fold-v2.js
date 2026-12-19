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
 charts:'[data-sec-fold-kind="charts"],.chart-grid,.charts,.charts-row,.chart-wrap:has(canvas),.card:has(canvas),[id$="MonthBar"],canvas',
 list:'[data-sec-fold-kind="list"],.tw:has(table),.table-wrap:has(table),.tbl-wrap:has(table),.inv-table-wrap:has(table),.access-ledger,#accessList,#tbInsp,#firePeriodTable,.cmp-table,.vrt-period-table,table'
};
const ORDER=['filter','cards','charts','list','settings'];
const LABEL={
 filter:['篩選','Filters','តម្រង'],cards:['卡片','Cards','កាត'],charts:['圖表','Charts','ក្រាប'],list:['列表','Lists','បញ្ជី'],settings:['設定','Settings','ការកំណត់'],
 allOpen:['全部展開','Expand all','បើកទាំងអស់'],allClose:['全部收起','Collapse all','បិទទាំងអស់'],bar:['顯示區塊','Visible sections','ផ្នែកបង្ហាញ']
};
const STYLE='.sec-local-fold-hidden{display:none!important}.sec-local-foldbar{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:6px 0 10px;grid-column:1/-1}.sec-local-foldbar button{border:1px solid var(--line,#8d9eb4);border-radius:8px;background:var(--card,#eaf2f9);color:var(--ink,#142d47);font:600 12px system-ui;min-height:34px;padding:4px 8px;cursor:pointer;white-space:nowrap;max-width:100%}.sec-local-foldbar button[aria-expanded="false"]{opacity:.78}.sec-local-foldbar button:focus-visible{outline:2px solid #2478a0;outline-offset:1px}.sec-local-foldbar button:disabled{opacity:.45;cursor:default}.sec-local-foldbar .sec-fold-global{border-color:#6c92ae;font-weight:750}@media print{.sec-local-foldbar{display:none!important}}';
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
 try{const x=JSON.parse(localStorage.getItem(k)||'{}');for(const n of ORDER)if(x?.[n]===true)s[n]=true;}catch(_){}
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
function toolbar(root){
 let bar=root.querySelector(':scope > .sec-local-foldbar');
 if(bar)return bar;
 bar=D.createElement('div');bar.className='sec-local-foldbar';bar.setAttribute('role','group');root.prepend(bar);
 bar.addEventListener('click',ev=>{
   const btn=ev.target.closest('button[data-sec-fold-button]'),o=cache.get(root);if(!btn||!o)return;
   const k=btn.dataset.secFoldButton,next={...read(o.key)};
   if(k==='allOpen'||k==='allClose')for(const n of ORDER)next[n]=k==='allClose';
   else next[k]=!next[k];
   save(o.key,next);paint(root);
   if(k==='allOpen'||k==='charts'&&!next[k])requestAnimationFrame(()=>{for(const c of root.querySelectorAll('canvas'))if(c.getClientRects().length){try{window.Chart?.getChart?.(c)?.resize()}catch(_){}}});
 });
 return bar;
}
function paint(root){
 const picked=choose(root),prev=cache.get(root),k=key(root),s=read(k);
 if(prev)for(const x of prev.picked.keys())if(!picked.has(x))x.classList.remove('sec-local-fold-hidden');
 if(!picked.size){root.querySelector(':scope > .sec-local-foldbar')?.remove();cache.set(root,{key:k,picked});return;}
 const groups=new Map(ORDER.map(n=>[n,[]]));
 for(const [x,n] of picked){
   const old=x.previousElementSibling;
   if(old?.matches('[data-vrt-fold-toggle]')&&!inheritedOld.has(x)){inheritedOld.add(x);old.remove();x.classList.remove('vrt-fold-hidden');}
   x.classList.toggle('sec-local-fold-hidden',!!s[n]);
   if(!x.id)x.id='sec-fold-part-'+(++seq);
   groups.get(n).push(x.id);
 }
 const bar=toolbar(root);bar.setAttribute('aria-label',dictionary('bar'));
 for(const n of [...ORDER,'allOpen','allClose']){
   let b=bar.querySelector('[data-sec-fold-button="'+n+'"]');
   const global=n==='allOpen'||n==='allClose', arr=groups.get(n)||[];
   if(!global&&!arr.length){b?.remove();continue;}
   if(!b){b=D.createElement('button');b.type='button';b.dataset.secFoldButton=n;if(global)b.className='sec-fold-global';
     const after=[...bar.children].find(x=>[...ORDER,'allOpen','allClose'].indexOf(x.dataset.secFoldButton)>[...ORDER,'allOpen','allClose'].indexOf(n));
     if(after)after.before(b);else bar.append(b);
   }
   const label=(global?'':s[n]?'▸ ':'▾ ')+dictionary(n);
   if(b.textContent!==label)b.textContent=label;
   if(!global){b.setAttribute('aria-expanded',String(!s[n]));b.setAttribute('aria-controls',arr.join(' '));}
   else b.disabled=![...groups].some(([name,ids])=>ids.length&&(n==='allOpen'?s[name]:!s[name]));
 }
 cache.set(root,{key:k,picked});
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
