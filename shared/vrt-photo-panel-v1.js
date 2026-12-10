/* VRT 照片狀況面板 v1.0（2026-12-10，Paul：「資產、消防、採購、CCTV 都要列有照片幾個、沒有幾個，看下以前 PSJHR 的員工照作法」）
   跟 PSJHR 員工照片一樣：4 格（有照片 幾/幾、沒照片、照片總數、本月新增）＋有照片的直接看縮圖（點開）＋沒照片的列名字（點開可補照片）。
   用法：VRTPhotoPanel.render(box,{title:'🧯 消防設備照片',items:[{id,name,photos:[dataURL...],at:'2026-12-01'}],open:id=>…,L:(zh,en,km)=>…})
   只讀，不改資料。 */
(function(g){'use strict';if(g.VRTPhotoPanel)return;
var CSS='.vpp{border:1px solid rgba(148,163,184,.35);border-radius:14px;padding:12px;margin:10px 0;background:var(--card,rgba(255,255,255,.04))}'+
'.vpp h3{margin:0 0 8px;font-size:16px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.vpp-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}'+
'.vpp-k div{border-radius:12px;padding:8px 10px;background:rgba(148,163,184,.14)}.vpp-k b{display:block;font-size:22px;line-height:1.15}.vpp-k span{font-size:12px;opacity:.8}'+
'.vpp-k .r b{color:#C62828}.vpp-k .gd b{color:#2E7D32}.vpp-bar{height:8px;border-radius:6px;background:rgba(148,163,184,.25);overflow:hidden;margin:8px 0 0}.vpp-bar i{display:block;height:100%}'+
'.vpp-l{font-size:12px;opacity:.8;margin:10px 0 6px}.vpp-th{display:grid;grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:8px}'+
'.vpp-th button{border:1px solid rgba(148,163,184,.35);border-radius:10px;padding:4px;background:transparent;color:inherit;cursor:pointer;font-size:11px;line-height:1.25;text-align:center}'+
'.vpp-th img{width:100%;height:72px;object-fit:cover;border-radius:8px;display:block;margin-bottom:3px;background:#fff}'+
'.vpp-ch{display:flex;gap:6px;flex-wrap:wrap;max-height:150px;overflow:auto}.vpp-ch button{border:1px solid rgba(148,163,184,.4);border-radius:999px;padding:4px 10px;background:transparent;color:inherit;cursor:pointer;font-size:12px}'+
'.vpp-more{border:0;background:transparent;color:#1565C0;font-weight:700;cursor:pointer;padding:6px 0}'+
'@media(max-width:640px){.vpp-k{grid-template-columns:repeat(2,minmax(0,1fr))}.vpp-th{grid-template-columns:repeat(3,minmax(0,1fr))}}';
function css(){if(document.getElementById('vppCss'))return;var s=document.createElement('style');s.id='vppCss';s.textContent=CSS;document.head.appendChild(s)}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function src(p){if(!p)return'';if(typeof p==='string')return p;return p.thumb||p.data||p.url||p.src||''}
function render(box,o){if(!box)return;css();var L=o.L||function(z){return z};var items=(o.items||[]).filter(function(x){return x&&x.id!=null});
 var ph=function(i){return (i.photos||[]).map(src).filter(function(s){return /^(data:image|https?:|blob:|\.?\/)/.test(s)})};
 var has=items.filter(function(i){return ph(i).length}),miss=items.filter(function(i){return !ph(i).length});
 var tot=has.reduce(function(t,i){return t+ph(i).length},0),m0=new Date();var mon=m0.getFullYear()+'-'+String(m0.getMonth()+1).padStart(2,'0');
 var addM=has.filter(function(i){return String(i.at||'').slice(0,7)===mon}).length,p=items.length?Math.round(has.length*100/items.length):0;
 var max=o.max||12,showAll=box.__vppAll;
 has.sort(function(a,b){return String(b.at||'').localeCompare(String(a.at||''))});miss.sort(function(a,b){return String(a.id).localeCompare(String(b.id))});
 var th=function(i){return '<button data-vpp="'+esc(i.id)+'" title="'+esc(i.name||'')+'"><img loading="lazy" src="'+esc(ph(i)[0])+'" alt=""><b>'+esc(String(i.label||i.id).slice(0,18))+'</b>'+(i.label?'':'<br>'+esc(String(i.name||'').slice(0,22)))+'</button>'};
 var ch=function(i){return '<button data-vpp="'+esc(i.id)+'">'+(i.label?esc(String(i.label).slice(0,30)):esc(String(i.id))+(i.name?' '+esc(String(i.name).slice(0,24)):''))+'</button>'};
 box.innerHTML='<div class="vpp"><h3>'+esc(o.title||'📷')+'</h3><div class="vpp-k"><div class="'+(p>=80?'gd':'')+'"><b>'+has.length+' / '+items.length+'</b><span>'+esc(L('有照片','With photo','មានរូបថត'))+' '+p+'%</span></div>'+
  '<div class="'+(miss.length?'r':'gd')+'"><b>'+miss.length+'</b><span>'+esc(L('沒照片','No photo','គ្មានរូបថត'))+'</span></div><div><b>'+tot+'</b><span>'+esc(L('照片總數','Photos total','រូបថតសរុប'))+'</span></div>'+
  '<div><b>'+addM+'</b><span>'+esc(L('本月更新','Updated this month','ធ្វើបច្ចុប្បន្នភាពខែនេះ'))+'</span></div></div>'+
  '<div class="vpp-bar"><i style="width:'+p+'%;background:'+(p>=80?'#2E7D32':p>=40?'#F9A825':'#C62828')+'"></i></div>'+
  (has.length?'<p class="vpp-l">'+esc(L('有照片的（點開看）','With photo (tap to open)','មានរូបថត (ចុចបើក)'))+'：'+(showAll?has.length:Math.min(max,has.length))+' / '+has.length+'</p><div class="vpp-th">'+(showAll?has:has.slice(0,max)).map(th).join('')+'</div>'+(has.length>max?'<button class="vpp-more" data-vppall="1">'+esc(showAll?L('收起','Show less','បង្រួម'):L('看全部 ','Show all ','មើលទាំងអស់ ')+has.length)+'</button>':''):'')+
  (miss.length?'<p class="vpp-l">'+esc(L('沒照片的（點開可補照片）','No photo (tap to add one)','គ្មានរូបថត (ចុចដើម្បីបន្ថែម)'))+'：'+miss.length+'</p><div class="vpp-ch">'+miss.map(ch).join('')+'</div>':'<p class="vpp-l">✅ '+esc(L('全部都有照片','All have photos','ទាំងអស់មានរូបថត'))+'</p>')+'</div>';
 box.onclick=function(e){var a=e.target.closest('[data-vppall]');if(a){box.__vppAll=!box.__vppAll;render(box,o);return}var b=e.target.closest('[data-vpp]');if(b&&o.open)o.open(b.getAttribute('data-vpp'))};
}
g.VRTPhotoPanel={version:'1.0',render:render};
})(window);
