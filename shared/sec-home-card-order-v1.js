/* SEC homepage only. Reorders existing module links; does not invoke them or change MODS. */
(function(){
'use strict';
const D=document,grid=D.getElementById('grid');
if(!grid||!grid.hasAttribute('data-sec-home-card-grid')||D.getElementById('sec-home-card-order'))return;
const KEY='ac_sec_home_card_order_v1',selector='a.mod-btn[data-sec-home-card]';
const labels={
 adjust:['🔒 調整首頁卡片','🔒 Arrange home cards','🔒 រៀបកាតទំព័រដើម'],
 lock:['🔓 鎖定順序','🔓 Lock order','🔓 ចាក់សោលំដាប់'],
 select:['選擇要移動的卡片','Pick a card to move','ជ្រើសកាតដើម្បីផ្លាស់ទី'],
 reset:['還原預設','Restore default','ស្ដារលំនាំដើម'],
 up:['向上交換','Swap up','ប្ដូរឡើងលើ'],
 down:['向下交換','Swap down','ប្ដូរចុះក្រោម'],
 left:['向左交換','Swap left','ប្ដូរទៅឆ្វេង'],
 right:['向右交換','Swap right','ប្ដូរទៅស្ដាំ'],
 moved:['已交換','Swapped','បានប្ដូរ'],
 mem:['只記在這個瀏覽器。','Saved in this browser only.','រក្សាទុកក្នុងកម្មវិធីរុករកនេះ។']
};
const word=k=>labels[k][/^en/i.test(D.documentElement.lang)?1:/^(km|kh)/i.test(D.documentElement.lang)?2:0];
const elem=(tag,cl)=>{const e=D.createElement(tag);if(cl)e.className=cl;return e;};
const id=e=>e.dataset.secHomeCard;
const cards=()=>[...grid.children].filter(e=>e.matches(selector)&&id(e));
const caption=e=>e.querySelector('.mb-t1')?.textContent.trim()||id(e);
const read=()=>{try{const s=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(s)?[...new Set(s.filter(x=>typeof x==='string').slice(0,60))]:[];}catch(_){return[];}};
let order=read(),base=[],editing=false,selected='',painting=0,labelSig='', notice='';
function save(o){order=o.slice();try{localStorage.setItem(KEY,JSON.stringify(order));}catch(_){}}
function apply(){
 const current=cards(),map=new Map(current.map(e=>[id(e),e]));
 if(map.size!==current.length)return;
 const present=new Set(map.keys());base=[...base,...present].filter(k=>present.has(k)&&present.delete(k)); // first encounter is the unaltered render order
 const keys=new Set(map.keys()),next=[...order,...base].filter(k=>keys.delete(k)).map(k=>map.get(k));
 if(next.length!==current.length||next.every((e,i)=>e===current[i]))return;
 const slots=current.map(e=>{const n=D.createComment('SEC home card');e.before(n);return n;});
 next.forEach((e,i)=>slots[i].after(e));slots.forEach(e=>e.remove());
}
function neighbor(rows,key,dir){
 const pivot=rows.find(r=>r.key===key);if(!pivot)return null;
 const horizontal=dir==='left'||dir==='right';
 const sign=dir==='left'||dir==='up'?-1:1;
 return rows.map(r=>{
  const x=r.x-pivot.x,y=r.y-pivot.y;
  return {r,p:sign*(horizontal?x:y),s:Math.abs(horizontal?y:x)};
 }).filter(o=>o.p>4&&(!horizontal||o.s<=5)).sort((a,b)=>a.p-b.p||a.s-b.s)[0]?.r.key||null;
}
function geometry(){
 return cards().map(e=>{const r=e.getBoundingClientRect();return{key:id(e),x:r.left,y:r.top,w:r.width,h:r.height};}).filter(r=>r.w>0&&r.h>0);
}
const root=elem('div','sec-home-card-order'),toggle=elem('button'),panel=elem('div','shco-panel'),pick=elem('select'),note=elem('span','shco-note'),live=elem('span','shco-live'),reset=elem('button');
root.id='sec-home-card-order';root.dataset.fx='off';root.dataset.vt='off';toggle.type=reset.type='button';
panel.id='sec-home-card-order-panel';panel.hidden=true;toggle.setAttribute('aria-controls',panel.id);
live.setAttribute('aria-live','polite');panel.append(pick);
const directions={};
for(const [k,a] of Object.entries({up:'↑',down:'↓',left:'←',right:'→'})){
 const b=elem('button');b.type='button';b.textContent=a;b.onclick=()=>swap(k);directions[k]=b;panel.append(b);
}
panel.append(reset,note,live);root.append(toggle,panel);grid.before(root);
toggle.onclick=()=>{editing=!editing;notice='';paint();if(editing)pick.focus();};
reset.onclick=()=>{if(!editing)return;save([]);notice='';refresh();};
pick.onchange=()=>{selected=pick.value;notice='';paint();};
function swap(dir){
 if(!editing)return;
 const other=neighbor(geometry(),selected,dir);if(!other)return;
 const current=cards(),keys=current.map(id),i=keys.indexOf(selected),j=keys.indexOf(other);
 if(i<0||j<0||i===j)return;
 [keys[i],keys[j]]=[keys[j],keys[i]];save(keys);
 notice=word('moved')+': '+caption(current[i])+' ⇄ '+caption(current[j]);refresh();
}
function put(e,s){if(e.textContent!==s)e.textContent=s;}
function paint(){
 const current=cards(),visible=current.length>1&&grid.getClientRects().length>0;
 root.hidden=!visible;panel.hidden=!editing;toggle.setAttribute('aria-expanded',String(editing));
 put(toggle,word(editing?'lock':'adjust'));put(reset,word('reset'));put(note,word('mem'));put(live,notice);
 pick.setAttribute('aria-label',word('select'));
 if(!current.some(e=>id(e)===selected))selected=current[0]?id(current[0]):'';
 const terms=current.map(e=>[id(e),caption(e)]),sig=JSON.stringify(terms);
 if(sig!==labelSig){
  labelSig=sig;pick.replaceChildren(...terms.map(([k,v])=>{const o=elem('option');o.value=k;o.textContent=v;return o;}));
 }
 pick.value=selected;
 for(const e of current)e.classList.toggle('shco-selected',editing&&id(e)===selected);
 if(!editing||!visible)return;
 const g=geometry();
 for(const [k,b] of Object.entries(directions)){
  b.setAttribute('aria-label',word(k));b.title=word(k);b.disabled=!neighbor(g,selected,k);
 }
}
function refresh(){apply();paint();}
function later(){if(!painting)painting=requestAnimationFrame(()=>{painting=0;refresh();});}
new MutationObserver(later).observe(grid,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','hidden','inert']});
new MutationObserver(later).observe(D.documentElement,{attributes:true,attributeFilter:['lang']});
if(typeof ResizeObserver==='function')new ResizeObserver(later).observe(grid);
window.addEventListener('resize',later,{passive:true});refresh();
})();
