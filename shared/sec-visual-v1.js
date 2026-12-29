/* 20261209: pause once on migration; retain all settings and subsequent manual changes. */
(function(){try{const k='ac_sec_visual_v1',m=k+'_pause_20261209';if(!localStorage.getItem(m)){const p=JSON.parse(localStorage.getItem(k)||'{}')||{};p.on=false;localStorage.setItem(k,JSON.stringify(p));localStorage.setItem(m,'1')}}catch(_){}})();
/* SEC visual-only overlay v20261204.1 */
(function secVisual(){
'use strict';
const w=window,d=document,H=d.documentElement;
if(w.SECVisual||!location.pathname.includes('/ac-gas-sec/')||new URLSearchParams(location.search).get('sv')==='off'||new URLSearchParams(location.search).has('qr'))return;
const pilot=H.hasAttribute('data-sv-fire-pilot');
const KEY='ac_sec_visual_v1',D={on:false,speed:.25,depth:0,mode:'loop',seconds:10,entry:true,chartMotion:true},rm=matchMedia('(prefers-reduced-motion: reduce)');
function load(){try{let a=JSON.parse(localStorage.getItem(KEY)||'{}');return {on:a.on===true,entry:a.entry!==false,chartMotion:a.chartMotion!==false,speed:[.15,.25,.35,.5,.75,1,1.5,2].includes(a.speed)?a.speed:D.speed,depth:[0,1,2,3].includes(a.depth)?a.depth:D.depth,mode:['loop','ambient','static'].includes(a.mode)?a.mode:D.mode,seconds:[5,10,15,20,30,45,60,120].includes(a.seconds)?a.seconds:D.seconds}}catch(e){return {...D}}}
let p=load(),timer=0,settle=0,queued=0;const lang=()=>w.SEC?.lang?.()||'zh',T=(z,e,k)=>lang()==='en'?e:lang()==='km'?k:z,B=(z,e,k)=>lang()==='en'?e+' / '+z:lang()==='km'?k+' / '+e:z+' / '+e,active=()=>p.on&&!rm.matches&&!d.hidden;
const CSS=`
.sv-net{margin:12px 0;padding:12px;border:2px solid #7392b0;border-radius:14px;background:radial-gradient(ellipse at 50% 48%,#29496a,#0d1c30 76%)!important;color:#e8f4ff!important;overflow:hidden}
.sv-net h3{font:700 15px system-ui;margin:0 0 5px;color:#e8f4ff!important}.sv-net p{font:11px/1.5 system-ui;color:#bad4e8!important;margin:0 0 5px}.sv-net svg{width:100%;max-height:500px;display:block}.sv-net a{cursor:pointer}.sv-net a:focus-visible{outline:2px solid #fff}.sv-net text{font-family:system-ui,sans-serif;pointer-events:none}
html[data-sv-fire-pilot][data-sv-on="1"] canvas[data-sv-entry-wait]{opacity:0}
@media(prefers-reduced-motion:reduce),print{html[data-sv-fire-pilot] canvas[data-sv-entry-wait]{opacity:1!important}}
.sv-ray{fill:none;stroke-width:1.8;opacity:.72}.sv-dot{opacity:0;transform:translate(var(--sx),var(--sy))}.sv-ring{transform-box:fill-box;transform-origin:center;opacity:.55}.sv-node{transform-box:fill-box;transform-origin:center}
html[data-sv-depth="1"] .sv-net{box-shadow:0 2px 4px #12263d33}html[data-sv-depth="2"] .sv-net{box-shadow:0 4px 10px #12263d55}html[data-sv-depth="3"] .sv-net{box-shadow:0 7px 18px #12263d66,inset 0 2px 4px #ffffff33}
html[data-sv-depth="0"] .sv-net{box-shadow:none}
html[data-sv-on="1"] .sv-play .sv-dot{animation:sv-travel calc(2.7s * var(--sv-time)) linear infinite;animation-delay:var(--sv-delay)}
html[data-sv-on="1"] .sv-play .sv-ring{animation:sv-wave calc(2.7s * var(--sv-time)) ease-out infinite;animation-delay:var(--sv-delay)}
html[data-sv-on="1"] .sv-play .sv-node{animation:sv-pop calc(.7s * var(--sv-time)) ease-out both;animation-delay:var(--sv-delay)}
.sv-bar{position:relative;overflow:hidden;transform-origin:left}
html[data-sv-depth="1"] .sv-bar{box-shadow:inset 0 1px 2px #fff5}html[data-sv-depth="2"] .sv-bar{box-shadow:inset 0 2px 3px #fff6,inset 0 -1px 2px #1234}html[data-sv-depth="3"] .sv-bar{box-shadow:inset 0 3px 4px #fff7,inset 0 -3px 4px #12243a55}
html[data-sv-on="1"] .sv-play.sv-bar{animation:sv-grow clamp(1.4s,calc(.9s * var(--sv-time)),3.8s) cubic-bezier(.35,.05,.35,1) both}
html[data-sv-on="1"] .sv-play.sv-bar::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent,#fff7,transparent);animation:none;opacity:0}
html[data-sv-settled="1"] .sv-play,html[data-sv-settled="1"] .sv-play *,html[data-sv-settled="1"] .sv-play::after{animation:none!important}
.sv-count{position:relative;color:transparent!important}.sv-count::after{content:attr(data-sv-n);position:absolute;inset:0;color:var(--sv-ink);font:inherit;text-align:inherit;pointer-events:none}
.sv-settings{display:inline-flex;align-items:center;gap:5px;margin:5px 0;padding:7px 10px;border:1.5px solid #8299b1;border-radius:8px;background:#edf3f7!important;color:#183049!important;font:600 12px system-ui;cursor:pointer;white-space:nowrap}
.sv-dialog{margin:auto!important;width:min(440px,92vw);max-height:85dvh;overflow:auto;box-sizing:border-box;padding:16px;border:2px solid #8195a9;border-radius:12px;background:#f3f7fa;color:#183049;font:14px/1.5 system-ui}.sv-dialog::backdrop{background:#14233a88}.sv-dialog h3{margin:0 0 10px}.sv-dialog label{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:10px 0}.sv-dialog select,.sv-dialog button,.sv-footer button{font:inherit;padding:7px 8px;border:1px solid #8195a9;border-radius:6px;background:#fff;color:#183049}.sv-footer{display:flex;gap:6px;position:sticky;bottom:0;padding:8px 0;background:#fff;z-index:3}.sv-footer button{flex:1;font-size:12px;cursor:pointer}
@keyframes sv-travel{0%{transform:translate(var(--sx),var(--sy));opacity:0}8%{opacity:1}91%{opacity:1}100%{transform:translate(var(--ex),var(--ey));opacity:0}}
@keyframes sv-wave{0%{transform:scale(.85);opacity:.75}100%{transform:scale(1.65);opacity:0}}
@keyframes sv-pop{from{opacity:.35;transform:scale(.75)}to{opacity:1;transform:scale(1)}}
@keyframes sv-grow{from{transform:scaleX(.08)}to{transform:scaleX(1)}}@keyframes sv-shine{0%,10%{transform:translateX(-115%)}85%,100%{transform:translateX(115%)}}
@media(prefers-reduced-motion:reduce){.sv-play,.sv-play *, .sv-play::after{animation:none!important}}
@media print{.sv-net,.sv-settings,.sv-footer{display:none!important}.sv-count{color:var(--sv-ink)!important}.sv-count::after{display:none!important}}
`;
let style=d.createElement('style');style.id='sec-visual-v1-css';style.textContent=CSS;d.head.append(style);
const seen=new Set(),vis=new Set(),nums=new Map(),charts=new Map(),sig=new WeakMap();
const NUM='.kpi > .v,.kpi-n,.kpi-value,.stat-v,.stat-num,.stat-value,.g-kpi .v,.ga-kpi .v';
const BARS='.sptab .bar > i,.cmp-bars .bar > i,.apc-bar > i,.bk-bar > i,.bar-track > .bar-fill,.bar-fill';
function chartFor(x){try{return w.Chart?.getChart?.(x)||Object.values(w.Chart?.instances||{}).find(c=>c.canvas===x)}catch(e){return null}}
function restoreNum(x){const a=nums.get(x);if(a)cancelAnimationFrame(a.raf);nums.delete(x);x.classList.remove('sv-count');x.removeAttribute('data-sv-n');x.style.removeProperty('--sv-ink')}
function count(x){if(nums.has(x)||x.children.length)return;const f=x.textContent.trim();if(shownNumber.get(x)===f)return;shownNumber.set(x,f);if(!/^\$?-?[\d,]+(?:\.\d+)?%?$/.test(f))return;const v=Number(f.replace(/[$,%]/g,''));if(!Number.isFinite(v)||v===0)return;const dec=(f.split('.')[1]||'').replace('%','').length,a={raf:0};nums.set(x,a);x.style.setProperty('--sv-ink',getComputedStyle(x).color);x.dataset.svN=f;x.classList.add('sv-count');let t0=0;function tick(t){if(!active()||!x.isConnected||x.textContent.trim()!==f){restoreNum(x);return}if(!t0)t0=t;const q=Math.min(1,(t-t0)/(850/p.speed));x.dataset.svN=(f.startsWith('$')?'$':'')+(v*(1-(1-q)**3)).toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec})+(f.endsWith('%')?'%':'');if(q<1)a.raf=requestAnimationFrame(tick);else restoreNum(x)}a.raf=requestAnimationFrame(tick)}
let entryRun=null,entryKey=null;
function endEntry(run, startCharts){
 if(!run||entryRun!==run)return;
 entryRun=null;
 run.animations.forEach(a=>a.cancel());
 run.canvases.forEach(x=>x.removeAttribute('data-sv-entry-wait'));
 if(startCharts&&active()&&p.chartMotion)run.canvases.forEach(x=>{if(x.isConnected&&vis.has(x))play(x)});
}
function pageEntry(){
 if(!pilot)return;
 const key=d.querySelector('#tabs .tab.on[data-p]')?.dataset.p;
 if(!active()||!p.entry){endEntry(entryRun,false);entryKey=null;return;}
 if(key===entryKey||d.getElementById('sv-dialog')?.open)return;
 endEntry(entryRun,false);
 entryKey=key;
 if(!['list','insp','ana'].includes(key))return;
 const page=d.getElementById('p-'+key);
 if(!page||!page.getClientRects().length)return;
 const items=[...page.querySelectorAll('.fire-list-kpis > .kpi,#firePhotoPanel,.card')]
   .filter(x=>!x.closest('[hidden]')&&x.getClientRects().length&&typeof x.animate==='function')
   .filter(x=>!x.parentElement?.closest('.card,#firePhotoPanel')).slice(0,8);
 if(!items.length)return;
 if(p.mode==='static'){
   H.dataset.svSettled='0';clearTimeout(settle);
   settle=setTimeout(()=>{H.dataset.svSettled='1';for(const c of [...charts.keys()])restoreChart(c)},Math.max(2800,1700/p.speed));
 }
 const run={animations:[],canvases:p.chartMotion?[...page.querySelectorAll('canvas[data-sv-managed]')]:[]};
 entryRun=run;
 run.canvases.forEach(x=>{
   x.setAttribute('data-sv-entry-wait','');
   const c=chartFor(x);if(c)restoreChart(c);
 });
 items.forEach((x,i)=>run.animations.push(x.animate([
   {opacity:.04,transform:'translateY(46px)'},{opacity:1,transform:'translateY(0px)'}
 ],{delay:Math.min(i*94,658),duration:410,easing:'cubic-bezier(.28,.68,.36,1)',fill:'backwards'})));
 Promise.allSettled(run.animations.map(a=>a.finished)).then(()=>endEntry(run,true));
}
function chart(x){
 if(pilot&&x.hasAttribute('data-sv-managed')&&(!p.chartMotion||x.hasAttribute('data-sv-entry-wait')||(p.entry&&d.getElementById('sv-dialog')?.open)))return;
 const c=chartFor(x);if(!c||!c.config?.options||c.config.options.animation===false)return;try{let o=c.config.options;if(!charts.has(c))charts.set(c,o.animation);const old=charts.get(c);o.animation={...(old&&typeof old==='object'?old:{}),duration:pilot&&x.hasAttribute('data-sv-managed')?Math.max(500,Math.min(1200,Math.round(650/p.speed))):Math.round(850/p.speed),easing:'easeOutQuart'};c.stop?.();c.reset?.();c.update()}catch(e){}}
function restoreChart(c){try{if(!charts.has(c))return;c.stop?.();c.config.options.animation=charts.get(c);if(c.canvas?.isConnected)c.update('none')}catch(e){}charts.delete(c)}
function play(x){if(!active()||H.dataset.svSettled==='1')return;x.classList.add('sv-play');if(x.tagName==='CANVAS')chart(x);else if(x.matches(NUM))count(x)}
const io=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{for(const e of es)targetVisible.set(e.target,e.isIntersecting);for(const e of es)for(const x of targets.get(e.target)||[]){if(e.isIntersecting){if(vis.has(x))continue;vis.add(x);play(x)}else{if(!vis.delete(x))continue;x.classList.remove('sv-play');if(nums.has(x))restoreNum(x);if(x.tagName==='CANVAS'){const c=chartFor(x);if(c)restoreChart(c)}}}},{threshold:0}):null;
const targets=new Map(),targetVisible=new WeakMap(),targetFor=new WeakMap(),shownNumber=new WeakMap();function attachVisual(x){const t=x.matches(BARS)&&x.parentElement?x.parentElement:x;let s=targets.get(t);if(!s){s=new Set();targets.set(t,s);io.observe(t)}s.add(x);targetFor.set(x,t);if(targetVisible.get(t)){vis.add(x);play(x)}}function detachVisual(x){const t=targetFor.get(x),s=targets.get(t);if(!s)return;s.delete(x);targetFor.delete(x);if(!s.size){io?.unobserve(t);targets.delete(t)}}
function watch(x){if(seen.has(x))return;seen.add(x);if(io)attachVisual(x);else{vis.add(x);play(x)}}
function splitLabel(t){const words=t.split(/\s+/);if(words.length>1&&t.length>14){let half=Math.ceil(words.length/2);return [words.slice(0,half).join(' '),words.slice(half).join(' ')]}return [t]}
function network(){if(w.VRTFiberHome)return;const grid=d.querySelector('.mod-grid#grid');if(!grid)return;const links=[...grid.querySelectorAll('a.mod-btn[href]')];if(!links.length)return;
 const key=lang()+'|'+links.map(a=>a.getAttribute('href')+':'+a.querySelector('.mb-t1')?.textContent.trim()).join('|');const old=d.querySelector('.sv-net');if(old?.dataset.key===key)return;if(old)old.remove();
 const box=d.createElement('section');box.className='sv-net';box.dataset.key=key;box.dataset.fx='off';box.dataset.vt='off';const h=d.createElement('h3');h.textContent=T('SEC 保全動態分流中心','SEC security flow center','មជ្ឈមណ្ឌលសន្តិសុខ SEC');const note=d.createElement('p');note.textContent=T('點節點進入原分頁；光點僅表示功能連結，不代表即時傳輸。','Tap a node to open its module. Light flow represents navigation, not live data transfer.','ចុចលើចំណុចដើម្បីបើកផ្នែក។ ពន្លឺបង្ហាញតំណ មិនមែនការផ្ទេរទិន្នន័យផ្ទាល់។');box.append(h,note);
 const ns='http://www.w3.org/2000/svg',mk=(tag,a,parent)=>{let e=d.createElementNS(ns,tag);Object.entries(a).forEach(([k,v])=>e.setAttribute(k,String(v)));parent.append(e);return e};const svg=mk('svg',{viewBox:'0 0 460 490',role:'group','aria-label':h.textContent},box),defs=mk('defs',{},svg),C=['#5bc8ff','#64e3b2','#ffbd66','#b9a1ff','#ff88ac','#47d9e3','#e9d86f','#ff967b','#83aaff','#c6ed8a'],cx=230,cy=238;
 C.forEach((c,i)=>{const g=mk('radialGradient',{id:'sv-g'+i},defs);mk('stop',{offset:'0%','stop-color':c},g);mk('stop',{offset:'100%','stop-color':'#193654'},g)});
 const layout=links.map((a,i)=>{const t=i*2*Math.PI/links.length-Math.PI/2,x=cx+158*Math.cos(t),y=cy+178*Math.sin(t),c=C[i%C.length],dx=x-cx,dy=y-cy,len=Math.hypot(dx,dy);return {a,i,x,y,c,sx:cx+dx*40/len,sy:cy+dy*40/len,ex:x-dx*23/len,ey:y-dy*23/len}});
 layout.forEach(({i,c,sx,sy,ex,ey})=>{mk('line',{x1:sx,y1:sy,x2:ex,y2:ey,stroke:c,class:'sv-ray'},svg);for(let j=0;j<3;j++){let g=mk('g',{class:'sv-dot',style:'--sx:'+sx+'px;--sy:'+sy+'px;--ex:'+ex+'px;--ey:'+ey+'px;--sv-delay:'+(-j*3.6-i*.24)+'s'},svg);mk('circle',{cx:0,cy:0,r:j===0?5.6:4.2,fill:c,opacity:.23},g);mk('circle',{cx:0,cy:0,r:j===0?3.3:2.3,fill:j===0?'#f5fdff':c},g)}});
 layout.forEach(({a,i,x,y,c})=>{let label=a.querySelector('.mb-t1')?.textContent.trim()||a.textContent.trim(),link=mk('a',{href:a.getAttribute('href'),tabindex:0,'aria-label':label},svg),g=mk('g',{class:'sv-node',style:'--sv-delay:'+i*.09+'s'},link);mk('circle',{cx:x,cy:y,r:24,fill:'none',stroke:c,'stroke-width':1.4,class:'sv-ring',style:'--sv-delay:'+(-i*.35)+'s'},g);mk('circle',{cx:x,cy:y,r:21,fill:'url(#sv-g'+i%C.length+')',stroke:c,'stroke-width':2},g);mk('text',{x,y:y+6,'text-anchor':'middle','font-size':17},g).textContent=a.querySelector('.mb-ic')?.textContent.trim()||'•';const txt=mk('text',{x,y:y+37,'text-anchor':'middle',fill:'#f1f8ff','font-size':label.length>20?10:12,'font-weight':600},g);splitLabel(label).forEach((v,j)=>mk('tspan',{x,dy:j?13:0},txt).textContent=v);mk('title',{},g).textContent=label});
 mk('circle',{cx,cy,r:38,fill:'#254d73',stroke:'#a5dbfa','stroke-width':2.5},svg);mk('text',{x:cx,y:cy-1,fill:'#fff','font-size':19,'font-weight':700,'text-anchor':'middle'},svg).textContent='SEC';mk('text',{x:cx,y:cy+16,fill:'#b9d9f3','font-size':10,'text-anchor':'middle'},svg).textContent='SECURITY';grid.before(box);watch(box)
}
function settings(){let x=d.getElementById('sv-dialog');if(!x){x=d.createElement('dialog');x.id='sv-dialog';x.className='sv-dialog';d.body.append(x)}const opts=(a,v)=>a.map(([k,n])=>'<option value="'+k+'" '+(String(k)===String(v)?'selected':'')+'>'+n+'</option>').join('');x.innerHTML='<h3>'+B('平台特效','Visual effects','ការកំណត់ចលនា')+'</h3><label>'+B('開關','Effects','ចលនា')+'<input id="sv-on" type="checkbox" '+(p.on?'checked':'')+'></label><label>'+B('速度','Speed','ល្បឿន')+'<select id="sv-speed">'+opts([.15,.25,.35,.5,.75,1,1.5,2].map(n=>[n,n+'×']),p.speed)+'</select></label><label>'+B('3D深度','Depth','ជម្រៅ')+'<select id="sv-depth">'+opts([[0,'0'],[1,'1'],[2,'2'],[3,B('深度','Deep','ជ្រៅ')]],p.depth)+'</select></label><label>'+B('播放模式','Playback','របៀបចាក់')+'<select id="sv-mode">'+opts([['loop',B('循環重播','Loop','ចាក់ឡើងវិញ')],['ambient',B('保留微動態','Ambient','ចលនាបន្ត')],['static',B('播完靜止','Static','ឈប់')]],p.mode)+'</select></label><label>'+B('重播間隔（秒）','Replay seconds','វិនាទី')+'<select id="sv-sec">'+opts([5,10,15,20,30,45,60,120].map(n=>[n,n]),p.seconds)+'</select></label>'+(pilot?'<label>'+T('卡片依序由下浮入','Staggered card entrance','បង្ហាញកាតតាមលំដាប់')+'<input id="sv-entry" type="checkbox" '+(p.entry?'checked':'')+'></label><label>'+T('圖表顯示後播放動態','Animate charts after entrance','ចលនាក្រាហ្វក្រោយបង្ហាញ')+'<input id="sv-chart-motion" type="checkbox" '+(p.chartMotion?'checked':'')+'></label>':'')+'<p>'+T('SEC 各分頁共用設定；只改畫面，不修改保安紀錄。','Shared across SEC pages. Visual only; no security records are changed.','ប្រើរួមគ្រប់ទំព័រ មិនកែទិន្នន័យ។')+'</p><button type="button" id="sv-reset">'+B('恢復預設','Reset','កំណត់ឡើងវិញ')+'</button> <button type="button" id="sv-done">'+B('完成','Done','រួចរាល់')+'</button>';
 function save(){try{localStorage.setItem(KEY,JSON.stringify(p))}catch(e){}apply();cycle()}
 x.querySelectorAll('input,select').forEach(e=>e.onchange=()=>{p={...p,on:x.querySelector('#sv-on').checked,entry:x.querySelector('#sv-entry')?.checked??p.entry,chartMotion:x.querySelector('#sv-chart-motion')?.checked??p.chartMotion,speed:+x.querySelector('#sv-speed').value,depth:+x.querySelector('#sv-depth').value,mode:x.querySelector('#sv-mode').value,seconds:+x.querySelector('#sv-sec').value};save()});x.querySelector('#sv-reset').onclick=()=>{p={...D};save();settings()};x.querySelector('#sv-done').onclick=()=>x.close();x.onclose=pageEntry;if(!x.open)x.showModal()
}
function place(){let b=d.getElementById('sv-settings');if(!b){b=d.createElement('button');b.type='button';b.id='sv-settings';b.className='sv-settings';b.dataset.fx='off';b.dataset.vt='off';b.onclick=settings;const grid=d.querySelector('.mod-grid#grid'),hdr=d.querySelector('#hdr,header,.hdr,.header,.topbar');if(grid)grid.before(b);else if(hdr)hdr.after(b);else d.body.prepend(b)}const txt='⚙ '+T('特效','FX','ចលនា')+' '+(p.on?p.speed+'×':'OFF');if(b.textContent!==txt)b.textContent=txt;
 for(const id of ['vmPanel','vpPanel']){let panel=d.getElementById(id);if(!panel||panel.hidden||panel.querySelector('.sv-footer'))continue;let row=d.createElement('div');row.className='sv-footer';row.innerHTML='<button type="button" data-sv-open>⚙ 特效 / FX</button><button type="button" data-sv-done>完成 / Done</button>';panel.append(row)}
}
d.addEventListener('click',e=>{const b=e.target.closest?.('[data-sv-open],[data-sv-done]');if(!b||!b.closest('#vmPanel,#vpPanel'))return;e.preventDefault();e.stopImmediatePropagation();b.closest('#vmPanel,#vpPanel').hidden=true;if(b.hasAttribute('data-sv-open'))settings()},true);
function scan(){if(!active()){place();return;}for(const x of seen)if(!x.isConnected){detachVisual(x);seen.delete(x);vis.delete(x);if(nums.has(x))restoreNum(x)}for(const c of charts.keys())if(!c.canvas?.isConnected)charts.delete(c);
 d.querySelectorAll(BARS).forEach(x=>{if(x.closest('#kn-mask,.pkn-mask,.gip-ov,.modal,dialog,[aria-modal="true"],[data-fx="off"]'))return;if(!x.classList.contains('sv-bar'))x.classList.add('sv-bar');if(x.dataset.vt!=='off')x.dataset.vt='off'});
 d.querySelectorAll('canvas,'+NUM+','+BARS).forEach(x=>{if(x.closest('.sv-dialog,#vmPanel,#vpPanel,#kn-mask,.pkn-mask,.gip-ov,.modal,dialog,[aria-modal="true"],[data-fx="off"]'))return;let c=x.tagName==='CANVAS'?chartFor(x):null;if(x.tagName==='CANVAS'&&!c)return;let k=c?JSON.stringify([c.id,c.data.labels,c.data.datasets.map(y=>y.data)]):x.matches(NUM)?x.textContent.trim():(x.style.width||'')+'|'+(x.style.height||'');let prev=sig.get(x);sig.set(x,k);watch(x);if(prev!==undefined&&prev!==k&&vis.has(x)&&active()){if(nums.has(x))restoreNum(x);x.classList.remove('sv-play');void x.offsetWidth;play(x)}});network();place()
}
function cycle(){if(!active())return;H.dataset.svSettled='0';const xs=[...vis].filter(x=>x.isConnected&&!x.matches('.sv-net')&&!x.matches(NUM));xs.forEach(x=>{x.classList.remove('sv-play');if(nums.has(x))restoreNum(x)});void H.offsetWidth;xs.forEach(play);for(const x of vis)if(x.matches('.sv-net'))play(x);clearTimeout(settle);if(p.mode==='static')settle=setTimeout(()=>{H.dataset.svSettled='1';for(const c of [...charts.keys()])restoreChart(c)},Math.max(4000,2700/p.speed))}
function apply(){if(pilot){if(!active()||!p.entry){endEntry(entryRun,false);entryKey=null;}if(!p.chartMotion&&entryRun){entryRun.canvases.forEach(x=>x.removeAttribute('data-sv-entry-wait'));entryRun.canvases=[];}if(!p.chartMotion)for(const c of [...charts.keys()])if(c.canvas?.hasAttribute('data-sv-managed'))restoreChart(c);}H.dataset.svOn=active()?'1':'0';H.dataset.svDepth=String(p.depth);H.dataset.svSettled='0';H.style.setProperty('--sv-time',1/p.speed);clearInterval(timer);clearTimeout(settle);if(!active()){for(const x of seen){x.classList.remove('sv-play');if(nums.has(x))restoreNum(x)}for(const c of [...charts.keys()])restoreChart(c)}else{for(const x of vis)if(x.matches('.sv-net'))play(x);if(p.mode==='loop')timer=setInterval(cycle,p.seconds*1000)}place()}
function queue(){if(queued)return;queued=setTimeout(()=>{queued=0;scan()},200)}
w.SECVisual={settings,replay:cycle,pageEntry,version:'20261219.fire3' };
function boot(){apply();pageEntry();scan();cycle();new MutationObserver(rs=>{if(rs.some(r=>r.type==='characterData'||r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1||n.nodeType===3)))queue()}).observe(d.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden']});w.addEventListener('storage',e=>{if(e.key===KEY){p=load();apply();pageEntry();cycle()}});d.addEventListener('visibilitychange',()=>{apply();if(!d.hidden){pageEntry();scan();cycle()}});rm.addEventListener?.('change',()=>{apply();pageEntry();cycle()});d.addEventListener('click',queue,{passive:true});d.addEventListener('change',queue,{passive:true});w.addEventListener('load',queue);setTimeout(queue,1200)}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

/* VRT appearance v14 (Admin OS excluded) */
(function(){if(!/\/(?:ac-hra-pay|ac-hra-portal|ac-gascheck|ac-gas-sec|ac-ga-exp|ac-audit|vrt-prod|PSJHR)\//i.test(location.pathname)||window.VRTSurface14||document.querySelector('script[src*="sec-surface-lite.js"],script[src*="vrt-surface-v14.js"]'))return;let x=document.createElement('script');x.src='./shared/sec-surface-lite.js?v=20261222.ink1';x.defer=true;(document.head||document.documentElement).append(x)})();

/* Shared VRT display-only fold control; independent of motion preferences. */
(function(){if(!/^\/(?:ac-hra-pay|ac-hra-portal|ac-gascheck|ac-gas-sec|ac-ga-exp|ac-audit)\//i.test(location.pathname)||window.VRTSectionFold||document.querySelector('script[src*="vrt-section-fold-v1.js"]'))return;if(new URLSearchParams(location.search).has('qr'))return;const s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/vrt-section-fold-v1.js?v=20261212.2';s.defer=true;(document.head||document.documentElement).appendChild(s)})();

/* Scoped compact toolbar on existing PSJ layouts. */
(()=>{const d=document,id='psj-compact-tools-loader-v1';if(window.top!==window.self||d.getElementById(id)||new URLSearchParams(location.search).has('qr'))return;const s=d.createElement('script');s.id=id;s.src='/ac-admin/shared/psj-compact-tools-v1.js?v=20261220.1';s.defer=true;(d.head||d.documentElement).append(s);})();
