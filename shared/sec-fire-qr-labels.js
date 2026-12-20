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
function qrSrc(url){const q=qrcode(0,'M');q.addData(url);q.make();return q.createDataURL(6,0);}
function label(item,url){
 const t=TYPES[item.type]||TYPES.other;
 return '<div class="fqr-l"><div class="fqr-top" style="background:'+esc(t.color||'#dc2626')+'">'+t.icon+' <b>'+esc(item.code)+'</b></div>'+
  '<img alt="QR '+esc(item.code)+'" src="'+qrSrc(url)+'">'+
  '<div class="fqr-code">'+esc(item.code)+'</div>'+
  '<div class="fqr-sub">'+esc(fireTypeLabel(item.type,'zh'))+' · '+esc(fireTypeLabel(item.type,'en'))+'</div>'+
  '<div class="fqr-sub">'+esc(zoneName(item.zone,'zh'))+(item.loc?' · '+esc(item.loc):'')+'</div>'+
  '<div class="fqr-scan">掃描檢查 · Scan to check · ស្កេនដើម្បីពិនិត្យ</div></div>';
}
const css='#fqrSheet{display:none}body.fqr-print #fqrSheet{display:block}body.fqr-print>*:not(#fqrSheet){display:none!important}'+
 '#fqrSheet .fqr-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}#fqrSheet .fqr-l{border:1.5px dashed #64748b;border-radius:3mm;padding:2.5mm;text-align:center;break-inside:avoid;page-break-inside:avoid;color:#0f172a;background:#fff;font-family:system-ui,sans-serif}'+
 '#fqrSheet .fqr-top{color:#fff;border-radius:2mm;padding:1mm;font-size:13pt}#fqrSheet img{width:42mm;height:42mm;image-rendering:pixelated;margin:2mm auto 1mm;display:block}'+
 '#fqrSheet .fqr-code{font-size:26pt;font-weight:900;letter-spacing:1px;line-height:1.1}#fqrSheet .fqr-sub{font-size:8pt;color:#334155}#fqrSheet .fqr-scan{font-size:7.5pt;margin-top:1mm;color:#0f172a}'+
 '#fqrSheet .fqr-bar{position:sticky;top:0;display:flex;gap:8px;justify-content:flex-end;padding:8px;background:#f8fafc}@media print{#fqrSheet .fqr-bar{display:none}@page{size:A4;margin:8mm}}'+
 '.fqr-dlg .fqr-types{display:flex;flex-wrap:wrap;gap:6px 12px}.fqr-dlg .fqr-types label{display:flex;gap:4px;align-items:center}';
function addCss(){if(document.getElementById('fqrCss'))return;const s=document.createElement('style');s.id='fqrCss';s.textContent=css;document.head.append(s);}
function showSheet(rows){
 addCss();let sh=document.getElementById('fqrSheet');if(sh)sh.remove();sh=document.createElement('div');sh.id='fqrSheet';
 sh.innerHTML='<div class="fqr-bar"><button class="btn gray" type="button" data-x>'+esc(L('關閉','Close','បិទ'))+'</button><button class="btn" type="button" data-p>🖨 '+esc(L('列印','Print','បោះពុម្ព'))+'</button></div><div class="fqr-grid">'+rows.map(r=>label(r.item,r.url)).join('')+'</div>';
 document.body.append(sh);document.body.classList.add('fqr-print');
 const close=()=>{document.body.classList.remove('fqr-print');sh.remove();};
 sh.querySelector('[data-x]').onclick=close;sh.querySelector('[data-p]').onclick=()=>g.print();g.scrollTo(0,0);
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
 const items=live();if(!items.length){SEC.toast('⚠ '+L('設備清單尚未載入','Equipment list not loaded','បញ្ជីមិនទាន់ផ្ទុក'),'warn');return;}
 const kinds=[...new Set(items.map(x=>x.type||'other'))].sort((a,b)=>(a==='ext'?-2:a==='hose'?-1:0)-(b==='ext'?-2:b==='hose'?-1:0));
 const m=document.createElement('div');m.className='mask on fqr-dlg';m.style.zIndex=4000;
 m.innerHTML='<div class="modal" style="max-width:480px"><div class="mh"><b>🖨 '+esc(L('每台設備 QR 貼紙','QR sticker for every device','ស្លាក QR សម្រាប់ឧបករណ៍នីមួយៗ'))+'</b><button class="x" type="button">×</button></div><div class="mb">'+
  '<p class="hint">'+esc(L('貼在每台設備上。保安用手機掃描，就直接打開那一台：按正常／異常、拍照、上傳，不用選編號，也不會配錯。','Stick one on each device. A guard scans it with a phone and that device opens: tap Normal/Fault, take a photo, upload. No code to choose, no mismatch.','បិទលើឧបករណ៍នីមួយៗ។ ស្កេនដើម្បីបើកឧបករណ៍នោះ។'))+'</p>'+
  '<div class="f"><label>'+esc(L('設備種類','Device types','ប្រភេទ'))+'</label><div class="fqr-types">'+kinds.map(k=>'<label><input type="checkbox" value="'+esc(k)+'"'+(['ext','hose'].includes(k)?' checked':'')+'> '+(TYPES[k]||TYPES.other).icon+' '+esc(fireTypeLabel(k))+' ('+items.filter(x=>(x.type||'other')===k).length+')</label>').join('')+'</div></div>'+
  '<div class="f" style="margin-top:8px"><label>'+esc(L('廠別','Factory','រោងចក្រ'))+'</label><select id="fqrFac"><option value="">'+esc(L('全部','All','ទាំងអស់'))+'</option><option value="a">'+esc(factoryName('a'))+'</option><option value="b">'+esc(factoryName('b'))+'</option><option value="common">'+esc(factoryName('common'))+'</option></select></div>'+
  '<p class="hint" id="fqrCount"></p><p class="hint" id="fqrMsg" role="status"></p></div>'+
  '<div class="mf"><button class="btn gray" type="button">'+esc(L('取消','Cancel','បោះបង់'))+'</button><button class="btn" type="button" id="fqrGo">'+esc(L('產生並預覽貼紙','Create & preview stickers','បង្កើត និងមើល'))+'</button></div></div>';
 document.body.append(m);let busy=false;
 const sel=()=>pick(items,[...m.querySelectorAll('.fqr-types input:checked')].map(x=>x.value),m.querySelector('#fqrFac').value);
 const count=()=>{const s=sel(),kept=store(),now=Date.now(),old=s.filter(x=>reusable(kept[String(x.id)],String(x.id),now)).length;m.querySelector('#fqrCount').textContent=L('共 '+s.length+' 張（A4 每頁 12 張）','Total '+s.length+' stickers (12 per A4 page)','សរុប '+s.length)+(old?L('，其中 '+old+' 張沿用之前的 QR',' · '+old+' reuse earlier QR',''):'');};
 m.querySelectorAll('.fqr-types input,#fqrFac').forEach(x=>x.onchange=count);count();
 const close=()=>{if(!busy)m.remove();};m.querySelector('.x').onclick=close;m.querySelector('.gray').onclick=close;
 m.querySelector('#fqrGo').onclick=async function(){if(busy)return;const list=sel();if(!list.length)return;busy=true;this.disabled=true;const msg=m.querySelector('#fqrMsg');
  try{const r=await build(list,(i,n,c)=>{msg.textContent=L('產生中 ','Creating ','កំពុងបង្កើត ')+i+' / '+n+' · '+c;});m.remove();showSheet(r.rows);
   SEC.toast('✅ '+L('貼紙 '+r.rows.length+' 張（新 '+r.made+'、沿用 '+r.reused+'）','Stickers '+r.rows.length+' (new '+r.made+', reused '+r.reused+')','ស្លាក '+r.rows.length),'ok',6000);}
  catch(e){msg.textContent='⚠ '+L('產生失敗，已完成的會保留，可再按一次繼續：','Failed; finished ones are kept, press again to continue: ','បរាជ័យ: ')+e.message;busy=false;this.disabled=false;}};
}
g.SECFireQrLabels={open,pick,build,reusable,linkOf,version:'20261220.1'};
})(window);
