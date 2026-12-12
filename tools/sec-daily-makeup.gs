/** SEC daily makeup candidate (2026-12-12).
 * Additive Apps Script module, not a replacement of the live project.
 * Based on the 2026-09-25 SEC CloudSync backup: pullPayload, P, dispatchReceiptName_,
 * dispatchNonWorkingDay_, tgSend, summaryKeyboard, markTelegramReport_.
 * Live integration gate: verify these functions and ensure ALL manual daily-summary
 * routes (including action=telegram) serialize on the SAME script lock as this job.
 * Do not enable until verified. Never run INSTALL or touch webhook/business rows.
 * Set SEC_DAILY_HRA_CALENDAR_URL in Script Properties to the existing HRA calendar /exec.
 */
function secDailyMakeupDay_(now){
  var tz='Asia/Phnom_Penh', today=Utilities.formatDate(now,tz,'yyyy-MM-dd');
  return {today:today,day:Utilities.formatDate(new Date(Date.parse(today+'T12:00:00Z')-86400000),'UTC','yyyy-MM-dd'),hour:Number(Utilities.formatDate(now,tz,'HH'))};
}
function secDailyMakeupHoliday_(day){
  if(new Date(day+'T12:00:00Z').getUTCDay()===0)return true;
  var url=P().getProperty('SEC_DAILY_HRA_CALENDAR_URL');
  if(!url||!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url))throw Error('Verified HRA calendar URL not configured');
  function read(q){var r=UrlFetchApp.fetch(url+'?'+q,{muteHttpExceptions:true});if(r.getResponseCode()!==200)throw Error('Calendar HTTP '+r.getResponseCode());var x=JSON.parse(r.getContentText());if(x.ok===false)throw Error('Calendar read failed');return x.data||x;}
  var m=read('action=smartManifest&tool=calendar'),keys=Object.keys(m.hashes||{});
  if(keys.indexOf('s:snapshot')<0)throw Error('Calendar snapshot unavailable');
  var b=read('action=smartBucket&tool=calendar&bucket='+encodeURIComponent('s:snapshot'));
  var first=(b.records||[])[0]||{},db=first.db||first.rows||b.records,rows=Array.isArray(db)?db:Object.keys(db||{}).reduce(function(a,k){return a.concat(Array.isArray(db[k])?db[k]:[]);},[]);
  if(!rows.length||!rows.some(function(r){return r&&String(r.date||'').slice(0,4)===day.slice(0,4);}))throw Error('Calendar year unavailable');
  var off=false,work=false;
  rows.forEach(function(r){if(!r||!r.date||day<r.date||day>(r.enddate||r.date))return;if(/^(workday|cancelled|postponed)$/.test(r.type))work=true;else if(/^(legal|regular|substitute|annual|makeup|halfpay|vrt|stopwork)$/.test(r.type)&&r.countsAsHoliday!==false&&r.appliesTo!=='partial')off=true;});
  return !work&&(off||!!dispatchNonWorkingDay_(day));
}
function secDailyMakeupReceipt_(tool,day){
  var raw=P().getProperty(dispatchReceiptName_(tool,day.slice(0,7))), obj=raw?JSON.parse(raw):{};
  if(!obj||Array.isArray(obj)||typeof obj!=='object')throw Error('Invalid delivery receipts');
  return Object.keys(obj).some(function(k){var r=obj[k];return r&&r.kind==='summary'&&r.type==='day'&&r.from===day&&r.to===day&&Number(r.sentMs)>0;});
}
function secDailyMakeupCloud_(tool){
  var p=pullPayload(tool);
  if(!p||p.data===null||p.ok===false)throw Error('Cloud data unavailable: '+tool);
  var rows=Array.isArray(p.records)?p.records.slice():[];
  if(p.chunked){if(!Number.isInteger(Number(p.chunks))||Number(p.chunks)<1)throw Error('Invalid chunk manifest');for(var i=0;i<Number(p.chunks);i++){var part=pullPayload(tool,i);if(!part||!Array.isArray(part.records))throw Error('Missing chunk');rows=rows.concat(part.records);}}
  else if(!Array.isArray(p.records))throw Error('Cloud records missing');
  return {rows:rows.filter(function(r){return r&&!r._deleted;}),extra:p.extra||{}};
}
function secDailyMakeupText_(tool,day,data){
  var prefix='📅 '+day+' · 自動補發 / Daily makeup\n',rows=data.rows,extra=data.extra||{};
  if(tool==='cctv'){
    var cameras={},list=rows.filter(function(r){var k=cloudCctvKey(r);if(!k||cameras[k])return false;cameras[k]=1;return true;});
    if(list.length>41)throw Error('Camera register exceeds verified limit');
    var logs=(extra.log||[]).filter(function(r){return r&&!r._deleted&&r.date===day;}).sort(function(a,b){return String(b.updatedAt||'').localeCompare(String(a.updatedAt||''));}),rec=logs[0],s={ok:0,off:0,blur:0,fault:0,dis:0,pending:0};
    list.forEach(function(c){var v=rec&&rec.st&&rec.st[c.id];if(!Object.prototype.hasOwnProperty.call(s,v))v='pending';s[v]++;});
    var text='📷 <b>CCTV 巡檢 / Inspection</b>\n'+prefix;
    text+=!rec?'⚠️ 無已儲存巡檢紀錄，未確認 / No saved inspection; unverified\n':'巡檢人 / Inspector: '+esc(rec.by||'未填 / Missing')+'\n';
    text+='設備 / Cameras: '+list.length+'\n正常 / OK: '+s.ok+' · 異常 / Faulty: '+(s.off+s.blur+s.fault)+'\n待確認 / Pending: '+s.pending+' · 停用 / Disabled: '+s.dis;
    if(rec&&rec.note)text+='\n備註 / Note: '+esc(String(rec.note).slice(0,500));
    return text;
  }
  var matched=rows.filter(function(r){return String(r.shiftDate||r.round&&r.round.confirmation&&r.round.confirmation.shiftDate||r.date||String(r.t||'').slice(0,10))===day;});
  var n=function(k){return matched.filter(function(r){return r._k===k;}).length;};
  return '🚨 <b>巡邏摘要 / Patrol Summary</b>\n'+prefix+
    (matched.length?'已儲存紀錄 / Saved records':'⚠️ 無已儲存巡邏紀錄 / No saved patrol records')+
    '\n巡更棒打點 / Scan records: '+n('scan')+'\n巡邏趟紀錄 / Round records: '+n('round')+
    '\n人工紀錄 / Manual records: '+n('manual')+'\n確認表 / Check forms: '+n('check')+
    '\n以上為雲端紀錄筆數，非核實趟數或出勤 / Record counts only; not verified rounds or attendance. 跨夜班及目標達成須用原巡邏報表確認 / Verify overnight shifts and targets in Patrol.';
}
function secDailyMakeupOne_(tool,day,dry){
  var lock=LockService.getScriptLock();if(!lock.tryLock(5000))return {tool:tool,status:'busy'};
  try{
    if(secDailyMakeupReceipt_(tool,day))return {tool:tool,status:'already-sent'};
    var key='sec_daily_makeup_attempt_'+tool+'_'+day,props=P();
    if(props.getProperty(key))return {tool:tool,status:'attempt-exists-check-receipt'};
    var data=secDailyMakeupCloud_(tool),msg=secDailyMakeupText_(tool,day,data);
    if(dry)return {tool:tool,status:'ready-preview',text:msg};
    // Durable attempt marker before network call. A timeout/unknown delivery is
    // deliberately NOT retried automatically; check actual Telegram receipt.
    props.setProperty(key,JSON.stringify({state:'sending',at:new Date().toISOString()}));
    var sent=tgSend(SEC_CFG.CHAT_ID,msg,summaryKeyboard('both',tool));
    if(!sent||!sent.message_id)return {tool:tool,status:'delivery-unconfirmed'};
    props.setProperty(key,JSON.stringify({state:'sent',messageId:String(sent.message_id),at:new Date().toISOString()}));
    markTelegramReport_({module:tool,period:day,periodType:'day',mode:'summary',reportKind:tool==='cctv'?'inspection':'',scope:'all'});
    return {tool:tool,status:'sent',messageId:String(sent.message_id)};
  }finally{lock.releaseLock();}
}
function secDailyMakeupRun_(now,dry){
  var d=secDailyMakeupDay_(now);
  if(!dry&&d.hour!==11)return {status:'outside-window',day:d.day};
  if(secDailyMakeupHoliday_(d.day))return {status:'holiday',day:d.day};
  return {day:d.day,dry:dry,results:['cctv','patrol'].map(function(tool){try{return secDailyMakeupOne_(tool,d.day,dry);}catch(e){return {tool:tool,status:'blocked',error:String(e.message||e)};}})};
}
function secDailyMakeupPreview(){return secDailyMakeupRun_(new Date(),true);}
function secDailyMakeupJob(){if(P().getProperty('SEC_DAILY_MAKEUP_ENABLED')!=='yes')return {status:'disabled'};return secDailyMakeupRun_(new Date(),false);}
// Install ONLY after live source / shared-lock review and no-send preview pass.
// Does not enable sending or touch any existing triggers.
function secDailyMakeupInstall(){var name='secDailyMakeupJob';var list=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()===name;});if(!list.length)ScriptApp.newTrigger(name).timeBased().everyMinutes(5).create();else list.slice(1).forEach(function(t){ScriptApp.deleteTrigger(t);});return 'Installed; sending stays disabled until SEC_DAILY_MAKEUP_ENABLED=yes';}
