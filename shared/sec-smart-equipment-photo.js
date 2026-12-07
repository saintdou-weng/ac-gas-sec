/* SEC equipment photo capture: fire and CCTV only; reuse existing stores. */
(function(g){
'use strict';
if(g.SECSmartEquipmentPhoto)return;
const isFire=typeof TOOL!=='undefined'&&TOOL==='fire';if(!isFire&&TOOL!=='cctv')return;
const Lx=(z,e,k)=>isFire?L(z,e,k):t(z,e,k);
const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;return n;};
const norm=s=>String(s||'').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g,'');
const codeOf=x=>String(x.code||'').trim();
const active=()=>DB.filter(x=>x&&!x._deleted&&codeOf(x));
const label=x=>[codeOf(x),x.factory||'',x.zone||'',x.loc||x.name||''].filter(Boolean).join(' · ');
function match(items,texts,fire){
 const tokens=new Set();
 for(const v of texts||[]){
  const s=String(v||'').normalize('NFKC').toUpperCase();
  const re=fire?/\b[A-Z]{1,8}[\s_-]*\d{1,5}\b/g:/\b(?:CCTV[\s_-]*)?[AB][\s_-]*\d{1,4}\b/g;
  for(const m of s.matchAll(re)){let k=norm(m[0]);if(!fire)k=k.replace(/^CCTV/,'');tokens.add(k);}
  const direct=norm(s.replace(/\.[A-Z0-9]{2,5}$/,'').replace(/_(?:OLD)?\d+$/,''));
  if(direct)tokens.add(fire?direct:direct.replace(/^CCTV/,''));
 }
 return items.filter(x=>{let k=norm(codeOf(x));if(!fire)k=k.replace(/^CCTV/,'');return tokens.has(k);});
}
function planStandard(item,photos,old){let copy={...item,photos:(item.photos||[]).slice(),photoHist:(item.photoHist||[]).slice(),photoStage:{...(item.photoStage||{})}};let n=0;for(const src of photos)if(VRTPhotoStd.add(copy,src,{max:4,stage:'photo',old:!!old}))n++;return {copy,n};}
function inspectionPlan(current,photos,result,note){
 if(!['ok','fault'].includes(result))throw Error('Select the inspection result / 選擇巡檢結果');
 if(result==='fault'&&!String(note||'').trim())throw Error('Enter fault reason / 填寫異常原因');
 const all=[...new Set([...(current.photos||[]),...photos].filter(Boolean))];
 if(all.length>4)throw Error('Maximum 4 photos per device in this inspection; remove extras first / 每台每次最多4張');
 return {...current,r:result,n:String(note||''),photos:all};
}
const issues=[['標籤破損／模糊','Label damaged / unclear','ស្លាកខូច'],['壓力異常','Pressure issue','សម្ពាធមិនប្រក្រតី'],['插銷／封條問題','Pin / seal issue','បញ្ហាសោសុវត្ថិភាព'],['瓶身損傷／鏽蝕','Damage / corrosion','ខូច / ច្រេះ'],['有效日期問題','Expiry / service date','កាលបរិច្ឆេទផុតកំណត់'],['阻礙物／通道不清','Obstruction','មានឧបសគ្គ'],['設備缺失／故障','Missing / malfunction','បាត់ / ខូច'],['其他','Other','ផ្សេងៗ']];
let worker=null,loading=null,dlg=null;
function loadScript(url){return new Promise((res,rej)=>{const s=el('script');s.src=url;s.onload=res;s.onerror=()=>{s.remove();rej(Error('Recognition component unavailable'));};document.head.append(s);});}
async function recognize(blob){
 if(!g.Tesseract){if(!loading)loading=loadScript('https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.0/tesseract.min.js').catch(e=>{loading=null;throw e;});await loading;}
 if(!worker)worker=await Tesseract.createWorker('eng');
 const u=URL.createObjectURL(blob);
 try{const im=await new Promise((res,rej)=>{const x=new Image();x.onload=()=>res(x);x.onerror=rej;x.src=u;});const w=im.naturalWidth,h=im.naturalHeight,scale=Math.min(2,2000/Math.max(w,h));const c=el('canvas');c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));const ctx=c.getContext('2d');ctx.drawImage(im,0,0,c.width,c.height);
  let r=await worker.recognize(c);let out=[String(r.data.text||'')];if(isFire&&!match(active(),out,true).length){const top=Math.floor(c.height*.43),bottom=el('canvas');bottom.width=c.width;bottom.height=c.height-top;bottom.getContext('2d').drawImage(c,0,top,c.width,bottom.height,0,0,bottom.width,bottom.height);r=await worker.recognize(bottom);out.push(String(r.data.text||''));}return out;
 }finally{URL.revokeObjectURL(u);}
}
async function scannedPdf(file,log){
 if(!g.pdfjsLib)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
 pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';const doc=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise,out=[];
 try{for(let i=1;i<=Math.min(doc.numPages,30);i++){log('PDF '+i+'/'+doc.numPages);const p=await doc.getPage(i),vp=p.getViewport({scale:1.6}),c=el('canvas');c.width=vp.width;c.height=vp.height;await p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;const b=await new Promise(res=>c.toBlob(res,'image/jpeg',.9));if(b)out.push({blob:b,texts:[],src:file.name+' p'+i+' · full page / 整頁待確認',fullPage:true});c.width=c.height=1;}if(doc.numPages>30)log('Scanned PDF: first 30 pages only / 掃描PDF先處理前30頁');return out;}finally{await doc.destroy();}
}
function open(mode){
 if(dlg)return;const insp=mode==='inspection'&&isFire,items=active();if(!items.length){SEC.toast('⚠ '+Lx('設備清單尚未載入','Equipment list not loaded','បញ្ជីមិនទាន់ផ្ទុក'),'warn');return;}
 const d=dlg=el('dialog');d.className='sec-smart-photo';const urls=[],rows=[];let busy=false;
 const close=()=>{if(busy)return;d.close();};d.addEventListener('cancel',ev=>{if(busy)ev.preventDefault();});d.addEventListener('close',()=>{urls.forEach(u=>URL.revokeObjectURL(u));d.remove();dlg=null;if(worker){const w=worker;worker=null;w.terminate().catch(()=>{});}});
 const tr=(z,e,k)=>Lx(z,e,k);const btn=(txt,fn)=>{const b=el('button',txt);b.type='button';b.className='ssp-btn';b.onclick=fn;return b;};
 const header=el('div');header.className='ssp-head';header.append(el('strong',insp?tr('智慧巡檢拍照','Smart inspection capture','ថតត្រួតពិនិត្យ'):tr('設備標準照・智慧拍照','Smart standard photo capture','ថតរូបឧបករណ៍')),btn('✕',close));d.append(header);
 const body=el('div');body.className='ssp-body';d.append(body);
 const info=el('p',insp?tr('照片辨識編號，不自動判定安全。請核對實物、選結果及原因；最後使用原巡檢儲存。','Code recognition only. Confirm condition on site, then save in the original inspection form.','ផ្ទៀងផ្ទាត់លេខ និងលទ្ធផល មុនរក្សាទុក'):tr('可先選設備再直拍，或一次匯入多張，由編號、檔名、表格及照片文字配對。','Choose a device before shooting, or match a batch using codes, filenames and image text.','ជ្រើសឧបករណ៍ ឬនាំចូលរូបថត'));body.append(info);
 function selector(selected){const s=el('select');const blank=el('option',tr('自動辨識／手動選擇編號','Auto detect / choose code','ជ្រើសលេខ'));blank.value='';s.append(blank);for(const x of active().slice().sort((a,b)=>codeOf(a).localeCompare(codeOf(b),undefined,{numeric:true}))){const o=el('option',label(x));o.value=String(x.id);s.append(o);}s.value=selected||'';return s;}
 const controls=el('div');controls.className='ssp-controls';const pre=selector(''),prelabel=el('label',tr('先選設備（可留空）','Choose equipment first (optional)','ជ្រើសឧបករណ៍'));prelabel.append(pre);controls.append(prelabel);body.append(controls);
 const progress=el('p','');progress.setAttribute('role','status');body.append(progress);
 const list=el('div');list.className='ssp-list';body.append(list);
 function row(rec,preId,matched){
  const url=URL.createObjectURL(rec.blob);urls.push(url);const card=el('section');card.className='ssp-row';const image=el('img');image.src=url;image.loading='lazy';image.alt='Equipment photo';const link=el('a');link.href=url;link.target='_blank';link.rel='noopener';link.append(image);card.append(link);const details=el('div');details.className='ssp-details';card.append(details);details.append(el('strong',rec.src||'Photo'));const select=selector(rec.fullPage?'':preId||(matched.length===1?String(matched[0].id):''));
  details.append(el('small',rec.fullPage?tr('整頁影像，請人工確認後選擇','Full page image; manually verify and select','ផ្ទៀងផ្ទាត់ដោយដៃ'):preId?tr('已指定設備，請確認','Selected device; verify','ផ្ទៀងផ្ទាត់'):matched.length===1?tr('辨識候選：','Detected candidate: ','លេខ៖ ')+codeOf(matched[0]):matched.length>1?tr('多個候選，須手選','Multiple candidates; select manually','ជ្រើសដោយដៃ'):tr('未辨識，請手選設備','Not recognized; select manually','ជ្រើសដោយដៃ')));
  const filter=el('input');filter.placeholder=tr('搜尋編號／類別／位置','Search code / type / location','ស្វែងរកលេខ');filter.addEventListener('input',()=>{const v=filter.value.trim().toLowerCase(),selected=select.value;for(const opt of select.options){const x=active().find(z=>String(z.id)===opt.value);opt.hidden=!!v&&!!opt.value&&opt.value!==selected&&!((opt.textContent+' '+(x?.type||'')).toLowerCase().includes(v));}});details.append(filter,select);
  const checked=el('input');checked.type='checkbox';checked.checked=!!select.value;const yes=el('label',tr('確認使用此照片','Confirm this photo','បញ្ជាក់រូបថត'));yes.prepend(checked);details.append(yes);select.onchange=()=>{checked.checked=!!select.value;};
  let result=null,note=null,why=[];
  if(insp){result=el('select');for(const [v,z,e,k] of [['','待確認','Pending','រង់ចាំ'],['ok','正常','Normal','ធម្មតា'],['fault','異常','Fault','ខូច']]){const o=el('option',tr(z,e,k));o.value=v;result.append(o);}details.append(result);const group=el('div');group.className='ssp-reasons';for(const issue of issues){const c=el('input');c.type='checkbox';const lab=el('label',tr(...issue));lab.prepend(c);group.append(lab);why.push({c,issue});}details.append(group);note=el('textarea');note.rows=2;note.placeholder=tr('備註／改善措施（異常須原因）','Notes / corrective action (fault requires reason)','កំណត់ចំណាំ');details.append(note);}
  else{note=el('input');note.placeholder=tr('照片備註（選填）','Photo note (optional)','កំណត់ចំណាំ');details.append(note);}
  const entry={rec,select,checked,result,note,why,card,applied:false};rows.push(entry);details.append(btn(tr('移除此待匯入照片','Remove from batch','លុបរូប'),()=>{if(busy)return;rows.splice(rows.indexOf(entry),1);card.remove();}));list.append(card);
 }
 async function read(files,preId){
  if(busy)return;busy=true;setBusy(true);let errors=[],messages=[];const log=m=>{messages.push(String(m));progress.textContent=String(m);};let count=0;
  try{for(const f of files){try{let rs=[];const nm=f.name||'photo.jpg',P=g.VRTPhotoImport;
    if(/\.(xlsx|xlsm)$/i.test(nm))rs=await P.readXlsx(f,log);
    else if(/\.pdf$/i.test(nm)){rs=await P.readPdf(f,log);if(!rs.length)rs=await scannedPdf(f,log);}
    else if(/^image\//i.test(f.type)||/\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(nm))rs=[{blob:f,texts:[nm],src:nm}];
    else throw Error('Unsupported file / 不支援檔案');
    if(!rs.length)errors.push(nm+': no photos');
    for(const r of rs){log(tr('辨識照片 ','Matching photo ','កំពុងអាន ')+(count+1));let candidates=match(active(),(r.texts||[]).concat((r.cells||[]).map(c=>c.text)),isFire);
     const fileSelection=/\.(xlsx|xlsm|pdf)$/i.test(nm)?'':preId;
     if(!fileSelection&&candidates.length!==1){try{const words=await recognize(r.blob);candidates=match(active(),(r.texts||[]).concat((r.cells||[]).map(c=>c.text),words),isFire);}catch(e){errors.push(r.src+': OCR unavailable; select manually');}}
     const conflict=fileSelection&&candidates.length&&(!candidates.some(x=>String(x.id)===fileSelection)||candidates.length>1);row(r,conflict?'':fileSelection,conflict?[]:candidates);count++;}
   }catch(e){errors.push((f.name||'file')+': '+e.message);}}
  }finally{busy=false;setBusy(false);progress.textContent=tr('新增待確認 ','Photos ready ','រូបថត ')+count+(errors.length?' · '+errors.join(' / '):'')+(messages.some(m=>/first 30 pages/.test(m))?' · Scanned PDF first 30 pages only':'');}
 }
 const pick=(camera)=>{const i=el('input');i.type='file';i.accept=camera?'image/*':'image/*,.xlsx,.xlsm,.pdf';if(camera)i.setAttribute('capture','environment');else i.multiple=true;i.onchange=()=>read(Array.from(i.files||[]),pre.value);i.click();};
 const cam=btn('📷 '+tr('直接拍照','Take photo','ថតរូប'),()=>pick(true)),batch=btn('📂 '+tr('相簿／Excel／PDF（多選）','Photos / Excel / PDF (multiple)','ជ្រើសឯកសារ'),()=>pick(false));controls.append(cam,batch);
 const footer=el('div');footer.className='ssp-foot';const apply=btn(insp?tr('帶入巡檢表','Apply to inspection draft','បញ្ចូលការត្រួតពិនិត្យ'):tr('確認更新標準照','Confirm standard photos','រក្សាទុករូបថត'),async()=>{
  if(busy)return;const selected=rows.filter(r=>!r.applied&&r.checked.checked&&r.select.value);if(!selected.length){progress.textContent=tr('未選取照片','No selected photos','មិនបានជ្រើសរូបថត');return;}
  if(insp&&document.getElementById('fireHistEditBanner')&&!document.getElementById('fireHistEditBanner').hidden){progress.textContent=tr('目前正在編輯歷史巡檢，請先完成或取消','Finish or cancel historical inspection edit first','បញ្ចប់ការកែប្រែជាមុន');return;}
  busy=true;setBusy(true);try{const groups=new Map();for(const r of selected){const item=active().find(x=>String(x.id)===r.select.value);if(!item)throw Error('Device unavailable / 設備已不存在');const photo=await VRTPhotoStd.compress(r.rec.blob,760,.82);if(!groups.has(item.id))groups.set(item.id,{item,entries:[],photos:[],notes:[]});const g=groups.get(item.id);g.entries.push(r);g.photos.push(photo);g.notes.push(String(r.note.value||'').trim());}
   if(insp){const date=document.getElementById('cDate').value;if(!date)throw Error('Choose inspection date / 請選巡檢日期');const map={};for(const h of HIST.filter(x=>x&&!x._deleted&&x.date===date))for(const x of (h.items||[]))if(x.id||x.code)map[x.id||x.code]=x;const plans=[];for(const g of groups.values()){const rs=[...new Set(g.entries.map(r=>r.result.value))];if(rs.length!==1||!rs[0])throw Error(codeOf(g.item)+': select consistent result / 請選一致的巡檢結果');const reason=g.entries.flatMap(r=>r.why.filter(x=>x.c.checked).map(x=>tr(...x.issue)));const current=INSP[g.item.id]||map[g.item.id]||map[g.item.code]||{};const note=[...(rs[0]==='fault'?[current.n||current.note||'']:[]),...reason,...g.notes].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join('；');plans.push([g.item.id,inspectionPlan(current,g.photos,rs[0],note)]);}
    for(const [id,v] of plans)INSP[id]=v;renderInsp();for(const r of selected){r.applied=true;r.card.remove();}progress.textContent=tr('已帶入巡檢草稿，請關閉後按原「儲存巡檢結果」','Applied to draft. Close and tap original Save inspection.','ចុចរក្សាទុកការត្រួតពិនិត្យ');}
   else{const plans=[];let n=0;for(const g of groups.values()){const p=planStandard(g.item,g.photos,false);if(p.n){const notes={...(g.item.photoNotes||{})};g.photos.forEach((src,i)=>{if(g.notes[i])notes[VRTPhotoStd.key(src)]=g.notes[i];});p.copy.photoNotes=notes;p.copy.updatedAt=new Date().toISOString();}n+=p.n;plans.push({item:g.item,p});}
    const before=plans.map(({item})=>({item,old:{...item}}));try{for(const {item,p} of plans)if(p.n)Object.assign(item,p.copy);if(n){await save();}}catch(e){for(const {item,old} of before){for(const k of Object.keys(item))if(!(k in old))delete item[k];Object.assign(item,old);}throw e;}
    if(n){SEC.scheduleAutoCloudSync(TOOL,'smart-equipment-photo',String(n));try{renderAll();}catch(e){console.warn('photo saved; refresh failed',e);}}
    for(const r of selected){r.applied=true;r.card.remove();}progress.textContent=tr('已本機儲存新照 ','New photos saved locally ','រូបថ្មី ')+n+' / '+tr('重複略過 ','Duplicates skipped ','ស្ទួន ')+(selected.length-n)+' · '+tr('雲端同步依原狀態列確認','Check existing sync status for cloud confirmation','ពិនិត្យសមកាលកម្ម');}
  }catch(e){progress.textContent='⚠ '+e.message;}finally{busy=false;setBusy(false);}
 });footer.append(btn(tr('關閉','Close','បិទ'),close),apply);d.append(footer);
 function setBusy(v){cam.disabled=batch.disabled=apply.disabled=pre.disabled=v;for(const r of rows){r.select.disabled=r.checked.disabled=r.note.disabled=v;if(r.result)r.result.disabled=v;r.why.forEach(x=>x.c.disabled=v);}}
 document.body.append(d);d.showModal();
}
const css=el('style');css.textContent='.sec-smart-photo{position:fixed;inset:0;margin:auto;width:min(96vw,820px);max-height:92dvh;border:1px solid #64748b;border-radius:15px;padding:0;background:#f8fafc;color:#0f172a;overflow:auto;z-index:20000}.sec-smart-photo::backdrop{background:#0f172a99}.ssp-head,.ssp-foot{position:sticky;display:flex;justify-content:space-between;gap:8px;align-items:center;background:#f8fafc;padding:12px;z-index:2}.ssp-head{top:0;border-bottom:1px solid #94a3b8}.ssp-foot{bottom:0;border-top:1px solid #94a3b8}.ssp-body{padding:12px;display:grid;gap:10px}.ssp-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:end}.ssp-controls label{flex:1 1 100%}.ssp-btn,.sec-smart-photo select,.sec-smart-photo input:not([type=checkbox]),.sec-smart-photo textarea{border:1px solid #64748b;border-radius:8px;background:#fff;color:#0f172a;padding:9px;max-width:100%;box-sizing:border-box}.ssp-btn{font-weight:700;cursor:pointer;min-height:40px}.ssp-btn:disabled{opacity:.5}.ssp-list{display:grid;gap:10px}.ssp-row{display:grid;grid-template-columns:minmax(75px,112px) minmax(0,1fr);gap:10px;padding:10px;border:1px solid #94a3b8;border-radius:10px}.ssp-row img{width:100%;max-height:160px;object-fit:contain;border-radius:6px}.ssp-details{display:grid;gap:8px;min-width:0;overflow-wrap:anywhere}.ssp-details select,.ssp-details input:not([type=checkbox]),.ssp-details textarea,.ssp-controls select{width:100%}.ssp-reasons{display:grid;gap:5px}.ssp-reasons label,.ssp-details label{display:flex;gap:6px;align-items:center}.ssp-details small{color:#475569}.sec-smart-launch{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.sec-smart-photo p{overflow-wrap:anywhere}';document.head.append(css);
function mount(id,mode){const page=document.getElementById(id);if(!page||page.querySelector('.sec-smart-launch'))return;const row=el('div');row.className='sec-smart-launch';const b=el('button','📷 '+(mode==='inspection'?Lx('智慧巡檢拍照','Smart inspection photo','ថតត្រួតពិនិត្យ'):Lx('智慧拍照／批量匯入','Smart photo / batch import','ថតរូប / នាំចូល')));b.className='btn';b.type='button';b.setAttribute('data-zh',mode==='inspection'?'📷 智慧巡檢拍照':'📷 智慧拍照／批量匯入');b.setAttribute('data-en',mode==='inspection'?'📷 Smart inspection photo':'📷 Smart photo / batch import');b.setAttribute('data-km',mode==='inspection'?'📷 ថតត្រួតពិនិត្យ':'📷 ថតរូប / នាំចូល');b.onclick=()=>open(mode);row.append(b);page.prepend(row);}
mount('p-list','standard');if(isFire)mount('p-insp','inspection');
g.SECSmartEquipmentPhoto={open,match,inspectionPlan,planStandard,version:'20261207.1'};
})(window);