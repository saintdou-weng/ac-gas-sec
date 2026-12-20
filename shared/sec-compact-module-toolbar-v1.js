/* SEC module toolbar: retain native settings and existing order storage/controllers. */
(function(){
'use strict';
const D=document,H=D.documentElement,dock=D.querySelector('[data-sec-module-toolbar]');
if(!dock||new URLSearchParams(location.search).has('qr')||dock.hasAttribute('data-sec-toolbar-initialized'))return;
const nav=D.querySelector('[data-vrt-menu-order]');
if(!nav?.dataset.vrtMenuOrder)return;
const words={
 order:['排序','Order','លំដាប់'], palette:['調色盤','Palette','ក្ដារពណ៌'],
 close:['完成','Done','រួចរាល់']
};
const label=k=>words[k][/^en/i.test(H.lang)?1:/^(km|kh)/i.test(H.lang)?2:0];
const node=(tag,cls)=>{const e=D.createElement(tag);if(cls)e.className=cls;return e;};
const button=(handler)=>{const b=node('button','sec-module-toolbar-btn');b.type='button';b.onclick=handler;return b;};
const picker=node('dialog','sec-module-order-dialog');
if(typeof picker.showModal!=='function')return;
dock.setAttribute('data-sec-toolbar-initialized','');
const head=node('div','sec-module-order-head'),title=node('strong'),panel=node('div','sec-module-order-content');
title.id='sec-module-order-title';
picker.setAttribute('aria-labelledby',title.id);picker.setAttribute('data-noswipe','');
const done=button(()=>picker.close()),order=button(()=>{if(!picker.open)picker.showModal();});
const palette=button(()=>D.getElementById('vpBtn')?.click());
order.setAttribute('aria-haspopup','dialog');
order.hidden=palette.hidden=true;
head.append(title,done);picker.append(head,panel);D.body.append(picker);dock.append(order,palette);
picker.addEventListener('close',()=>order.focus({preventScroll:true}));
const style=node('style');
style.textContent=`
[data-sec-module-toolbar]{display:flex;align-items:center;justify-content:flex-end;gap:4px;min-height:35px;margin:0 0 7px;flex-wrap:wrap}
[data-sec-module-toolbar]>#sv-settings{margin:0 auto 0 0;min-height:34px}
[data-sec-module-toolbar]>.sec-module-toolbar-btn[hidden],.sec-module-order-dialog [hidden],.sec-module-order-dialog:not([open]){display:none!important}
.sec-module-toolbar-btn,.sec-module-order-dialog .sec-order-btn{font:700 12px system-ui;padding:4px 8px;min-width:36px;min-height:34px;max-width:100%;background:#eaf0f7;color:#173044;border:1px solid #839aae;border-radius:7px;cursor:pointer}
.sec-module-toolbar-btn:disabled,.sec-module-order-dialog .sec-order-btn:disabled{opacity:.45;cursor:default}
.sec-module-toolbar-btn:focus-visible,.sec-module-order-dialog .sec-order-btn:focus-visible{outline:2px solid #58b2f1;outline-offset:1px}
.sec-module-order-dialog{position:fixed;inset:0;margin:auto!important;width:min(480px,calc(100% - 20px));max-height:min(86dvh,720px);box-sizing:border-box;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;padding:12px;border:1px solid #7894ab;border-radius:14px;background:var(--bg2,#eef4f8);color:var(--ink,#183446)}
.sec-module-order-dialog::backdrop{background:#14263088}
.sec-module-order-head{display:flex;align-items:center;gap:6px;margin-bottom:8px}
.sec-module-order-head strong{margin-inline-end:auto}
.sec-module-order-dialog .sec-order-panel{position:static;max-width:none;width:100%;box-sizing:border-box}
.sec-module-order-dialog .sec-order-item{min-height:38px}
.sec-module-palette-original{opacity:0!important;pointer-events:none!important}
html[data-sec-module-settings] #sv-dialog{width:min(440px,calc(100% - 24px));max-height:85dvh;overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
html[data-sec-module-settings] #sv-dialog select{-webkit-appearance:menulist!important;appearance:auto!important;pointer-events:auto!important;min-height:36px;max-width:100%;position:relative}
@media print{[data-sec-module-toolbar],.sec-module-order-dialog{display:none!important}}
`;
D.head.append(style);
const put=(e,t)=>{if(e.textContent!==t)e.textContent=t;};
const hide=(e,b)=>{if(e.hidden!==b)e.hidden=b;};
let queued=false;
function scan(){
 queued=false;
 const fx=D.getElementById('sv-settings');
 if(fx&&fx.parentElement!==dock)dock.prepend(fx);
 const fxDialog=D.getElementById('sv-dialog');
 if(fxDialog?.tagName==='DIALOG'&&!fxDialog.hasAttribute('data-noswipe'))fxDialog.setAttribute('data-noswipe','');
 const target='nav:'+nav.dataset.vrtMenuOrder;
 const controls=[...D.querySelectorAll('.sec-order-ui[data-vrt-order-id]')].find(x=>x.dataset.vrtOrderId===target);
 if(controls&&controls.parentElement!==panel)panel.append(controls);
 hide(order,!controls);put(order,'↕ '+label('order'));put(title,label('order'));put(done,label('close'));
 const old=D.getElementById('vpBtn');
 if(old&&typeof old.click==='function'){
   old.classList.add('sec-module-palette-original');
   if(old.tabIndex!==-1)old.tabIndex=-1;
   if(old.getAttribute('aria-hidden')!=='true')old.setAttribute('aria-hidden','true');
 }
 /* 12/20 驗收：同一列已有共用「頁面工具」的調色盤時，不再多一顆「🎨 調色盤」 */
 const shared=D.querySelector('.psj-shared-tools>button[data-psj-compact-tool="pal"]:not([hidden])');
 hide(palette,!old||!!shared);put(palette,'🎨 '+label('palette'));
}
function queue(){if(!queued){queued=true;requestAnimationFrame(scan);}}
new MutationObserver(events=>{
 if(events.some(e=>e.attributeName==='lang'||[...e.addedNodes].some(n=>n.nodeType===1&&n.classList?.contains('psj-shared-tools'))||(!e.target.closest?.('.sec-module-order-dialog,[data-sec-module-toolbar]')&&
   [...e.addedNodes,...e.removedNodes].some(n=>n.nodeType===1))))queue();
}).observe(H,{subtree:true,childList:true,attributes:true,attributeFilter:['lang']});
queue();
})();
