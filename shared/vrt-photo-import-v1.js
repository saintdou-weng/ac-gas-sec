/* VRT 照片對照表匯入 v1.0（2026-11-14）
   Paul 11/14：同事把「瑕疵對照表／零件示意圖」做成 Excel、JPG 或 PDF（一列＝編號＋照片＋名稱），要能直接匯入，
   每一列的照片自動放到對應物品的 ⭐ 標準照（或本月異常）。
   ・Excel：直接讀檔案裡的圖片＋同一列的文字（不用另外裝程式；支援浮動圖片與「放在儲存格內」的圖片）。
   ・PDF：每頁畫出來 → 找表格線切出每一列 → 文字直接讀 PDF 的文字層（掃描檔才用 OCR）。
   ・JPG／PNG：找表格線切出每一列的照片 → 名稱用 OCR（Tesseract，第一次會下載，之後有快取）。
   匯入前一定先列出「每一列 → 對到哪個物品」給人確認，可改、可不勾；同一張照片不會重複存。
   v1.1（Paul 11/17，Picture_fabric.xlsx）：照片跨兩列時以「照片中心落在哪一列」為準（不再把下一列的料號混進來）；
   看表頭分欄：料號／名稱（中英柬）／儲位 RACK／類別，料號完全一樣就直接對到；不在清單的料號＝新料號；
   核對表改成可打字搜尋（不用在幾百個選項裡找）；顯示「已有幾張標準照 → 新的當封面、舊的留歷史」。 */
(function(g){
'use strict';
if(g.VRTPhotoImport)return;
const E=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CDN={pdf:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',pdfw:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',ocr:'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.0/tesseract.min.js'};
/* v1.9.1：信件讀取改用同資料夾的 vrt-mail-parse-v1.js（沒有智慧匯入的平台也能讀 .msg/.eml） */
const BASE=(function(){try{const c=document.currentScript;return c&&c.src?c.src.replace(/[^\/?#]*([?#].*)?$/,''):'./'}catch(_){return './'}})();
const loaded={};function script(u){return loaded[u]||(loaded[u]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=u;s.onload=res;s.onerror=()=>{delete loaded[u];rej(new Error('下載元件失敗（要連網）：'+u.split('/').pop()))};document.head.appendChild(s)}))}

/* ── ZIP（xlsx）：瀏覽器內建解壓，不用外掛 ── */
async function unzip(buf){const dv=new DataView(buf);let eo=-1;for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-70000);i--){if(dv.getUint32(i,true)===0x06054b50){eo=i;break}}if(eo<0)throw new Error('不是 xlsx 檔');
  const n=dv.getUint16(eo+10,true);let p=dv.getUint32(eo+16,true);const F={};const td=new TextDecoder();
  for(let k=0;k<n;k++){if(dv.getUint32(p,true)!==0x02014b50)break;const m=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);F[td.decode(new Uint8Array(buf,p+46,nl))]={m,cs,lo};p+=46+nl+el+cl}
  const get=async name=>{const f=F[name];if(!f)return null;const a=dv.getUint16(f.lo+26,true),b=dv.getUint16(f.lo+28,true);const d=new Uint8Array(buf,f.lo+30+a+b,f.cs);if(f.m===0)return d.slice();const out=await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();return new Uint8Array(out)};
  return {names:Object.keys(F),get,text:async n=>{const u=await get(n);return u?td.decode(u):''}}}
/* v1.8：Excel 裡的 EMF 圖（瀏覽器打不開）多半包著一張點陣圖（EMR_STRETCHDIBITS／STRETCHBLT），拿出來轉成 BMP／JPEG／PNG */
function emfBitmap(u8){try{const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);let i=0,best=null;
  while(i+8<=u8.length){const t=dv.getUint32(i,true),sz=dv.getUint32(i+4,true);if(sz<8||i+sz>u8.length)break;
    let off=-1;if(t===81)off=48;else if(t===77)off=84;else if(t===80)off=48;/* STRETCHDIBITS / STRETCHBLT / SETDIBITSTODEVICE：offBmi 的位置 */
    if(off>0&&i+off+16<=i+sz){const oB=dv.getUint32(i+off,true),cB=dv.getUint32(i+off+4,true),oX=dv.getUint32(i+off+8,true),cX=dv.getUint32(i+off+12,true);
      if(cB>=40&&cX>0&&i+oB+cB<=u8.length&&i+oX+cX<=u8.length&&(!best||cX>best.cX))best={oB:i+oB,cB,oX:i+oX,cX}}
    i+=sz}
  if(!best)return null;const comp=dv.getUint32(best.oB+16,true),bits=u8.subarray(best.oX,best.oX+best.cX);
  if(comp===4)return {bytes:bits.slice(),mime:'image/jpeg'};if(comp===5)return {bytes:bits.slice(),mime:'image/png'};
  const total=14+best.cB+best.cX,out=new Uint8Array(total),o=new DataView(out.buffer);out[0]=66;out[1]=77;o.setUint32(2,total,true);o.setUint32(10,14+best.cB,true);
  out.set(u8.subarray(best.oB,best.oB+best.cB),14);out.set(bits,14+best.cB);return {bytes:out,mime:'image/bmp'}}catch(e){return null}}
const xml=s=>new DOMParser().parseFromString(s||'<x/>','application/xml');
const byLocal=(node,name)=>[...node.getElementsByTagNameNS('*',name)];
const resolve=(base,t)=>{if(t.startsWith('/'))return t.slice(1);const p=base.split('/');p.pop();t.split('/').forEach(s=>{if(s==='..')p.pop();else if(s!=='.')p.push(s)});return p.join('/')};
const relsOf=async(z,path)=>{const p=path.split('/'),f=p.pop();const doc=xml(await z.text(p.concat(['_rels',f+'.rels']).join('/')));const o={};byLocal(doc,'Relationship').forEach(r=>o[r.getAttribute('Id')]={t:resolve(path,r.getAttribute('Target')),type:r.getAttribute('Type')||''});return o};
const rAttr=el=>{for(const a of el.attributes)if(/(^|:)(embed|id)$/.test(a.name)&&/^rId/.test(a.value))return a.value;return ''};
const colNum=ref=>{const m=String(ref).match(/^([A-Z]+)(\d+)/);if(!m)return [0,0];let c=0;for(const ch of m[1])c=c*26+ch.charCodeAt(0)-64;return [c-1,+m[2]-1]};
const mimeOf=n=>/\.png$/i.test(n)?'image/png':/\.gif$/i.test(n)?'image/gif':/\.(jpe?g)$/i.test(n)?'image/jpeg':/\.bmp$/i.test(n)?'image/bmp':/\.webp$/i.test(n)?'image/webp':'';
async function readXlsx(file,log){const z=await unzip(await file.arrayBuffer());const out=[];
  const ss=[];const sdoc=xml(await z.text('xl/sharedStrings.xml'));byLocal(sdoc,'si').forEach(si=>ss.push(byLocal(si,'t').map(t=>t.textContent).join('')));
  const wb=xml(await z.text('xl/workbook.xml')),wrel=await relsOf(z,'xl/workbook.xml');
  /* 放在儲存格內的圖片（Excel 新功能）：vm → richValue → rel → media */
  let rvRel=[],rv=[];try{const rr=await relsOf(z,'xl/richData/richValueRel.xml');rvRel=byLocal(xml(await z.text('xl/richData/richValueRel.xml')),'rel').map(r=>(rr[rAttr(r)]||{}).t);rv=byLocal(xml(await z.text('xl/richData/rdrichvalue.xml')),'rv').map(x=>{const v=byLocal(x,'v')[0];return v?+v.textContent:-1})}catch(_){}
  for(const sh of byLocal(wb,'sheet')){const rel=wrel[rAttr(sh)];if(!rel)continue;const path=rel.t,doc=xml(await z.text(path));const rows=new Map();const inCell=[];
    byLocal(doc,'c').forEach(c=>{const [col,row]=colNum(c.getAttribute('r'));const t=c.getAttribute('t');let v='';if(t==='s'){const x=byLocal(c,'v')[0];v=x?ss[+x.textContent]||'':''}else if(t==='inlineStr'){v=byLocal(c,'t').map(x=>x.textContent).join('')}else{const x=byLocal(c,'v')[0];v=x?x.textContent:''}
      const vm=c.getAttribute('vm');if(vm&&rv.length){const ri=rv[+vm-1];const media=rvRel[ri];if(media)inCell.push({media,row,col});v=''}
      if(String(v).trim()){if(!rows.has(row))rows.set(row,[]);rows.get(row).push([col,String(v).trim()])}});
    /* 合併儲存格：每一格都當成有左上角的字 */
    byLocal(doc,'mergeCell').forEach(m=>{const [a,b]=String(m.getAttribute('ref')||'').split(':');if(!b)return;const [c0,r0]=colNum(a),[c1,r1]=colNum(b);const v=((rows.get(r0)||[]).find(x=>x[0]===c0)||[])[1];if(!v)return;
      for(let r=r0;r<=r1;r++){if(r===r0)continue;if(!rows.has(r))rows.set(r,[]);const L=rows.get(r);if(!L.some(x=>x[0]===c0))L.push([c0,v])}});
    /* 列高（算照片中心在哪一列）：EMU，1pt=12700 */
    const fmt=byLocal(doc,'sheetFormatPr')[0];const defH=(fmt&&+fmt.getAttribute('defaultRowHeight'))||15;const RH=new Map(),HID=new Set();
    byLocal(doc,'row').forEach(r=>{const i=+r.getAttribute('r')-1;const h=r.getAttribute('ht');if(h)RH.set(i,+h);if(r.getAttribute('hidden')==='1')HID.add(i)});
    const rowH=r=>HID.has(r)?0:(RH.has(r)?RH.get(r):defH)*12700;const yOf=(r,off)=>{let y=0;for(let k=0;k<r;k++)y+=rowH(k);return y+(+off||0)};
    const rowAt=y=>{let acc=0;for(let k=0;k<100000;k++){const h=rowH(k);if(h&&y<acc+h)return k;acc+=h}return 0};
    /* 表頭：第一張照片上面、最近一列有 2 格以上字、而且像表頭的 */
    const PHOTO_COL=/(picture|photo|image|圖片|照片|示意|រូបភាព)/i;
    const HEADRE=/(code|no\.?|item|style|machine|\bid\b|feature|highlight|編號|料號|編碼|名稱|name|picture|photo|image|圖|照片|description|desc|type|類|category|location|rack|位置|儲位|fabric|part|defect|瑕疵|រូប|កូដ|ឈ្មោះ|ប្រភេទ|ទីតាំង)/i;
    const textRows=(r0,r1,skipCol)=>{const a=[];for(let r=r0;r<=r1;r++)(rows.get(r)||[]).filter(x=>x[0]!==skipCol).sort((x,y)=>x[0]-y[0]).forEach(x=>a.push(x[1]));return a};
    const cellsOf=(r,skipCol)=>(rows.get(r)||[]).filter(x=>x[0]!==skipCol).sort((x,y)=>x[0]-y[0]);
    let imgs=[];const srel=await relsOf(z,path);
    for(const id of Object.keys(srel)){if(!/drawing$/.test(srel[id].type))continue;const dpath=srel[id].t,ddoc=xml(await z.text(dpath)),drel=await relsOf(z,dpath);
      [...byLocal(ddoc,'twoCellAnchor'),...byLocal(ddoc,'oneCellAnchor')].forEach(a=>{const fr=byLocal(a,'from')[0],to=byLocal(a,'to')[0];/* v1.8（11/29 款式照片表 151 款只讀到 118）：群組裡有好幾張照片時每張都要 */const blips=byLocal(a,'blip');if(!fr||!blips.length)return;blips.forEach(blip=>{const rid=rAttr(blip);const m=drel[rid];if(!m)return;
        const num=(el,n)=>{const x=el&&byLocal(el,n)[0];return x?+x.textContent:null};const r0=num(fr,'row'),c0=num(fr,'col');const y0=yOf(r0,num(fr,'rowOff'));
        let y1=y0;if(to)y1=yOf(num(to,'row'),num(to,'rowOff'));else{const ext=byLocal(a,'ext')[0];y1=y0+(ext?+ext.getAttribute('cy')||0:0)}
        const r=y1>y0?rowAt((y0+y1)/2):r0;imgs.push({media:m.t,row:r,row2:r,col:c0})})})}
    inCell.forEach(x=>imgs.push({media:x.media,row:x.row,row2:x.row,col:x.col}));
    let firstImg=imgs.length?Math.min(...imgs.map(x=>x.row)):0;let head=null,headRow=-1;
    /* v1.5 表頭：前 25 列裡最像表頭的一列（照片欄＋2 格以上像欄名）；表頭上面的圖（公司 logo）不算 */
    {let best=-1,bs=1;for(let r=0;r<25;r++){const c=cellsOf(r,-1);if(c.length<2)continue;const sc=c.filter(x=>HEADRE.test(x[1])).length+(c.some(x=>PHOTO_COL.test(x[1]))?2:0);if(sc>bs&&imgs.some(x=>x.row>r)){bs=sc;best=r}}
      if(best>=0&&bs>=3){headRow=best;imgs=imgs.filter(x=>x.row>best);firstImg=headRow+1}}
    if(headRow<0&&imgs.length<2&&!inCell.length)continue;/* 只有一張圖又找不到照片欄＝公司 logo，這張表不是照片表 */
    for(let r=firstImg-1;r>=0&&r>=firstImg-15;r--){if(headRow>=0&&r!==headRow)continue;const c=cellsOf(r,-1);if(c.length>=2&&c.filter(x=>HEADRE.test(x[1])).length>=1){head=new Map(c.map(x=>[x[0],x[1]]));/* v1.4 兩列表頭（英文一列、中文一列）合在一起 */const p=r>0?cellsOf(r-1,-1):[];if(p.length>=2&&p.filter(x=>HEADRE.test(x[1])).length>=1&&p.every(x=>String(x[1]).length<=40)&&p.filter(x=>head.has(x[0])).length>=p.length*.6)p.forEach(x=>head.set(x[0],x[1]+(head.has(x[0])?'\n'+head.get(x[0]):'')));break}}
    for(const im of imgs.sort((a,b)=>a.row-b.row)){let bytes=await z.get(im.media);if(!bytes)continue;let mime=mimeOf(im.media);if(!mime&&/\.emf$/i.test(im.media)){const e=emfBitmap(bytes);if(e){bytes=e.bytes;mime=e.mime}}if(!mime){log('略過（不支援的圖檔格式）'+im.media);continue}
      /* v1.7（11/29 機台表第 1 列少了編號）：照片蓋到旁邊的編號欄時，只略過表頭寫「照片」的那一欄，不再略過照片左上角所在的欄 */
      const pcol=head?([...head.entries()].find(e=>PHOTO_COL.test(e[1]))||[im.col])[0]:im.col;
      const texts=textRows(im.row,im.row2,pcol);const cells=cellsOf(im.row,pcol).map(x=>({col:x[0],text:x[1],head:head?head.get(x[0])||'':''}));
      out.push({blob:new Blob([bytes],{type:mime}),texts,cells,head:head?[...head.values()].join(' | '):'',src:file.name+' · '+sh.getAttribute('name')+' 第 '+(im.row+1)+' 列'})}}
  if(!out.length)log(file.name+'：沒有找到圖片（請確認照片是貼在 Excel 裡，不是連結）');return out}

/* ── 圖片表格：找表格線 → 每一列切出照片 ── */
function gridCut(canvas){const W=canvas.width,H=canvas.height,ctx=canvas.getContext('2d',{willReadFrequently:true}),d=ctx.getImageData(0,0,W,H).data;const L=(x,y)=>{const i=(y*W+x)*4;return d[i]*.299+d[i+1]*.587+d[i+2]*.114};
  const step=Math.max(1,Math.floor(W/600));
  const rowDark=[];for(let y=0;y<H;y++){let n=0,t=0;for(let x=0;x<W;x+=step){t++;if(L(x,y)<95)n++}rowDark.push(n/t)}
  const bands=(arr,th,minGap)=>{const seps=[];let s=-1;arr.forEach((v,i)=>{if(v>=th){if(s<0)s=i}else if(s>=0){seps.push([s,i-1]);s=-1}});if(s>=0)seps.push([s,arr.length-1]);const cells=[];for(let k=0;k<seps.length-1;k++){const a=seps[k][1]+1,b=seps[k+1][0]-1;if(b-a>=minGap)cells.push([a,b])}return cells};
  const rows=bands(rowDark,.7,Math.max(24,H*.03));if(rows.length<2)return null;
  const y0=rows[0][0],y1=rows[rows.length-1][1];const colDark=[];for(let x=0;x<W;x++){let n=0,t=0;for(let y=y0;y<=y1;y+=step){t++;if(L(x,y)<95)n++}colDark.push(n/t)}
  let cols=bands(colDark,.6,Math.max(20,W*.04));if(!cols.length)cols=[[0,W-1]];
  /* 照片欄＝中間色調比例最高的那一欄 */
  const busy=(x0,x1,ya,yb)=>{let n=0,t=0;const ix=Math.max(2,Math.floor((x1-x0)*.06)),iy=Math.max(2,Math.floor((yb-ya)*.08));for(let y=ya+iy;y<=yb-iy;y+=step)for(let x=x0+ix;x<=x1-ix;x+=step){t++;const v=L(x,y);if(v>35&&v<215)n++}return t?n/t:0};
  const score=cols.map(c=>rows.reduce((s,r)=>s+busy(c[0],c[1],r[0],r[1]),0)/rows.length);const pc=score.indexOf(Math.max(...score));
  const navy=(x0,x1,ya,yb)=>{let n=0,t=0;for(let y=ya;y<=yb;y+=step*2)for(let x=x0;x<=x1;x+=step*2){const i=(y*W+x)*4;t++;if(d[i+2]>d[i]+35&&L(x,y)<120)n++}return t?n/t:0};
  const mean=(x0,x1,ya,yb)=>{let s2=0,t=0;for(let y=ya;y<=yb;y+=step*2)for(let x=x0;x<=x1;x+=step*2){s2+=L(x,y);t++}return t?s2/t:255};
  return rows.map(r=>({y0:r[0],y1:r[1],photo:cols[pc],busy:busy(cols[pc][0],cols[pc][1],r[0],r[1]),lum:mean(cols[pc][0],cols[pc][1],r[0],r[1]),nv:navy(cols[pc][0],cols[pc][1],r[0],r[1]),texts:cols.filter((_,i)=>i!==pc)})).filter(r=>r.busy>.12&&r.lum>75&&r.nv<.3)}/* 深色標題列（白字藍底）不是照片 */
function crop(canvas,x0,y0,x1,y1,pad){const c=document.createElement('canvas');const p=pad||0;c.width=Math.max(1,x1-x0-2*p);c.height=Math.max(1,y1-y0-2*p);c.getContext('2d').drawImage(canvas,x0+p,y0+p,c.width,c.height,0,0,c.width,c.height);return c}
const toBlob=c=>new Promise(r=>c.toBlob(r,'image/jpeg',.92));
let ocrWorker=null;
async function ocr(canvas,log){try{await script(CDN.ocr);if(!ocrWorker){log('⏳ 第一次用文字辨識，下載中（約 10 MB，之後有快取）…');ocrWorker=await g.Tesseract.createWorker('eng')}const big=document.createElement('canvas');big.width=canvas.width*2;big.height=canvas.height*2;big.getContext('2d').drawImage(canvas,0,0,big.width,big.height);const r=await ocrWorker.recognize(big);return String(r.data.text||'').replace(/\s+/g,' ').trim()}catch(e){log('⚠️ 文字辨識不能用：'+(e.message||e)+'（名稱請在下表自己選）');return ''}}
async function rowsFromCanvas(canvas,src,log,textAt){const g2=gridCut(canvas);if(!g2||!g2.length){return [{blob:await toBlob(canvas),texts:[],src:src+'（整張，找不到表格線）'}]}
  const out=[];for(const r of g2){const pc=crop(canvas,r.photo[0],r.y0,r.photo[1],r.y1,3);const texts=[];
    for(const tc of r.texts){let t=textAt?textAt(tc[0],r.y0,tc[1],r.y1):'';if(!t)t=await ocr(crop(canvas,tc[0],r.y0,tc[1],r.y1,2),log);if(t)texts.push(t)}
    out.push({blob:await toBlob(pc),texts,src:src+' 第 '+(out.length+1)+' 列'})}log(src+'：切出 '+out.length+' 列');return out}
/* v1.9（Paul 11/29 照片標準給所有分頁）：Word（.docx）照片表——表格每一列＝照片＋編號＋名稱；沒有表格就用照片前後段落的文字 */
async function readDocx(file,log){const z=await unzip(await file.arrayBuffer());const out=[];const rel=await relsOf(z,'word/document.xml');const doc=xml(await z.text('word/document.xml'));
  const txt=n=>byLocal(n,'t').map(t=>t.textContent).join('').replace(/\s+/g,' ').trim();
  const pics=n=>byLocal(n,'blip').map(b=>(rel[rAttr(b)]||{}).t).filter(Boolean).concat(byLocal(n,'imagedata').map(b=>{for(const a of b.attributes)if(/(^|:)id$/.test(a.name))return (rel[a.value]||{}).t;return ''}).filter(Boolean));
  const push=async(media,texts,cells,head,src)=>{let bytes=await z.get(media);if(!bytes)return;let mime=mimeOf(media);if(!mime&&/\.emf$/i.test(media)){const e=emfBitmap(bytes);if(e){bytes=e.bytes;mime=e.mime}}if(!mime){log('略過（不支援的圖檔格式）'+media);return}out.push({blob:new Blob([bytes],{type:mime}),texts,cells,head,src})};
  const tables=byLocal(doc,'tbl');let n=0;
  for(const tb of tables){const trs=byLocal(tb,'tr').filter(tr=>tr.parentNode===tb);let head=null;
    for(const tr of trs){const tcs=byLocal(tr,'tc').filter(tc=>tc.parentNode===tr);const cellT=tcs.map(txt),ps=pics(tr);
      if(!ps.length){if(!head&&cellT.filter(Boolean).length>=2)head=cellT;continue}
      const cells=cellT.map((t,i)=>({col:i,text:t,head:head?head[i]||'':''})).filter(c=>c.text);
      for(const m of ps)await push(m,cells.map(c=>c.text),cells,head?head.join(' | '):'',file.name+' 第 '+(++n)+' 張')}}
  if(!out.length){const paras=byLocal(doc,'p');let prev='';for(const p of paras){const t=txt(p),ps=pics(p);if(ps.length){const texts=[prev,t].filter(Boolean);for(const m of ps)await push(m,texts,texts.map((x,i)=>({col:i,text:x,head:''})),'',file.name+' 第 '+(++n)+' 張');prev=''}else if(t)prev=t}}
  log(file.name+'：讀到 '+out.length+' 張照片');return out}
/* zip／Outlook 信件（.msg／.eml）先拆開，裡面的 Excel／PDF／Word／照片再一個一個讀 */
async function expandFiles(files,log,depth){depth=depth||0;const out=[];
  for(const f of files){const nm=f.name||'';
    try{if(/\.zip$/i.test(nm)&&depth<2){const z=await unzip(await f.arrayBuffer());const inner=[];for(const n of z.names){if(/\/$/.test(n)||/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)/i.test(n))continue;const u=await z.get(n);if(u&&u.length)inner.push(new File([u],n.split('/').pop(),{type:mimeOf(n)||''}))}log(nm+'：解開 '+inner.length+' 個檔');out.push(...await expandFiles(inner,log,depth+1));continue}
      if(/\.(msg|eml)$/i.test(nm)&&depth<2){let SI=g.VRTSmartImport&&g.VRTSmartImport.parseMsg?g.VRTSmartImport:g.VRTMailParse;if(!SI){try{await script(BASE+'vrt-mail-parse-v1.js');SI=g.VRTMailParse}catch(_){}}if(!SI||!SI.parseMsg){log('⚠️ '+nm+'：信件讀取元件載入失敗，請把附件另存後再匯入');continue}
        const u8=new Uint8Array(await f.arrayBuffer());let m;if(/\.msg$/i.test(nm)){if(!g.XLSX)await script('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');m=SI.parseMsg(g.XLSX,u8)}else m=SI.parseEml(u8);
        const inner=(m.attachments||[]).filter(a=>a.data&&a.data.length>3000||!a.inline).map(a=>new File([a.data],a.name,{type:a.mime||mimeOf(a.name)||''}));log(nm+'：信件附件 '+inner.length+' 個');out.push(...await expandFiles(inner,log,depth+1));continue}}
    catch(e){log('⚠️ '+nm+'：'+(e.message||e));continue}
    out.push(f)}
  return out}
async function readImage(file,log){const u=URL.createObjectURL(file);try{const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('圖片讀不到'));i.src=u});const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);return rowsFromCanvas(c,file.name,log)}finally{setTimeout(()=>URL.revokeObjectURL(u),3000)}}
/* v1.7（Paul 11/29：照片太模糊）PDF 用 3.5 倍畫，切出來的照片接近檔案裡原圖的解析度（之前 2 倍只有原圖 6 成大） */
const PDF_SCALE=3.5;
async function readPdf(file,log){await script(CDN.pdf);const lib=g.pdfjsLib;lib.GlobalWorkerOptions.workerSrc=CDN.pdfw;const pdf=await lib.getDocument({data:await file.arrayBuffer()}).promise;const out=[];
  const NP=Math.min(pdf.numPages,150);if(pdf.numPages>150)log('PDF 有 '+pdf.numPages+' 頁，這次先讀前 150 頁');for(let p=1;p<=NP;p++){if(p%5===1)log('⏳ 讀 PDF 第 '+p+'／'+NP+' 頁…');const page=await pdf.getPage(p);const vp1=page.getViewport({scale:1}),pre=await imageBoxes(lib,page,vp1,vp1.width,vp1.height,.5),SC=pre.length?PDF_SCALE:2,K=SC/2;const vp=page.getViewport({scale:SC});const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await page.render({canvasContext:x,viewport:vp}).promise;
    const tc=await page.getTextContent();const items=tc.items.map(it=>{const [a,b]=vp.convertToViewportPoint(it.transform[4],it.transform[5]);return {x:a,y:b,s:it.str}}).filter(i=>i.s.trim());
    const textAt=items.length?(x0,y0,x1,y1)=>items.filter(i=>i.x>=x0-2&&i.x<=x1&&i.y>=y0&&i.y<=y1+4).sort((a,b)=>a.y-b.y||a.x-b.x).map(i=>i.s).join(' ').replace(/\s+/g,' ').trim():null;
    /* v1.6（Paul 11/20 布倉 Picture fabric1.pdf，54 頁）：PDF 裡的照片直接找位置（不靠表格線），同一列左邊的文字＝編號＋名稱；空白頁、跨頁的照片邊角略過 */
    const boxes=await imageBoxes(lib,page,vp,c.width,c.height,K);
    if(boxes.length){let n=0;for(const bx of boxes){const cy0=bx.y0,cy1=bx.y1;const row=items.filter(i=>i.x<bx.x0-2*K&&i.y>=cy0-4*K&&i.y<=cy1+8*K).sort((a,b)=>a.x-b.x||a.y-b.y);if(!row.length)continue;
        const cols=[];row.forEach(i=>{const last=cols[cols.length-1];if(last&&i.x-last.x1<30*K&&Math.abs(i.y-last.y)<14*K){last.s+=' '+i.s;last.x1=i.x+i.s.length*7*K}else cols.push({x:i.x,x1:i.x+i.s.length*7*K,y:i.y,s:i.s})});
        out.push({blob:await toBlob(crop(c,bx.x0,bx.y0,bx.x1,bx.y1,Math.round(2*K))),texts:cols.map(x=>x.s.replace(/\s+/g,' ').trim()).filter(Boolean),src:file.name+' p'+p+' 第 '+(++n)+' 張'})}
      continue}
    if(!items.length)continue;/* 沒有文字也沒有照片＝空白頁或跨頁的邊角 */
    (await rowsFromCanvas(c,file.name+' p'+p,log,textAt)).forEach(r=>out.push(r))}return out}
async function imageBoxes(lib,page,vp,W,H,K){K=K||1;try{const ops=await page.getOperatorList();const O=lib.OPS;let ctm=[1,0,0,1,0,0];const st=[];const out=[];
    const mul=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
    const IMG=new Set([O.paintImageXObject,O.paintInlineImageXObject,O.paintJpegXObject,O.paintImageXObjectRepeat].filter(x=>x!=null));
    for(let i=0;i<ops.fnArray.length;i++){const fn=ops.fnArray[i],a=ops.argsArray[i];
      if(fn===O.save)st.push(ctm.slice());else if(fn===O.restore)ctm=st.pop()||ctm;else if(fn===O.transform)ctm=mul(ctm,a);
      else if(fn===O.paintFormXObjectBegin&&a&&a[0])st.push(ctm.slice()),ctm=mul(ctm,a[0]);else if(fn===O.paintFormXObjectEnd)ctm=st.pop()||ctm;
      else if(IMG.has(fn)){const m=mul(vp.transform,ctm);const xs=[m[4],m[0]+m[4],m[2]+m[4],m[0]+m[2]+m[4]],ys=[m[5],m[1]+m[5],m[3]+m[5],m[1]+m[3]+m[5]];
        const b={x0:Math.max(0,Math.floor(Math.min(...xs))),x1:Math.min(W,Math.ceil(Math.max(...xs))),y0:Math.max(0,Math.floor(Math.min(...ys))),y1:Math.min(H,Math.ceil(Math.max(...ys)))};
        if(b.x1-b.x0>=60*K&&b.y1-b.y0>=60*K)out.push(b)}}
    /* 重疊的同一張只留一次 */return out.filter((b,i)=>!out.some((o,j)=>j<i&&Math.abs(o.x0-b.x0)<6*K&&Math.abs(o.y0-b.y0)<6*K)).sort((a,b)=>a.y0-b.y0)}catch(e){return []}}

/* ── 名稱對物品（編號一樣最優先，再比英文字、中文字）── */
const words=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9㐀-鿿]+/g,' ').split(' ').filter(w=>w.length>1||/[㐀-鿿]/.test(w));
const cjk=s=>{const a=String(s||'').replace(/[^㐀-鿿]/g,'');const o=new Set();for(let i=0;i<a.length-1;i++)o.add(a.slice(i,i+2));return o};
/* v1.1 看表頭分欄：序號／料號／名稱（中英柬分開）／儲位／類別；沒有表頭就看字的樣子（像 TCF0001 這種＝料號） */
const CODE_RE=/^(?:[A-Z]{1,6}[-_ ]?\d{2,}[A-Z0-9\-\/.]*|(?=[A-Z0-9\-_\/.]*[A-Z])\d[A-Z0-9\-_\/.]{2,24})$/i;/* v1.4 也收數字開頭的款號（6095KC、7303BLK） */
const ROLE=[['seq',/^\s*(no\.?|#|序[號号]?|項次|ល\.?រ)\s*$/i],['photo',/(picture|photo|image|圖片|照片|រូប)/i],['loc',/(rack|location|位置|儲位|庫位|\bbin\b|shelf|ទីតាំង)/i],
  ['name',/(\btype\b|\bname\b|description|品名|名稱|名称|品項|種類|类型|類型|ប្រភេទ|ឈ្មោះ)/i],
  ['mid',/(machine\s*id|設備編號|機台編號|លេខម៉ាស៊ីន)/i],
  ['skip',/(brand|品牌|ម៉ាក|\btime\b|ម៉ោង|\bsize\b|尺寸|ទំហំ|balance|received|issued|已收到|\bqty\b|quantity|數量|数量|returned|repeat|operator|technician|employee|員工|员工|line\s*#|សមតុល្យ)/i],
  ['note',/(highlight|feature|特徵|標記|remark|備註|评论|\bnote)/i],
  ['code',/(code|編號|料號|編碼|款號|item\s*no|part\s*no|style\s*(#|no)|machine\s*id|asset|\bid\b|article|art\.?\s*no|កូដ)/i],['cat',/(category|類別|分類)/i]];
/* v1.4 照片檔名就是編號（TCF0001.jpg、OL-0212_2.jpg、6095KC.png）→ 直接放到那個編號；手機相機檔名（IMG_2026…）不算 */
const CAM=/^(img|dsc|dscn|pxl|mvimg|screenshot|photo|image|whatsapp|vid|telegram|signal|line_|wechat|mmexport|\d{8})/i;
function codeOfName(name){const stem=String(name||'').replace(/\.[^.]+$/,'').replace(/\s*\(\d+\)$/,'').replace(/[_](\d{1,2})$/,'').replace(/\s+/g,'').trim();if(!stem||CAM.test(stem)||/\d{6,}/.test(stem))return '';return CODE_RE.test(stem)?stem:''}
const roleOf=h=>{const first=String(h||'').split(/\n/)[0];for(const [k,re] of ROLE)if(re.test(first)||re.test(h))return k;return h?'name':''};
const script3=t=>/[\u1780-\u17FF]/.test(t)?'km':/[\u3400-\u9fff]/.test(t)?'zh':'en';
function parseRow(texts,cells){texts=texts||[];const all=texts.join(' | ');
  const out={no:'',code:'',mid:'',name:'',loc:'',cat:'',note:'',zh:'',en:'',km:'',all};
  const C=(cells&&cells.length)?cells:texts.map((t,i)=>({col:i,text:t,head:''}));const names=[];
  C.forEach(c=>{const t=String(c.text||'').replace(/[ \t\u00a0]+/g,' ').replace(/ *\n */g,'\n').trim();if(!t)return;let role=c.head?roleOf(c.head):'';
    if(!role||role==='name'){if(!out.code&&CODE_RE.test(t.replace(/\n.*/s,''))&&!/^\d+$/.test(t))role='code';else if(!out.no&&/^\d{1,3}$/.test(t))role='seq';else if(!c.head&&/^(RACK|NO RACK|BIN|SHELF)\b/i.test(t))role='loc';else role='name'}
    if(role==='skip')return;if(role==='mid'){if(!out.mid)out.mid=t;return}if(role==='seq'){if(!out.no)out.no=t.replace(/\D/g,'')}else if(role==='code'){if(!out.code)out.code=t;else names.push(t)}else if(role==='loc')out.loc=out.loc?out.loc+', '+t:t;else if(role==='cat')out.cat=out.cat?out.cat+' / '+t:t;else if(role==='note')out.note=(out.note?out.note+' ':'')+t.replace(/\n/g,' ').replace(/^[•·\-\s]+/,'');else if(role!=='photo')names.push(t)});
  /* 一格裡中英柬換行寫在一起的，拆開 */
  const parts=[];names.forEach(t=>String(t).split(/\s*\n\s*/).forEach(x=>x&&parts.push(x)));
  /* v1.5 同一行裡柬文＋英文＋中文寫在一起（សំបុកម្ជុល Single Needle Rotary Hook 单针旋梭）→ 依文字分成三段；純數字／時間／是否 不算名稱 */
  const seg=t=>{const o=[];let cur='',k='';for(const ch of t){const c=/[\u1780-\u17FF\u19E0-\u19FF]/.test(ch)?'km':/[\u3400-\u9fff\uF900-\uFAFF]/.test(ch)?'zh':/[A-Za-z]/.test(ch)?'en':'';if(c&&k&&c!==k&&cur.trim()){o.push([k,cur]);cur=''}if(c)k=c;cur+=ch}if(cur.trim())o.push([k||'en',cur]);return o.map(([k,v])=>[k,v.replace(/^[\s,，、;；:：\-\/]+|[\s,，、;；:：\-\/]+$/g,'').replace(/[\u200b]/g,'')]).filter(x=>x[1])};
  parts.filter(t=>!/^[\d\s.,:\/\-%]*(am|pm)?$/i.test(t)&&!/^(yes|no|y|n|是|否|បាទ|ទេ)$/i.test(t)).forEach(t=>{let sg=seg(t);if(!/[\u1780-\u17FF]/.test(t)&&!sg.some(([k,v])=>k==='en'&&v.split(/\s+/).length>=2))sg=[[script3(t),t]];sg.forEach(([k,v])=>{if(/^[\d\s.]+$/.test(v))return;out[k]=out[k]?out[k]+' / '+v:v})});
  out.name=[out.en,out.zh,out.km].filter(Boolean).join(' · ')||out.cat||'';return out}
const GENERIC=new Set(['STITCH','STITCHES','SEAM','NEEDLE','NEEDLES','FOR','THE','AND','OR','OF','PART','PARTS','SEWING','MACHINE','SINGLE','DOUBLE','DEFECT','FROM','WITH']);
const ck=v=>String(v==null?'':v).toUpperCase().replace(/[^A-Z0-9]/g,'');
const ckz=v=>ck(v).replace(/(\D|^)0+(\d)/g,'$1$2');/* 2026-11-26 編號號碼一樣就算：OL-0008＝OL-8 */
function score(row,it){let s=0,dist=0;if(row.code){const c=ck(row.code);if(c&&(ck(it.key)===c||ck(it.code)===c||ck(it.title)===c))return 99;const cz=ckz(row.code);if(cz&&/\d/.test(cz)&&(ckz(it.key)===cz||ckz(it.code)===cz||ckz(it.title)===cz))return 98;}
  if(row.no&&it.code&&String(it.code).trim()===row.no)s+=3;
  /* v1.5 柬文名稱完全一樣再加分（Needle Plate 有兩種，只差柬文） */if(row.km){const ka=String(row.km).split(' / ')[0].replace(/[\s\u200b]/g,''),kb=(String(it.name||'')+' '+(it.alt||'')+' '+(it.key||'')).replace(/\u200b/g,'').match(/[\u1780-\u17FF]+/g)||[];if(ka&&kb.includes(ka)){s+=3;dist++}}const A=new Set(words(row.name)),B=words(it.name+' '+(it.alt||'')+' '+it.key);let hit=0;const AA=[...A],has=w=>A.has(w)||(w.length>=4&&AA.some(x=>x.length>=4&&(x.startsWith(w)||w.startsWith(x))));new Set(B).forEach(w=>{if(has(w)){hit++;if(!GENERIC.has(w))dist++}});s+=hit/Math.max(1,Math.min(A.size,new Set(B).size||1))*2;
  const ca=cjk(row.name),cb=cjk(it.name+' '+(it.alt||''));if(ca.size&&cb.size){let h=0;ca.forEach(x=>{if(cb.has(x))h++});s+=h/Math.min(ca.size,cb.size)*2;if(h)dist++}return dist||s>=3?s:0}
const guessHead=t=>{const s=String(t).toUpperCase();/* 順序有意義：瑕疵 → 零件／針 → 機台 → 輔料 → 布料 → 款式 */
  if(/DEFECT|瑕疵/.test(s))return 'defect';if(/SPARE|PART|零件/.test(s))return 'parts';if(/NEEDLE|機針/.test(s))return 'needle';if(/MACHINE|設備|機台/.test(s))return 'machine';
  if(/TRIM|ACCESSOR|輔料|副料/.test(s))return 'accessory';if(/FABRIC|布料|ក្រណាត់/.test(s))return 'fabric';if(/STYLE|款式|款號/.test(s))return 'style';return ''};
const guessDomain=t=>{const s=String(t).toUpperCase();if(/STITCH|SEAM|PUCKER|TRIM|RAW EDGE|LABEL|STAIN|HOLE|SHADE|瑕疵|跳針|漏針/.test(s))return 'defect';if(/NEEDLE\b|機針|縫紉機針/.test(s)&&!/PLATE|針板/.test(s))return 'needle';if(/HOOK|FEED DOG|PLATE|KNIFE|BLADE|LOOPER|SPRING|旋梭|送布牙|針板|刀/.test(s))return 'parts';if(/FABRIC|TWILL|JERSEY|布/.test(s))return 'fabric';return ''};

/* ── 畫面 ── */
function open(opt){opt=opt||{};const P=g.VRTPhotos;if(!P)return;const DOMS=P.DOMAINS;let dom=opt.domain||'defect',rows=[],items=[],slot='ref';
  const el=document.createElement('div');el.className='vp-lib';el.style.zIndex=9997;document.body.appendChild(el);
  el.innerHTML=`<div class="vp-lib-box"><div class="vp-lib-hd"><span style="font-size:20px">📥</span><b>匯入照片對照表 Import photo chart</b><button class="vp-btn ghost" data-a="x">✕</button></div><div class="vp-lib-body"><div class="vp" id="piBody"></div></div></div>`;
  el.addEventListener('click',e=>{if(e.target===el||e.target.closest('[data-a=x]'))el.remove()});const B=el.querySelector('#piBody');let logs=[];const log=m=>{logs.push(m);const l=B.querySelector('#piLog');if(l)l.innerHTML=logs.slice(-6).map(E).join('<br>')};
  const loadItems=async()=>{items=[];try{let up=null;try{up=g.parent&&g.parent!==g?g.parent.VRTPhotoItems:null}catch(_){}const own=g.VRTPhotoItems;const src=opt.items||(own&&own.full?own:null)||(up&&up.full?up:null)||own||up;/* 入口頁裡的子頁面用入口頁的清單 */items=src?await src(dom)||[]:[]}catch(_){items=[]}};
  function best(r){let b=null,bs=0;items.forEach(it=>{const s=score(r,it);if(s>bs){bs=s;b=it}});return bs>=1.2?b:null}
  function paint(){const dsel=DOMS.map(d=>`<option value="${d[0]}" ${d[0]===dom?'selected':''}>${d[1]} ${E(d[2])}</option>`).join('');
    B.innerHTML=`<div class="vp-sec"><div class="vp-h"><b>1️⃣ 選檔案</b><span class="vp-n">Excel／PDF／Word／JPG／PNG／ZIP／Outlook 信件，一列＝編號＋照片＋名稱（像瑕疵對照表、零件示意圖）</span></div>
      <div class="vp-h"><label class="vp-btn">📂 選檔案 Choose files<input type="file" multiple accept=".xlsx,.xlsm,.pdf,.docx,.zip,.msg,.eml,image/*" id="piFile"></label>
       <span>放到：</span><select class="vp-in" id="piDom">${dsel}</select>
       <select class="vp-in" id="piSlot"><option value="ref" ${slot==='ref'?'selected':''}>⭐ 標準照 Standard</option><option value="month" ${slot==='month'?'selected':''}>⚠️ 本月異常 This month</option></select></div>
      <div class="vp-st busy" id="piLog" style="${logs.length?'':'display:none'}">${logs.slice(-6).map(E).join('<br>')}</div></div>
     ${rows.length?`<div class="vp-sec"><div class="vp-h"><b>2️⃣ 核對：每一列對到哪個${E((DOMS.find(d=>d[0]===dom)||[])[2]||'')}</b><span class="vp-n">${rows.filter(r=>r.on&&(r.match||r.newName)).length}／${rows.length} 列會匯入 · 綠＝自動對到，黃＝新的名稱，紅＝還沒有名稱（不會匯入）</span><span class="vp-sp"></span><button class="vp-btn" id="piGo">✅ 匯入 ${rows.filter(r=>r.on&&(r.match||r.newName)).length} 張</button></div>
      <datalist id="piList">${items.map(it=>`<option value="${E(it.key)}">${E(it.name&&it.name!==it.key?it.name:'')}</option>`).join('')}</datalist>
      <style>@media (max-width:640px){.pi-t tr{display:grid;grid-template-columns:30px 100px 1fr}.pi-t tr>td:last-child{grid-column:1/-1;padding-left:36px!important}.pi-t tr.pi-h{display:none}}</style><div style="overflow-x:auto"><table class="pi-t" style="border-collapse:collapse;width:100%;font-size:12px"><tr class="pi-h" style="color:var(--vp-mut);font-size:11px;text-align:left"><th></th><th>照片 Photo</th><th>Excel 這一列 Row in file</th><th>放到哪個${E((DOMS.find(d=>d[0]===dom)||[])[2]||'')} → Item</th></tr>${rows.map((r,i)=>{const key=r.match?r.match.key:(r.newName||'');const ps=key&&P.summary?P.summary(dom,key):null;
        return `<tr style="border-top:1px solid var(--vp-line);background:${!r.on?'transparent':r.match?'rgba(16,185,129,.08)':r.newName?'rgba(245,158,11,.10)':'rgba(239,68,68,.10)'}">
        <td style="padding:6px"><input type="checkbox" data-on="${i}" ${r.on?'checked':''}></td><td style="padding:6px"><img src="${r.url}" style="width:96px;height:72px;object-fit:cover;border-radius:8px;display:block"></td>
        <td style="padding:6px;min-width:180px">${r.p.code?`<b style="font-size:13px">${E(r.p.code)}</b> `:''}${r.p.no?`<b>#${E(r.p.no)}</b> `:''}<span>${E(r.p.en||'')}</span>${r.p.zh?`<div>${E(r.p.zh)}</div>`:''}${r.p.km?`<div style="color:var(--vp-mut)">${E(r.p.km)}</div>`:''}${!r.p.code&&!r.p.name?'<i>（沒讀到文字）</i>':''}
         ${r.p.cat?`<div style="font-size:11px">🏷️ ${E(r.p.cat)}</div>`:''}${r.p.note?`<div style="font-size:11px;color:var(--vp-mut)">🔎 ${E(r.p.note.slice(0,120))}</div>`:''}${r.p.loc?`<div style="font-size:11px">📍 ${E(r.p.loc)}</div>`:''}<div style="color:var(--vp-mut);font-size:10.5px">${E(r.src)}</div></td>
        <td style="padding:6px;min-width:220px"><input class="vp-in" list="piList" data-k="${i}" value="${E(key)}" placeholder="打料號或名稱 Type code / name" style="width:100%;max-width:280px">
         <div style="font-size:11px;margin-top:3px">${r.match?`✅ 對到 ${E(r.match.name&&r.match.name!==r.match.key?r.match.name:r.match.key)}`:r.newName?`🆕 清單裡沒有，會新增「${E(r.newName)}」`:'❌ 還沒選（不會匯入）'}${ps&&ps.ref?` · 已有 ⭐ ${ps.ref} 張${r.hadRef?'（已經有標準照，預設不勾；要換成這張再勾）':'（同一張自動略過；不同的話新的當封面、舊的留歷史）'}`:''}${r.dupRow?`<br>📎 同一項的第 2 張（前一張在 ${E(r.dupRow)}），兩張都會放；不要可以取消勾選`:''}</div></td></tr>`}).join('')}</table></div></div>`:''}`;
    B.querySelector('#piDom').onchange=async e=>{dom=e.target.value;await loadItems();rows.forEach(r=>{r.match=best(r.p);r.newName=r.match?'':(r.p.code||r.p.name||'')});paint()};
    B.querySelector('#piSlot').onchange=e=>{slot=e.target.value};
    B.querySelector('#piFile').onchange=e=>handle([...e.target.files]);
    B.querySelectorAll('[data-on]').forEach(c=>c.onchange=()=>{rows[+c.dataset.on].on=c.checked;paint()});
    B.querySelectorAll('[data-k]').forEach(t=>t.onchange=()=>{const r=rows[+t.dataset.k];const v=t.value.trim();const c=ck(v);
      r.match=c?items.find(it=>ck(it.key)===c||ck(it.code)===c)||items.find(it=>ck(it.name)===c)||null:null;r.newName=r.match?'':v;paint()});
    const go=B.querySelector('#piGo');go&&(go.onclick=async()=>{go.disabled=true;let add=0,dup=0,skip=0;
      for(const r of rows.filter(x=>x.on)){const key=r.match?r.match.key:String(r.newName||'').trim();if(!key){skip++;continue}const name=r.match?(r.match.name&&ck(r.match.name)!==ck(r.match.key)?r.match.name:(r.p.name||r.match.key)):(r.p.code&&key===r.p.code&&r.p.name?r.p.name:key);
        const f=new File([r.blob],(key.replace(/[^\w.-]+/g,'_')||'photo')+'.jpg',{type:r.blob.type||'image/jpeg'});
        try{const x=await P.add([f],{domain:dom,key,name,slot,caption:[r.p.no?'#'+r.p.no:'',r.p.code,r.p.name,r.p.loc?'📍 '+r.p.loc:'',r.p.note?'🔎 '+r.p.note:''].filter(Boolean).join(' ').slice(0,200)});add+=x.added;dup+=x.dup}catch(_){skip++}}
      const head=`✅ 匯入 ${add} 張${dup?` · 同一張已經有了、略過 ${dup}`:''}${skip?` · 沒名稱略過 ${skip}`:''}`;rows=[];logs=[head,'☁↑ 上傳雲端中，請先不要關閉這一頁…'];paint();opt.onDone&&opt.onDone();
        /* v1.2：等照片真的上傳完才說完成（之前關掉頁面會只上傳一部分） */
        const tk=setInterval(()=>{const st2=P.status&&P.status();const n=P.pending?P.pending():0;logs=[head,(st2&&st2.text?st2.text:'☁↑ 上傳中…')+(n?`（還有 ${n} 張）`:'')];const l=B.querySelector('#piLog');if(l){l.style.display='';l.innerHTML=logs.map(E).join('<br>')}},800);
        try{await P.push()}catch(_){}clearInterval(tk);const left=P.pending?P.pending():0;logs=[head,left?`⚠️ 還有 ${left} 張沒上傳到雲端（可能網路不穩）；下次打開任何一頁會自動接著上傳`:'☁ 已全部上傳雲端，其他手機／電腦也看得到'];paint()})}
  async function handle(files){if(!files.length)return;logs=[];rows=[];paint();files=await expandFiles([...files],log);
      for(const f of files){const cn=!/\.(xls[xm]|pdf|docx)$/i.test(f.name)&&f.type!=='application/pdf'?codeOfName(f.name):'';if(cn){rows.push({blob:f,url:URL.createObjectURL(f),p:parseRow([cn],[{col:0,text:cn,head:'Code'}]),head:'',src:f.name+'（檔名＝編號）',on:true,newName:cn,byName:true});continue}
        log('⏳ 讀取 '+f.name+' …');try{if(!/\.(xls[xm]|pdf|docx|jpe?g|png|gif|bmp|webp|heic)$/i.test(f.name)&&!/^image\//.test(f.type)&&f.type!=='application/pdf'){log('略過（不是照片表）'+f.name);continue}const rs=/\.xls[xm]$/i.test(f.name)?await readXlsx(f,log):/\.docx$/i.test(f.name)?await readDocx(f,log):/\.pdf$/i.test(f.name)||f.type==='application/pdf'?await readPdf(f,log):await readImage(f,log);
        rs.forEach(r=>{const p=parseRow(r.texts,r.cells);rows.push({blob:r.blob,url:URL.createObjectURL(r.blob),p,head:r.head||'',src:r.src,on:true,render:!/\.(xls[xm]|docx)$/i.test(f.name),newName:p.code||p.name||''})})}catch(err){log('⚠️ '+f.name+'：'+(err.message||err))}}
      {const gd=guessHead(files.map(f=>f.name).join(' ')+' '+[...new Set(rows.map(r=>r.head))].join(' '))||guessDomain(rows.map(r=>r.p.all).join(' '));if(gd&&gd!==dom){dom=gd;log('自動判斷是「'+(DOMS.find(d=>d[0]===gd)||[])[2]+'」，可在上面改')}}
      /* v1.5 機台表：機台編號欄就是編號；其他類別的「機台編號」只是說明 */
      rows.forEach(r=>{if(dom==='machine'&&!r.p.code&&r.p.mid){r.p.code=r.p.mid;r.newName=r.p.mid}else if(dom!=='machine'&&r.p.mid&&!r.p.code){r.newName=r.p.name||r.newName}});
      /* v1.5 同一個項目同一張照片（每天一張表、照片重複貼）只留一列 */
      {const seen=new Set(),keep=[];let dropped=0;for(const r of rows){let h='';try{const b=new Uint8Array(await r.blob.arrayBuffer());const d=await crypto.subtle.digest('SHA-1',b);h=[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(_){h=r.blob.size+''}const k=(r.p.code||r.p.name||'').toUpperCase()+'|'+h;if(seen.has(k)){dropped++;continue}seen.add(k);keep.push(r)}if(dropped){rows=keep;log('同一項目、同一張照片重複出現 '+dropped+' 次，只留 1 張')}}
      await loadItems();rows.forEach(r=>{r.match=best(r.p);if(r.match)r.newName=''});
      /* 檔名＝編號的照片：這一類對不到，就到其他類別找（布料／零件／針／機台／款式／輔料），哪一類對到最多就放哪一類 */
      if(rows.length&&rows.every(r=>r.byName)&&rows.filter(r=>r.match).length<rows.length){let bestD=dom,bestN=rows.filter(r=>r.match).length;const keep=dom;
        for(const d of ['fabric','parts','needle','machine','style','accessory','defect','customer']){if(d===keep)continue;dom=d;await loadItems();const n=rows.filter(r=>best(r.p)).length;if(n>bestN){bestN=n;bestD=d}}
        dom=bestD;await loadItems();rows.forEach(r=>{r.match=best(r.p);r.newName=r.match?'':r.p.code});if(bestD!==keep)log('照片檔名對到「'+(DOMS.find(x=>x[0]===bestD)||[])[2]+'」'+bestN+' 個編號，可在上面改')}
      /* PDF／圖片切出來的照片每次都不一樣（重新畫的），已經有標準照的預設不勾，要換再勾 */
      rows.forEach(r=>{const k=r.match?r.match.key:r.newName;if(r.render&&k&&P.summary&&P.summary(dom,k).ref>0){r.on=false;r.hadRef=true}});
      {const seen=new Map();rows.forEach(r=>{const k=r.match?r.match.key:r.newName;if(!k)return;if(seen.has(k)){r.dupRow=seen.get(k)}else seen.set(k,r.src)});}log('✅ 共 '+rows.length+' 列，自動對到 '+rows.filter(r=>r.match).length+' 列，請核對後按匯入');paint()}
  paint();loadItems().then(()=>{if(opt.files&&opt.files.length)handle(opt.files)})}
g.VRTPhotoImport={version:'1.9.1',codeOfName,open,readXlsx,readPdf,readDocx,expandFiles,gridCut,parseRow,score};
})(window);
