(function(){
'use strict';
const S=window.SEC,L=(...v)=>S.L(...v),title=()=>L('發電機供電紀錄','Generator power log','កំណត់ត្រាម៉ាស៊ីនភ្លើង');
let page;
document.getElementById('hdr').innerHTML=S.headerHtml('⚡',title(),'PSJ SECURITY');
S.bindHeader('passes',{onUpload:()=>page?.upload(),onDownload:()=>page?.download()});
for(const id of ['btnHub','btnReport']){
  const b=document.getElementById(id);if(b)b.style.display='none';
  document.querySelectorAll('[data-proxy="'+id+'"]').forEach(e=>{e.style.display='none';});
}
window.onLangChange=()=>{
  document.title=title()+' | PSJ Security';
  const heading=document.querySelector('.hdr-t1');if(heading)heading.textContent=title();
  window.dispatchEvent(new Event('sec-access-language'));page?.render();
};
S.dataReady().then(()=>{
  const q=new URLSearchParams(location.search);
  if(!window.GAUsage)throw Error(L('發電機登記元件未載入','Generator component failed to load'));
  page=GAUsage.mount(document.getElementById('useRoot'),{
    tabs:['gen'],tab:'gen',security:true,operatingLog:true,
    date:window.VRTLogScan?.date(q.get('date'))||'',period:['day','week','month','year'].includes(q.get('period'))?q.get('period'):'day'
  });
  window.onLangChange();S.markPageReady();
}).catch(S.bootError);
})();
