/* Fire: one QR sticker per device. Scanning opens that device's check page (existing QR mode 'equipment'),
   so the photo and result go to that device without reading any code. Tokens come from the existing qrIssue;
   an issued link is kept on this computer so a reprint does not issue a new one. */
(function(g){
'use strict';
if(g.SECFireQrLabels||typeof TOOL==='undefined'||TOOL!=='fire')return;
const KEY='ac_sec_fire_qr_labels_v1';
const esc=s=>SEC.esc(String(s==null?'':s));
const live=()=>DB.filter(x=>x&&!x._deleted&&String(x.code||'').trim());
const byCode=(a,b)=>String(a.code).localeCompare(String(b.code),undefined,{numeric:true});
function store(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(e){return {};}}
function keep(m){try{localStorage.setItem(KEY,JSON.stringify(m));}catch(e){}}
/* A kept link is reused while it is valid for at least 30 more days and still points at the same device. */
function reusable(rec,id,now){return !!(rec&&rec.url&&rec.id===id&&(!rec.exp||Date.parse(rec.exp)-now>30*864e5));}
function linkOf(r,id){return qrBaseUrl()+'?qr=fire&mode=equipment&id='+encodeURIComponent(id)+'&token='+encodeURIComponent(r.token)+'&ptype='+encodeURIComponent(r.periodType||'month')+(r.period?'&period='+encodeURIComponent(r.period):'')+(r.expiresAt?'&exp='+encodeURIComponent(r.expiresAt):'');}
async function issue(item){
 const r=await SEC.gasPost({action:'qrIssue',tool:'fire',mode:'equipment',id:item.id,zone:'',factory:'',periodType:'month',period:'',dynamicPeriod:true,ttlDays:3650,operator:SEC.getCfg().operator||''});
 if(!r||!r.token)throw Error('No QR token');
 return {id:String(item.id),code:item.code,url:linkOf(r,item.id),exp:r.expiresAt||'',at:new Date().toISOString()};
}
function qrSrc(url){const q=qrcode(0,'M');q.addData(url);q.make();return q.createDataURL(6,24);}
function label(item,url){return '<div class="fqr-l"><img alt="QR '+esc(item.code)+'" src="'+qrSrc(url)+'"><div class="fqr-code">'+esc(item.code)+'</div><div class="fqr-sub">'+esc(fireTypeLabel(item.type,'zh'))+' · '+esc(fireTypeLabel(item.type,'en'))+'</div><div class="fqr-sub">'+esc(zoneName(item.zone,'zh'))+(item.loc?' · '+esc(item.loc):'')+'</div><div class="fqr-scan">掃描檢查 · Scan to check</div></div>'}
function a4Metrics(size,requested=0){size=[25,30,35,40,45,50,60].includes(+size)?+size:40;const h=size+21,maxCols=Math.floor(192/(size+7)),cols=Math.max(1,Math.min(maxCols,+requested||maxCols)),rows=Math.floor(279/(h+2));return {size,cols,rows,h,maxCols,perPage:cols*rows}}
const css='#fqrSheet{display:none}body.fqr-print #fqrSheet{display:block}body.fqr-print>*:not(#fqrSheet){display:none!important}'+
 '#fqrSheet{color:#0f172a;background:#fff;font:14px system-ui,sans-serif;min-height:100vh}#fqrSheet .fqr-pages{overflow-x:auto;padding:10px}#fqrSheet .fqr-grid{width:190mm;display:grid;grid-template-columns:repeat(var(--fqr-cols),minmax(0,1fr));grid-auto-rows:var(--fqr-h);gap:2mm;margin:0 auto 8mm}'+
 '#fqrSheet .fqr-l{box-sizing:border-box;border:1px dashed #64748b;padding:1mm 2mm;text-align:center;break-inside:avoid;color:#0f172a;background:#fff;overflow:hidden;display:flex;flex-direction:column;align-items:center}#fqrSheet img{flex:none;width:var(--fqr-size);height:var(--fqr-size);image-rendering:pixelated;background:#fff}'+
 '#fqrSheet .fqr-code{font-size:12pt;font-weight:900;line-height:1.05;overflow-wrap:anywhere;max-height:9mm;overflow:hidden}#fqrSheet .fqr-sub{font-size:7.5pt;line-height:1.05;max-height:5mm;overflow:hidden;overflow-wrap:anywhere;color:#334155}#fqrSheet .fqr-scan{font-size:7pt;line-height:1.05}'+
 '#fqrSheet .fqr-bar{position:sticky;top:0;z-index:2;display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px;background:#f8fafc}#fqrSheet .fqr-bar select{color:#0f172a;background:#fff}'+
 '@media print{body.fqr-print{margin:0!important;padding:0!important}#fqrSheet .fqr-bar{display:none!important}#fqrSheet .fqr-pages{padding:0;overflow:visible}#fqrSheet .fqr-grid{margin:0;break-after:page;page-break-after:always}#fqrSheet .fqr-grid:last-child{break-after:auto;page-break-after:auto}}'+
 '.fqr-dlg .fqr-types{display:flex;flex-wrap:wrap;gap:6px 12px}.fqr-dlg .fqr-types label{display:flex;gap:4px;align-items:center}.fqr-dlg .fqr-items{max-height:30vh;overflow:auto;border:1px solid #d1d5db}.fqr-dlg .fqr-items label{display:flex;gap:6px;align-items:center;padding:6px;border-bottom:1px solid #d1d5db}';
function addCss(){if(document.getElementById('fqrCss'))return;const s=document.createElement('style');s.id='fqrCss';s.textContent=css;document.head.append(s)}
function showSheet(rows){
 const html=rows.map(r=>label(r.item,r.url));addCss();let sh=document.getElementById('fqrSheet');if(sh)sh.remove();sh=document.createElement('div');sh.id='fqrSheet';
 const old=document.getElementById('fqrPageCss');if(old)old.remove();const paper=document.createElement('style');paper.id='fqrPageCss';paper.textContent='@page{size:A4 portrait;margin:10mm}';document.head.append(paper);
 sh.innerHTML='<div class="fqr-bar"><b data-n></b><label>'+esc(L('QR 尺寸（mm）','Size (mm)','ទំហំ QR (mm)'))+' <select data-size>'+[25,30,35,40,45,50,60].map(n=>'<option'+(n===40?' selected':'')+'>'+n+'</option>').join('')+'</select></label><label>'+esc(L('每列','Columns','ជួរឈរ'))+' <select data-cols><option value="0">'+esc(L('自動','Auto','ស្វ័យប្រវត្តិ'))+'</option>'+[1,2,3,4,5,6].map(n=>'<option>'+n+'</option>').join('')+'</select></label><button class="btn gray" type="button" data-x>'+esc(L('關閉','Close','បិទ'))+'</button><button class="btn" type="button" data-p>🖨 '+esc(L('列印','Print','បោះពុម្ព'))+'</button><small>'+esc(L('A4 直向・縮放 100%・沿虛線裁切；消防 QR 建議 35–50 mm','A4 portrait · actual size 100% · cut on dashed lines; 35–50 mm recommended','A4 · 100% · កាត់តាមបន្ទាត់'))+'</small></div><div class="fqr-pages"></div>';
 document.body.append(sh);document.body.classList.add('fqr-print');const size=sh.querySelector('[data-size]'),cols=sh.querySelector('[data-cols]'),pages=sh.querySelector('.fqr-pages');
 function paint(){const m=a4Metrics(size.value,cols.value);for(const o of cols.options)o.disabled=+o.value>m.maxCols;if(+cols.value>m.maxCols)cols.value='0';sh.style.setProperty('--fqr-cols',m.cols);sh.style.setProperty('--fqr-size',m.size+'mm');sh.style.setProperty('--fqr-h',m.h+'mm');let out='';for(let i=0;i<html.length;i+=m.perPage)out+='<section class="fqr-grid">'+html.slice(i,i+m.perPage).join('')+'</section>';pages.innerHTML=out;sh.querySelector('[data-n]').textContent=L('共 '+rows.length+' 張 · '+Math.ceil(rows.length/m.perPage)+' 頁','Labels '+rows.length+' · '+Math.ceil(rows.length/m.perPage)+' pages','ស្លាក '+rows.length)+' · '+m.cols+' × '+m.rows}
 size.onchange=paint;cols.onchange=paint;paint();
 sh.querySelector('[data-x]').onclick=()=>{document.body.classList.remove('fqr-print');sh.remove();paper.remove()};sh.querySelector('[data-p]').onclick=async()=>{const b=sh.querySelector('[data-p]');b.disabled=true;try{await Promise.all([...pages.querySelectorAll('img')].map(im=>im.decode?im.decode():Promise.resolve()));g.print()}catch(e){SEC.toast(e.message,'warn')}finally{b.disabled=false}};g.scrollTo(0,0)
}
/* Pure selection: devices of the chosen types and factory, sorted by code. */
function pick(items,types,factory){return items.filter(x=>types.includes(x.type||'other')&&(!factory||factoryOf(x)===factory)).sort(byCode);}
async function build(list,onStep){
 const m=store(),now=Date.now(),out=[];let made=0,reused=0;
 for(let i=0;i<list.length;i++){const it=list[i],id=String(it.id);onStep&&onStep(i+1,list.length,it.code);
  let rec=m[id];if(reusable(rec,id,now))reused++;else{rec=await issue(it);m[id]=rec;keep(m);made++;}
  out.push({item:it,url:rec.url});}
 return {rows:out,made,reused};
}
function open(){
 addCss();const items=live();if(!items.length){SEC.toast('⚠ '+L('設備清單尚未載入','Equipment list not loaded','បញ្ជីមិនទាន់ផ្ទុក'),'warn');return;}
 const kinds=[...new Set(items.map(x=>x.type||'other'))].sort((a,b)=>(a==='ext'?-2:a==='hose'?-1:0)-(b==='ext'?-2:b==='hose'?-1:0));
 const m=document.createElement('div');m.className='mask on fqr-dlg';m.style.zIndex=4000;
 m.innerHTML='<div class="modal" style="max-width:480px"><div class="mh"><b>🖨 '+esc(L('每台設備 QR 貼紙','QR sticker for every device','ស្លាក QR សម្រាប់ឧបករណ៍នីមួយៗ'))+'</b><button class="x" type="button">×</button></div><div class="mb">'+
  '<p class="hint">'+esc(L('貼在每台設備上。保安用手機掃描，就直接打開那一台：按正常／異常、拍照、上傳，不用選編號，也不會配錯。','Stick one on each device. A guard scans it with a phone and that device opens: tap Normal/Fault, take a photo, upload. No code to choose, no mismatch.','បិទលើឧបករណ៍នីមួយៗ។ ស្កេនដើម្បីបើកឧបករណ៍នោះ។'))+'</p>'+
  '<div class="f"><label>'+esc(L('設備種類','Device types','ប្រភេទ'))+'</label><div class="fqr-types">'+kinds.map(k=>'<label><input type="checkbox" value="'+esc(k)+'"'+' checked'+'> '+(TYPES[k]||TYPES.other).icon+' '+esc(fireTypeLabel(k))+' ('+items.filter(x=>(x.type||'other')===k).length+')</label>').join('')+'</div></div>'+
  '<div class="f" style="margin-top:8px"><label>'+esc(L('廠別','Factory','រោងចក្រ'))+'</label><select id="fqrFac"><option value="">'+esc(L('全部','All','ទាំងអស់'))+'</option><option value="a">'+esc(factoryName('a'))+'</option><option value="b">'+esc(factoryName('b'))+'</option><option value="common">'+esc(factoryName('common'))+'</option></select></div>'+
  '<div class="f" style="margin-top:8px"><label>'+esc(L('搜尋並勾選設備','Search and select devices','ស្វែងរកនិងជ្រើស'))+'</label><input type="search" id="fqrSearch" placeholder="'+esc(L('編號／位置','Code / location','លេខ / ទីតាំង'))+'" style="width:100%"><div class="row" style="margin:5px 0"><button type="button" class="btn sm gh" id="fqrAll">'+esc(L('全選符合','Select shown','ជ្រើសបង្ហាញ'))+'</button><button type="button" class="btn sm gh" id="fqrClear">'+esc(L('取消全選','Clear all','សម្អាត'))+'</button></div><div class="fqr-items" id="fqrItems"></div></div><p class="hint" id="fqrCount"></p><p class="hint" id="fqrMsg" role="status"></p></div>'+
  '<div class="mf"><button class="btn gray" type="button">'+esc(L('取消','Cancel','បោះបង់'))+'</button><button class="btn" type="button" id="fqrGo">'+esc(L('產生並預覽貼紙','Create & preview stickers','បង្កើត និងមើល'))+'</button></div></div>';
 document.body.append(m);let busy=false;
 const selected=new Set([...document.querySelectorAll('#tbList .fire-select:checked')].map(x=>String(x.value)));
 const shown=()=>{const q=m.querySelector('#fqrSearch').value.trim().toLowerCase();return pick(items,[...m.querySelectorAll('.fqr-types input:checked')].map(x=>x.value),m.querySelector('#fqrFac').value).filter(x=>[x.code,x.loc,fireTypeLabel(x.type),zoneName(x.zone)].join(' ').toLowerCase().includes(q))};
 const sel=()=>items.filter(x=>selected.has(String(x.id))).sort(byCode);
 function count(){const a=sel(),kept=store(),now=Date.now(),old=a.filter(x=>reusable(kept[String(x.id)],String(x.id),now)).length;m.querySelector('#fqrCount').textContent=L('已選 '+a.length+' 張 · 沿用 '+old+' 張 QR','Selected '+a.length+' · '+old+' reused QR','សរុប '+a.length);m.querySelector('#fqrGo').disabled=busy||!a.length}
 function paint(){const box=m.querySelector('#fqrItems');box.replaceChildren();for(const it of shown()){const row=document.createElement('label'),cb=document.createElement('input'),tx=document.createElement('span');cb.type='checkbox';cb.checked=selected.has(String(it.id));cb.onchange=()=>{cb.checked?selected.add(String(it.id)):selected.delete(String(it.id));count()};tx.textContent=it.code+' · '+fireTypeLabel(it.type)+(it.loc?' · '+it.loc:'');row.append(cb,tx);box.append(row)}count()}
 m.querySelectorAll('.fqr-types input,#fqrFac').forEach(x=>x.onchange=paint);m.querySelector('#fqrSearch').oninput=paint;m.querySelector('#fqrAll').onclick=()=>{for(const it of shown())selected.add(String(it.id));paint()};m.querySelector('#fqrClear').onclick=()=>{selected.clear();paint()};paint();
 const close=()=>{if(!busy)m.remove();};m.querySelector('.x').onclick=close;m.querySelector('.gray').onclick=close;
 m.querySelector('#fqrGo').onclick=async function(){if(busy)return;const list=sel();if(!list.length)return;busy=true;this.disabled=true;const msg=m.querySelector('#fqrMsg');
  try{const r=await build(list,(i,n,c)=>{msg.textContent=L('產生中 ','Creating ','កំពុងបង្កើត ')+i+' / '+n+' · '+c;});showSheet(r.rows);m.remove();
   SEC.toast('✅ '+L('貼紙 '+r.rows.length+' 張（新 '+r.made+'、沿用 '+r.reused+'）','Stickers '+r.rows.length+' (new '+r.made+', reused '+r.reused+')','ស្លាក '+r.rows.length),'ok',6000);}
  catch(e){msg.textContent='⚠ '+L('產生失敗，已完成的會保留，可再按一次繼續：','Failed; finished ones are kept, press again to continue: ','បរាជ័យ: ')+e.message;busy=false;this.disabled=false;}};
}
g.SECFireQrLabels={open,pick,build,reusable,linkOf,a4Metrics,version:'20261222.1'};
})(window);
