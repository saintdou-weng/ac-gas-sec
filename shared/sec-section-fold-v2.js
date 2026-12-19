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
 photos:'#firePhotoPanel,[id^="gal-"],[data-sec-fold-kind="photos"]',
 cards:'[data-sec-fold-kind="cards"],.grid:has(>.kpi),.kpis,.stats-grid,.summary-row,.emp-cards,.driver-card-grid,.driver-cards,.card-grid:has(>.kpi),.kpi',
 charts:'[data-sec-fold-kind="charts"],.grid:has(> .card canvas),.chart-grid,.charts,.charts-row,.chart-wrap:has(canvas),.card:has(canvas),[id$="MonthBar"],canvas',
 list:'[data-sec-fold-kind="list"],.tw:has(table),.table-wrap:has(table),.tbl-wrap:has(table),.inv-table-wrap:has(table),.access-ledger,#accessList,#tbInsp,#firePeriodTable,.cmp-table,.vrt-period-table,table'
};
const ORDER=['filter','cards','photos','charts','list','settings'];
const LABEL={
 filter:['篩選','Filters','តម្រង'],cards:['統計卡片','Summary cards','កាត'],photos:['照片','Photos','រូបថត'],charts:['圖表','Charts','ក្រាប'],list:['列表','Lists','បញ្ជី'],settings:['設定','Settings','ការកំណត់'],
 allOpen:['全部展開','Expand all','បើកទាំងអស់'],allClose:['全部收起','Collapse all','បិទទាំងអស់'],bar:['顯示區塊','Visible sections','ផ្នែកបង្ហាញ']
};
const STYLE='.sec-local-fold-hidden{display:none!important}.sec-fold-single-filter .vrt-ff-bar{display:none!important}.sec-local-foldbar,.sec-local-section-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0 8px;padding:5px 8px;border:1px solid #648197;border-radius:9px;background:#1d3649;color:#edf8ff;box-sizing:border-box;grid-column:1/-1;min-width:0}.sec-local-section-head{justify-content:space-between}.sec-local-section-head>span{font:700 13px system-ui;overflow-wrap:anywhere;flex:1;min-width:0}.sec-local-foldbar button,.sec-local-section-head button,.sec-local-field-fold{border:1px solid #a2b4c4;border-radius:7px;background:#eaf0f7;color:#173044;font:700 12px system-ui;min-height:34px;padding:4px 9px;cursor:pointer;white-space:nowrap;max-width:100%}.sec-local-field-fold{min-height:29px;padding:3px 6px;margin:0 0 4px}.sec-local-foldbar button:focus-visible,.sec-local-section-head button:focus-visible,.sec-local-field-fold:focus-visible{outline:2px solid #58b2f1;outline-offset:1px}.sec-local-foldbar button:disabled{opacity:.55;cursor:default}.sec-fold-field-hidden>:not(label):not(.sec-local-field-fold){display:none!important}.sec-fold-field-hidden{align-self:start}@media print{.sec-local-foldbar,.sec-local-section-head,.sec-local-field-fold{display:none!important}}';
const dictionary=k=>LABEL[k][/^en/i.test(H.lang)?1:/^(km|kh)/i.test(H.lang)?2:0];
const mem=new Map(), cache=new WeakMap(), inheritedOld=new WeakSet();
let seq=0, pending=false,tabRestored=false;
function key(root){
 const sub=root.id==='accessRoot'||root.id==='generatorPanel'?(D.querySelector('#accessNav [aria-selected="true"]')?.id||''):'';
 return 'ac_sec_local_fold_groups_v3:'+location.pathname+'|'+root.id+'|'+sub;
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
 add('photos',S.photos);
 add('charts',S.charts);
 add('list',S.list);
 add('cards',S.cards);
 return picked;
}
function words(zh,en,km){return /^en/i.test(H.lang)?en:/^(km|kh)/i.test(H.lang)?km:zh;}
function make(tag,cls,text){const e=D.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
function title(root,n){
 if(n==='photos'&&root.querySelector('#firePhotoPanel'))return words('消防設備照片','Fire equipment photos','រូបថតឧបករណ៍');
 if(n==='list'&&root.querySelector('#tbInsp,table.fire-equipment-table'))return words('設備清單','Equipment list','បញ្ជីឧបករណ៍');
 return dictionary(n);
}
function toolbar(root){
 let row=root.querySelector(':scope > .sec-local-foldbar');if(row)return row;
 row=make('div','sec-local-foldbar');row.setAttribute('role','group');root.prepend(row);
 for(const k of ['allOpen','allClose']){const b=make('button',null,dictionary(k));b.type='button';b.dataset.secFoldButton=k;b.onclick=()=>change(root,k);row.append(b);}
 return row;
}
function change(root,n){
 const o=cache.get(root);if(!o)return;
 const next={...read(o.key)};
 if(n==='allOpen'||n==='allClose'){for(const k of ORDER)next[k]=n==='allClose';}
 else if(ORDER.includes(n))next[n]=!next[n];else return;
 save(o.key,next);paint(root);
 if(n==='allOpen'||n==='charts')requestAnimationFrame(()=>{for(const v of root.querySelectorAll('canvas'))if(v.getClientRects().length){try{window.Chart?.getChart?.(v)?.resize()}catch(_){}}});
}
function paint(root){
 const picked=choose(root), prev=cache.get(root), k=key(root), s=read(k), groups=new Map();
 for(const [el,n] of picked){
   if(!groups.has(n))groups.set(n,[]);
   groups.get(n).push(el);
 }
 if(prev)for(const [el,n] of prev.picked)if(picked.get(el)!==n)el.classList.remove('sec-local-fold-hidden','sec-fold-single-filter');
 for(const el of root.querySelectorAll('.sec-local-section-head[data-sec-fold-group]'))if(!groups.has(el.dataset.secFoldGroup))el.remove();
 if(!groups.size){root.querySelector(':scope > .sec-local-foldbar')?.remove();cache.set(root,{key:k,picked});return;}
 const row=toolbar(root);row.setAttribute('aria-label',dictionary('bar'));
 for(const [n,els] of groups){
   const first=els[0];let h=[...root.querySelectorAll('.sec-local-section-head[data-sec-fold-group]')].find(x=>x.dataset.secFoldGroup===n);
   if(!h){h=make('div','sec-local-section-head');h.dataset.secFoldGroup=n;h.append(make('span'));const x=make('button');x.type='button';h.append(x);}
   if(h.nextElementSibling!==first)first.before(h);
   const label=title(root,n);if(h.firstChild.textContent!==label)h.firstChild.textContent=label;
   const b=h.lastChild, hidden=!!s[n], action=hidden?words('▼ 展開','▼ Expand','▼ បើក'):words('▲ 收起','▲ Collapse','▲ បិទ');
   if(b.textContent!==action)b.textContent=action;
   b.setAttribute('aria-label',action+' '+label);b.setAttribute('aria-expanded',String(!hidden));b.dataset.secFoldButton=n;b.onclick=()=>change(root,n);
   const ids=[];
   for(const el of els){
     const prevButton=el.previousElementSibling;
     if(prevButton?.matches('[data-vrt-fold-toggle]')&&!inheritedOld.has(el)){inheritedOld.add(el);prevButton.remove();el.classList.remove('vrt-fold-hidden');}
     el.classList.toggle('sec-local-fold-hidden',hidden);
     if(n==='filter'){
       el.classList.add('sec-fold-single-filter');el.classList.remove('vrt-ff-closed');
       el.querySelectorAll('.vrt-ff-closed').forEach(x=>x.classList.remove('vrt-ff-closed'));
     }
     if(!el.id)el.id='sec-fold-part-'+(++seq);ids.push(el.id);
   }
   b.setAttribute('aria-controls',ids.join(' '));
 }
 for(const n of ['allOpen','allClose']){
   const b=row.querySelector('[data-sec-fold-button="'+n+'"]');
   if(b.textContent!==dictionary(n))b.textContent=dictionary(n);
   b.disabled=![...groups.keys()].some(g=>n==='allOpen'?s[g]:!s[g]);
 }
 cache.set(root,{key:k,picked});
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
