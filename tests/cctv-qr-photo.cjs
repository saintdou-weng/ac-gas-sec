// CCTV: scanning a camera sticker shows a button that opens the photo dialog with that camera preselected.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');const {JSDOM,VirtualConsole}=require('jsdom');
(async()=>{
 const root=path.join(__dirname,'..'),name='ac_sec_cctv_v2.html',errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errors.push(e.message);});
 const dom=new JSDOM(fs.readFileSync(path.join(root,name),'utf8'),{url:'https://offline.test/'+name+'#qr='+encodeURIComponent('cctv')+'|'+encodeURIComponent('A01'),runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}),w=dom.window;
 w.fetch=async()=>{throw Error('offline')};w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};
 w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get:()=>()=>({})});w.Chart=class{destroy(){}update(){}};w.Chart.register=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 const ctx=dom.getInternalVMContext();
 for(const s of w.document.querySelectorAll('script')){if(s.src){const u=new URL(s.src,w.location.href);let f=null;if(/ac-admin\/shared\/vrt-object-qr-v1\.js/.test(u.href))f='/home/claude/saintdou-weng/ac-admin/shared/vrt-object-qr-v1.js';else if(u.hostname==='offline.test')f=path.join(root,u.pathname);if(f&&fs.existsSync(f))try{vm.runInContext(fs.readFileSync(f,'utf8'),ctx)}catch(e){errors.push(f+': '+e.message)}}else try{vm.runInContext(s.textContent,ctx)}catch(e){errors.push(e.message)}}
 let opened=null;w.cctvSmartPhoto=code=>{opened=code};
 await new Promise(r=>setTimeout(r,120));w.eval("DB.push({id:'c1',code:'A01',name:'Gate cam',zone:'gate',status:'ok'})");
 await new Promise(r=>setTimeout(r,700));
 const dlg=[...w.document.querySelectorAll('dialog')].find(d=>/A01/.test(d.textContent));assert(dlg,'scan dialog shown');
 const b=[...dlg.querySelectorAll('button')].find(x=>/拍這台/.test(x.textContent));assert(b&&!b.hidden,'photo button visible');
 b.click();assert(opened==='A01','photo dialog opened with camera A01 preselected');
 console.log('PASS: CCTV sticker scan → photo this camera (3 checks)'+(errors.length?' · page notes: '+errors.length:''));
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
