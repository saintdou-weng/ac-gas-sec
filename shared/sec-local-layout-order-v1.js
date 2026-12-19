/* Opt-in local ordering for in-module tabs and existing grouped fold sections. */
(function(){
'use strict';
const D=document,H=D.documentElement;
if(!H.hasAttribute('data-sec-layout-order')||new URLSearchParams(location.search).has('qr'))return;
const compact=D.querySelector('[data-sec-order-dock]');
const labels={
 filter:['篩選','Filters','តម្រង'],cards:['統計卡片','Summary cards','កាតសង្ខេប'],photos:['照片','Photos','រូបថត'],charts:['圖表','Charts','ក្រាប'],list:['列表','Lists','បញ្ជី'],
 menu:['選單順序','Menu order','លំដាប់ម៉ឺនុយ'],sections:['區塊順序','Section order','លំដាប់ផ្នែក'],
 sorting:['排序','Order','លំដាប់'],palette:['調色盤','Palette','ក្ដារពណ៌'],close:['完成','Done','រួចរាល់'],edit:['🔒 解鎖調整','🔒 Unlock to reorder','🔒 ដោះសោដើម្បីរៀបលំដាប់'],modules:['模組','Modules','មុខងារ'],tabs:['分頁','Tabs','ផ្ទាំង'],blocks:['區塊','Sections','ផ្នែក'],
 locked:['🔒 調整','🔒 Reorder','🔒 រៀបលំដាប់'],lock:['🔓 鎖定順序','🔓 Lock order','🔓 ចាក់សោលំដាប់'],
 reset:['還原預設','Restore default','ស្ដារលំនាំដើម'],up:['上移','Move earlier','ផ្លាស់ទៅមុន'],down:['下移','Move later','ផ្លាស់ទៅក្រោយ'],fixed:['固定最後','Fixed at end','នៅចុងក្រោយ']
};
const memory=new Map(), controllers=new WeakMap(), liveControls=new Set();
let queued=false,picker=null,pane=null,picks=null,pickerTitle=null,closePicker=null,launch=null,paletteLaunch=null,selected='modules',tabSignature='';
const word=k=>labels[k]?.[/^en/i.test(H.lang)?1:/^(km|kh)/i.test(H.lang)?2:0]||k;
const node=(tag,cls,value)=>{const e=D.createElement(tag);if(cls)e.className=cls;if(value)e.textContent=value;return e;};
function read(scope){
 const key='sec_local_layout_v1:'+location.pathname+'|'+scope;
 if(!memory.has(key)){
   let raw;try{raw=JSON.parse(localStorage.getItem(key)||'null')}catch(_){}
   memory.set(key,{key,order:Array.isArray(raw?.order)?raw.order:[],locked:raw?.locked!==false});
 }
 return memory.get(key);
}
function save(s){try{localStorage.setItem(s.key,JSON.stringify({order:s.order,locked:s.locked}))}catch(_){}}
function order(base,s){
 const ids=new Set(base);return [...s.order,...base].filter(k=>ids.delete(k));
}
function moveNodes(host,desired,current){
 if(desired.length!==current.length||desired.every((e,i)=>e===current[i]))return;
 // One temporary anchor preserves the position of the marked run; unmarked controls stay in place.
 const spot=D.createComment('sec-order');
 current[current.length-1].after(spot);
 for(const n of desired)spot.before(n);
 spot.remove();
}
function menuLabel(el){return (el.querySelector('.t')||el).textContent.trim();}
function btn(text,fn,opts={}){
 const b=node('button','sec-order-btn',text);b.type='button';b.onclick=fn;
 if(opts.label)b.setAttribute('aria-label',opts.label);
 if(opts.disabled)b.disabled=true;
 return b;
}
function control(host,scope,base,fixed,kind,layout,mount){
 let c=controllers.get(host);
 if(!c){
   const root=node('div','sec-order-ui');root.setAttribute('role','group');
   const panel=node('div','sec-order-panel');
   const toggle=btn('',()=>{
     const s=read(scope);s.locked=!s.locked;
     if(compact&&!s.locked)for(const other of liveControls)if(other!==c&&!read(other.scope).locked){
       const previous=read(other.scope);previous.locked=true;save(previous);refresh(other);
     }
     save(s);refresh(c);toggle.focus();
   });
   root.append(toggle,panel);c={root,panel,toggle,scope};controllers.set(host,c);liveControls.add(c);
 }
 if(!c.root.isConnected)mount(c.root);
 Object.assign(c,{base,fixed,kind,layout,host});
 refresh(c);
}
function refresh(c,focus){
 const s=read(c.scope),byId=new Map(c.base.map(x=>[x.id,x]));
 const ids=order([...byId.keys()],s);
 c.layout(ids);
 const signature=JSON.stringify([H.lang,s.locked,ids,c.base.map(x=>x.label),c.fixed.map(x=>x.label)]);
 if(c.signature!==signature){
   c.signature=signature;
   c.root.setAttribute('aria-label',word(c.kind));
   const short=c.scope==='menu:modules'?'modules':c.kind==='menu'?'tabs':'blocks';
   c.toggle.textContent=compact?(s.locked?word('edit'):word('lock')):(s.locked?word(c.kind)+' '+word('locked'):word('lock'));
   c.toggle.setAttribute('aria-label',word(short)+' '+(s.locked?word('locked'):word('lock')));
   c.toggle.setAttribute('aria-expanded',String(!s.locked));
   c.panel.hidden=s.locked;
   c.panel.replaceChildren();
   if(!s.locked){
     for(const [i,id] of ids.entries()){
       const {label}=byId.get(id),r=node('div','sec-order-item');
       r.append(node('span','',label));
       for(const [delta,key,symbol] of [[-1,'up',c.kind==='menu'?'←':'↑'],[1,'down',c.kind==='menu'?'→':'↓']]){
         const b=btn(symbol,()=>{
           if(s.locked)return;
           const next=order([...byId.keys()],s),at=next.indexOf(id),j=at+delta;
           if(at<0||j<0||j>=next.length)return;
           [next[at],next[j]]=[next[j],next[at]];s.order=next;save(s);
           refresh(c,{id,key});
         },{label:word(key)+' '+label,disabled:i+delta<0||i+delta>=ids.length});
         b.dataset.secOrderId=id;b.dataset.secOrderDir=key;r.append(b);
       }
       c.panel.append(r);
     }
     for(const item of c.fixed){const r=node('div','sec-order-item sec-order-fixed');r.append(node('span','',item.label),node('small','',word('fixed')));c.panel.append(r);}
     c.panel.append(btn(word('reset'),()=>{if(s.locked)return;s.order=[];save(s);refresh(c);c.toggle.focus();}));
   }
 }
 if(focus){
   const controls=[...c.panel.querySelectorAll('[data-sec-order-id]')].filter(b=>b.dataset.secOrderId===focus.id&&!b.disabled);
   (controls.find(b=>b.dataset.secOrderDir===focus.key)||controls[0]||c.toggle).focus({preventScroll:true});
 }
}
const defaults=new WeakMap();
function original(host,items){
 if(!defaults.has(host))defaults.set(host,items.map(x=>x.id));
 const ranks=new Map(defaults.get(host).map((id,i)=>[id,i]));
 return items.slice().sort((a,b)=>(ranks.get(a.id)??999)-(ranks.get(b.id)??999));
}
function menu(host){
 const visible=[...host.children].filter(e=>e.matches('button[data-p],button[data-m]')&&!e.hidden);
 const base=original(host,visible.map(el=>({
   el,id:el.dataset.p||el.dataset.m,label:menuLabel(el),fixed:el.hasAttribute('data-sec-layout-fixed')
 })));
 const movable=base.filter(x=>!x.fixed),fixed=base.filter(x=>x.fixed);
 if(movable.length<2)return;
 const byId=new Map(movable.map(x=>[x.id,x.el]));
 control(host,'menu:'+host.dataset.secOrderNav,movable,fixed,'menu',ids=>{
   const current=[...host.children].filter(e=>visible.includes(e));
   moveNodes(host,[...ids.map(id=>byId.get(id)),...fixed.map(x=>x.el)],current);
 },el=>pane?pane.append(el):host.after(el));
}
function sections(host){
 const bar=host.querySelector(':scope > .sec-local-foldbar');
 if(!bar)return;
 const nodes=[...host.children].filter(e=>e.hasAttribute('data-sec-layout-part'));
 const base=original(host,nodes.map(el=>({
   el,id:el.dataset.secLayoutPart,label:word(el.dataset.secLayoutPart),fixed:el.hasAttribute('data-sec-layout-fixed')
 })));
 if(new Set(base.map(x=>x.id)).size!==base.length)return;
 const movable=base.filter(x=>!x.fixed),fixed=base.filter(x=>x.fixed);
 if(movable.length<2)return;
 const byId=new Map(movable.map(x=>[x.id,x.el]));
 control(host,'sections:'+host.id,movable,fixed,'sections',ids=>{
   const current=[...host.children].filter(e=>nodes.includes(e));
   moveNodes(host,[...ids.map(id=>byId.get(id)),...fixed.map(x=>x.el)],current);
 },el=>pane?pane.append(el):bar.append(el));
}
function currentGroup(c){return c.scope==='menu:modules'?'modules':c.kind==='menu'?'tabs':'blocks';}
function drawPicker(){
 const visible=new Map();
 for(const c of liveControls)if(c.host.getClientRects().length)visible.set(currentGroup(c),c);
 const groupKeys=['modules','tabs','blocks'].filter(x=>visible.has(x));
 if(!groupKeys.includes(selected))selected=groupKeys[0]||'modules';
 const id=JSON.stringify([H.lang,groupKeys,selected]);
 if(id!==tabSignature){
   tabSignature=id;
   picks.replaceChildren();
   for(const k of groupKeys){
     const b=btn(word(k),()=>{selected=k;drawPicker();picks.querySelector('[aria-pressed="true"]')?.focus();});
     b.setAttribute('aria-pressed',String(selected===k));picks.append(b);
   }
 }
 const chosen=visible.get(selected);
 for(const c of liveControls)c.root.hidden=c!==chosen;
 launch.hidden=!groupKeys.length;
 const name='↕ '+word('sorting');if(launch.textContent!==name)launch.textContent=name;
 if(pickerTitle.textContent!==word('sorting'))pickerTitle.textContent=word('sorting');
 if(closePicker.textContent!==word('close'))closePicker.textContent=word('close');
}
function buildPicker(){
 if(!compact)return;
 picker=node('dialog','sec-order-picker');
 if(typeof picker.showModal!=='function')return;
 picker.setAttribute('aria-labelledby','sec-order-picker-title');picker.setAttribute('data-noswipe','');
 const head=node('div','sec-order-picker-head');pickerTitle=node('strong','','');pickerTitle.id='sec-order-picker-title';
 closePicker=btn(word('close'),()=>picker.close());head.append(pickerTitle,closePicker);
 picks=node('div','sec-order-picker-tabs');picks.setAttribute('role','group');
 pane=node('div','sec-order-picker-body');
 picker.append(head,picks,pane);D.body.append(picker);
 launch=btn('↕ '+word('sorting'),()=>{drawPicker();if(!picker.open)picker.showModal();});launch.classList.add('sec-order-launch');launch.setAttribute('aria-haspopup','dialog');
 paletteLaunch=btn('🎨 '+word('palette'),()=>{const old=D.getElementById('vpBtn');if(old&&old!==paletteLaunch)old.click();});
 paletteLaunch.hidden=true;
 compact.append(launch,paletteLaunch);
 picker.addEventListener('close',()=>launch.focus({preventScroll:true}));
}
function scan(){
 queued=false;
 D.querySelectorAll('[data-sec-order-nav]').forEach(menu);
 D.querySelectorAll('[data-sec-order-sections]').forEach(sections);
 if(compact){
   const fx=D.getElementById('sv-settings');if(fx&&fx.parentElement!==compact)compact.prepend(fx);
   const effectsDialog=D.getElementById('sv-dialog');if(effectsDialog?.tagName==='DIALOG')effectsDialog.setAttribute('data-noswipe','');
   if(picker&&pane){
     const old=D.getElementById('vpBtn');
     paletteLaunch.hidden=!old;
     if(old){old.classList.add('sec-order-palette-original');old.tabIndex=-1;}
     const label='🎨 '+word('palette');if(paletteLaunch.textContent!==label)paletteLaunch.textContent=label;
     drawPicker();
   }
 }
}
function queue(){if(queued)return;queued=true;requestAnimationFrame(scan);}
function boot(){
 const css=node('style','','.sec-order-ui{margin:0 0 8px;min-width:0;color:var(--ink,#183446)}.sec-local-foldbar>.sec-order-ui{margin:0}.sec-order-ui .sec-order-panel[hidden]{display:none!important}.sec-order-panel{box-sizing:border-box;display:grid;gap:4px;width:min(100%,490px);margin-top:5px;padding:6px;border:1px solid #658197;border-radius:8px;background:var(--bg2,#edf5ff);color:var(--ink,#173044)}.sec-order-item{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:5px;align-items:center;padding:1px 3px}.sec-order-item>span{overflow-wrap:anywhere}.sec-order-fixed{grid-template-columns:minmax(0,1fr) auto}.sec-order-ui .sec-order-btn{font:700 12px system-ui;padding:4px 8px;min-width:36px;min-height:36px;max-width:100%;color:#173044;background:#eaf0f7;border:1px solid #839aae;border-radius:7px;cursor:pointer}.sec-order-btn:disabled{opacity:.42;cursor:default}.sec-order-btn:focus-visible{outline:2px solid #58b2f1;outline-offset:1px}[data-sec-order-dock]{display:flex;align-items:center;justify-content:flex-end;gap:4px;min-height:35px;margin:0 0 7px;position:relative;flex-wrap:wrap}[data-sec-order-dock]>#sv-settings{margin:0 auto 0 0;min-height:34px}[data-sec-order-dock]>.sec-order-ui{margin:0}[data-sec-order-dock]>.sec-order-ui[hidden]{display:none!important}[data-sec-order-dock] .sec-order-btn{font-size:11px;padding:3px 6px}[data-sec-order-dock] .sec-order-panel{position:absolute;z-index:25;top:100%;right:0;min-width:min(290px,100%);max-width:100%;box-shadow:0 8px 20px #12283844}[data-sec-order-dock] .sec-order-panel[hidden]{display:none!important}.sec-order-launch{margin-left:auto}.sec-order-palette-original{opacity:0!important;pointer-events:none!important}.sec-order-picker{position:fixed;inset:0;margin:auto!important;width:min(480px,calc(100% - 20px));max-height:min(86dvh,720px);box-sizing:border-box;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;padding:12px;border:1px solid #7894ab;border-radius:14px;background:var(--bg2,#eef4f8);color:var(--ink,#183446)}.sec-order-picker::backdrop{background:#14263088}.sec-order-picker-head,.sec-order-picker-tabs{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:0 0 8px}.sec-order-picker-head strong{margin-inline-end:auto}.sec-order-picker-tabs button[aria-pressed=true]{border:2px solid #147886}.sec-order-picker .sec-order-panel{position:static;max-width:none;width:100%}.sec-order-picker .sec-order-btn{font:700 12px system-ui;padding:4px 8px;min-width:36px;min-height:36px;max-width:100%;color:#173044;background:#eaf0f7;border:1px solid #839aae;border-radius:7px;cursor:pointer}.sec-order-picker .sec-order-ui[hidden],.sec-order-picker [hidden]{display:none!important}.sec-order-picker .sec-order-item{min-height:38px}.sec-order-picker:not([open]){display:none!important}html[data-sec-layout-order] #sv-dialog{width:min(440px,calc(100% - 24px));max-height:85dvh;overflow:auto;overscroll-behavior:contain;touch-action:pan-y}html[data-sec-layout-order] #sv-dialog select{-webkit-appearance:menulist!important;appearance:auto!important;pointer-events:auto!important;min-height:36px;max-width:100%;position:relative} [data-sec-order-dock]>.sec-order-btn[hidden]{display:none!important}@media print{.sec-order-ui,[data-sec-order-dock],.sec-order-picker{display:none!important}}');
 D.head.append(css);
 buildPicker();
 new MutationObserver(ms=>{
   if(ms.some(x=>!x.target.closest?.('.sec-order-ui')&&(x.type==='attributes'?(x.attributeName!=='style'||x.target.matches('.page,[id^="mod-"]')):[...x.addedNodes,...x.removedNodes].some(n=>n.nodeType===1&&!n.matches('.sec-order-ui')))))queue();
 }).observe(H,{subtree:true,childList:true,attributes:true,attributeFilter:['lang','hidden','style']});
 queue();
}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
