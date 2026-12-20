// Fire equipment photo: AI code reading picks only exact inventory codes and never guesses.
const assert=require('assert'),{load}=require('./dom-harness.cjs');
(async()=>{
 const {w,errors}=await load('ac_sec_fire_v1.html');
 const P=w.SECSmartEquipmentPhoto;assert(P&&P.aiCode,'module loaded');
 const items=[{id:'1',code:'FE03',type:'ext'},{id:'2',code:'FE30',type:'ext'},{id:'3',code:'HR02',type:'hose'},{id:'4',code:'F03',type:'smoke'},{id:'5',code:'FE38',type:'ext'}];
 const ranges=P.codeRanges(items);assert(/FE03-FE38 fire extinguisher/.test(ranges)&&/HR02-HR02 fire hose/.test(ranges)&&/F03-F03 smoke/.test(ranges),ranges);
 const req=P.aiRequest(items,'QUJD');assert(req.module==='generic'&&req.fields.map(f=>f.key).join()==='code,kind,where'&&req.hint.length<=600,'request shape');
 // fake backend + image
 let replies=[],sent=[];w.fetch=async(url,o)=>{const b=JSON.parse(o.body);sent.push(b);const r=b.action==='health'?{ok:true,ready:true,mode:'live'}:replies.shift();return {json:async()=>r};};
 w.Image=class{set src(v){this.naturalWidth=1200;this.naturalHeight=1600;setTimeout(()=>this.onload());}};
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,QUJD';w.URL.createObjectURL=()=>'blob:x';w.URL.revokeObjectURL=()=>{};
 const tr=(z)=>z,ask=async(values,uncertain)=>{replies.push({ok:true,rows:[{values,uncertain:uncertain||[]}]});const a=await P.aiCode(new w.Blob(['x']),items);return [a,P.aiDecision(a,tr)];};
 let [a,d]=await ask({code:'FE03',kind:'ext',where:'box'});assert(d.pick.length===1&&d.pick[0].code==='FE03'&&/FE03（箱子／架子）/.test(d.msg),'exact code picked '+d.msg);
 [a,d]=await ask({code:'fe-30',kind:'ext',where:'floor'});assert(d.pick[0].code==='FE30','case and dash tolerated');
 [a,d]=await ask({code:'FE30',kind:'ext',where:'floor'},['code']);assert(d.pick[0].code==='FE30'&&/不太確定/.test(d.msg),'unsure flagged');
 [a,d]=await ask({code:'',kind:'ext',where:'none'},['code']);assert(!d.pick.length&&/看不到編號/.test(d.msg)&&a.where==='none','no code → blank, no guess');
 [a,d]=await ask({code:'FE49',kind:'ext',where:'box'});assert(!d.pick.length&&/FE49/.test(d.msg),'unknown code not matched to a near code');
 [a,d]=await ask({code:'HR02',kind:'ext',where:'cabinet'});assert(!d.pick.length&&/不是這類設備/.test(d.msg),'kind conflict not preselected');
 [a,d]=await ask({code:'F03',kind:'ext',where:'box'});assert(!d.pick.length,'smoke code on an extinguisher photo not preselected');
 // minute limit: waits for the next minute then retries once (timer shortened)
 const st=w.setTimeout;w.setTimeout=(f,ms)=>st(f,ms>1000?1:ms);replies.push({ok:false,code:'minute_limit'});[a,d]=await ask({code:'HR02',kind:'hose',where:'cabinet'});w.setTimeout=st;
 assert(d.pick[0].code==='HR02','retried after minute limit');
 // backend down → null (caller uses on-device OCR as before)
 replies.push({ok:false,code:'daily_limit'});assert((await P.aiCode(new w.Blob(['x']),items))===null,'quota error falls back');
 assert(sent.filter(b=>b.action==='health').length===1,'health checked once');
 assert(!errors.length,errors.join('\n'));
 console.log('PASS: fire photo AI code reading (11 checks)');
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
