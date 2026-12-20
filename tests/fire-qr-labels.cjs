// Fire: one QR sticker per device; reprint reuses the kept link instead of issuing a new token.
const assert=require('assert'),{load}=require('./dom-harness.cjs');
(async()=>{
 const {w,errors}=await load('ac_sec_fire_v1.html');
 w.scrollTo=()=>{};w.print=()=>{};const Q=w.SECFireQrLabels;assert(Q,'module loaded');
 const DB=w.eval('DB');assert(DB.length>=60,'devices loaded from master: '+DB.length);
 let calls=[];w.SEC.gasPost=async p=>{calls.push(p);return {token:'T'+p.id,periodType:'month',period:'',expiresAt:'2036-12-01T00:00:00Z'};};
 const list=Q.pick(DB.filter(x=>!x._deleted),['ext','hose'],'');
 assert(list.every(x=>['ext','hose'].includes(x.type))&&list.length===DB.filter(x=>!x._deleted&&['ext','hose'].includes(x.type)).length,'ext+hose picked');
 assert(list.map(x=>x.code).join()===list.map(x=>x.code).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).join(),'sorted by code');
 const r1=await Q.build(list.slice(0,5));assert(r1.made===5&&r1.reused===0&&calls.length===5,'5 issued');
 assert(calls.every(c=>c.action==='qrIssue'&&c.mode==='equipment'&&c.tool==='fire'&&c.dynamicPeriod===true&&c.ttlDays===3650),'issue payload');
 const u=new w.URL(r1.rows[0].url);assert(u.searchParams.get('qr')==='fire'&&u.searchParams.get('mode')==='equipment'&&u.searchParams.get('id')===String(list[0].id)&&u.searchParams.get('token')==='T'+list[0].id,'link opens that device');
 const r2=await Q.build(list.slice(0,6));assert(r2.made===1&&r2.reused===5&&calls.length===6,'reprint reuses kept links');
 assert(!Q.reusable({id:'1',url:'x',exp:new Date(Date.now()+5*864e5).toISOString()},'1',Date.now()),'expiring link re-issued');
 assert(!Q.reusable({id:'2',url:'x',exp:''},'1',Date.now()),'other device link not reused');
 // dialog → sheet
 w.eval('openFireQrManager()');const b=w.document.querySelector('#fireQrLabels');assert(b,'button in QR manager');b.click();
 const go=w.document.querySelector('#fqrGo');assert(go&&/共 \d+ 張/.test(w.document.querySelector('#fqrCount').textContent),'dialog with count');
 go.click();await new Promise(r=>setTimeout(r,200));
 const sheet=w.document.getElementById('fqrSheet');assert(sheet&&w.document.body.classList.contains('fqr-print'),'sheet shown');
 const labels=sheet.querySelectorAll('.fqr-l');assert(labels.length===list.length,'one sticker per device '+labels.length);
 assert(/FE\d+/.test(labels[0].querySelector('.fqr-code').textContent)&&labels[0].querySelector('img').src.startsWith('data:image/'),'code + QR image');
 sheet.querySelector('[data-x]').click();assert(!w.document.getElementById('fqrSheet')&&!w.document.body.classList.contains('fqr-print'),'close restores page');
 assert(!errors.length,errors.join('\n'));
 console.log('PASS: fire QR stickers ('+list.length+' ext+hose, 13 checks)');
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
