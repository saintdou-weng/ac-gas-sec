/** SEC 每日 11:00 條件式補發昨日摘要（CCTV / Patrol）— Claude 2026-12-12
 * 規則：Asia/Phnom_Penh；昨日已有「日摘要」送出紀錄（人工或自動，dispatch_sent_YYYY-MM_tool 的 day|DAY|summary）就不發；
 * 週日/節假日沿用 dispatchNonWorkingDay_；以 script lock 序列化；只有 Telegram 回傳 message_id 才記 sent；
 * 送出失敗（明確失敗）可在 11 點時段內重試；送出結果不明（逾時）不自動重試，避免重複。
 * 開關：Script Property SEC_DAILY_MAKEUP_ENABLED=yes 才會真的發送；secDailyMakeupPreview() 只預覽不發送。
 */
var SEC_MK_TZ='Asia/Phnom_Penh', SEC_MK_TOOLS=['cctv','patrol'], SEC_MK_CCTV_BASE=35;
function secMkDay_(now){
  var today=Utilities.formatDate(now,SEC_MK_TZ,'yyyy-MM-dd');
  return {today:today,day:new Date(Date.parse(today+'T12:00:00Z')-86400000).toISOString().slice(0,10),hour:Number(Utilities.formatDate(now,SEC_MK_TZ,'H'))};
}
function secMkSentDay_(tool,day){
  var raw=PropertiesService.getScriptProperties().getProperty(dispatchReceiptName_(tool,day.slice(0,7)));
  var o=raw?JSON.parse(raw):{};
  return Object.keys(o).some(function(k){var r=o[k];return r&&r.kind==='summary'&&r.type==='day'&&r.from===day&&r.to===day&&Number(r.sentMs)>0;});
}
function secMkWriteReceipt_(tool,day,msgId){
  var p=PropertiesService.getScriptProperties(),name=dispatchReceiptName_(tool,day.slice(0,7));
  var raw=p.getProperty(name),o=raw?JSON.parse(raw):{};
  o['day|'+day+'|summary']={kind:'summary',type:'day',from:day,to:day,sentMs:Date.now(),by:'auto-11am',messageId:String(msgId)};
  p.setProperty(name,JSON.stringify(o));
}
function secMkCloud_(tool){
  var pl=pullPayload(tool);
  if(!pl||pl.ok===false||pl.data===null)throw Error('cloud unavailable: '+tool);
  var rows=Array.isArray(pl.records)?pl.records.slice():[];
  if(pl.chunked){var n=Number(pl.chunks);if(!(n>=1))throw Error('bad chunk manifest');for(var i=0;i<n;i++){var part=pullPayload(tool,i);if(!part||!Array.isArray(part.records))throw Error('missing chunk '+i);rows=rows.concat(part.records);}}
  else if(!Array.isArray(pl.records))throw Error('records missing: '+tool);
  return {rows:rows.filter(function(r){return r&&!r._deleted&&!r._del;}),extra:pl.extra||{}};
}
function secMkDayOf_(r){
  var c=r&&r.round&&r.round.confirmation;
  return String(r.shiftDate||(c&&c.shiftDate)||r.date||String(r.t||r.time||'').slice(0,10));
}
function secMkText_(tool,day,data){
  var foot='\n⏰ 11:00 自動補發 / Auto makeup (昨日未發 / not sent yesterday)';
  if(tool==='cctv'){
    var seen={},cams=data.rows.filter(function(r){var k=cloudCctvKey(r);if(!k||seen[k])return false;seen[k]=1;return true;});
    var logs=(data.extra.log||[]).filter(function(r){return r&&!r._deleted&&r.date===day;}).sort(function(a,b){return String(b.updatedAt||'').localeCompare(String(a.updatedAt||''));});
    var rec=logs[0],s={ok:0,off:0,blur:0,fault:0,dis:0,pending:0},bad=[];
    cams.forEach(function(c){var v=rec&&rec.st&&rec.st[c.id];if(!Object.prototype.hasOwnProperty.call(s,v))v='pending';s[v]++;if(v==='off'||v==='blur'||v==='fault')bad.push(String(c.code||c.no||c.name||c.id));});
    var t='📷 <b>CCTV 每日巡檢 / Daily Check</b>\n📅 '+day+'\n';
    if(!rec)return t+'⚠️ 昨日無巡檢紀錄，不能判定正常 / No saved check — status unknown\n📹 設備 / Cameras: '+cams.length+' (基準 / base '+SEC_MK_CCTV_BASE+')'+foot;
    t+='👤 '+esc(rec.by||'未填 / not filled')+'\n';
    t+='🟢 正常 OK: <b>'+s.ok+'</b> / '+cams.length+(cams.length!==SEC_MK_CCTV_BASE?' (基準 / base '+SEC_MK_CCTV_BASE+')':'')+'\n';
    t+=((s.off+s.blur+s.fault)?'🔴':'⚪')+' 異常 Faulty: <b>'+(s.off+s.blur+s.fault)+'</b>'+(s.off?' · 離線 off '+s.off:'')+(s.blur?' · 模糊 blur '+s.blur:'')+(s.fault?' · 故障 fault '+s.fault:'')+'\n';
    if(bad.length)t+='   '+esc(bad.slice(0,12).join(', '))+(bad.length>12?' …':'')+'\n';
    t+=(s.pending?'🟡':'⚪')+' 未檢 Pending: '+s.pending+(s.dis?' · ⛔ 停用 Disabled: '+s.dis:'');
    if(rec.note)t+='\n📝 '+esc(String(rec.note).slice(0,300));
    return t+foot;
  }
  var m=data.rows.filter(function(r){return secMkDayOf_(r)===day;});
  var t2='🚨 <b>巡邏每日摘要 / Patrol Daily</b>\n📅 '+day+'\n';
  if(!m.length)return t2+'⚠️ 昨日無巡邏紀錄，不能判定正常 / No saved patrol record — status unknown'+foot;
  var rounds=m.filter(function(r){return r._k==='round'||r._k==='manual';}),scans=m.filter(function(r){return r._k==='scan';}).length;
  var bad=rounds.filter(function(r){return r.status&&r.status!=='ok';}).length,g={};
  rounds.forEach(function(r){var nm=String(r.guard||r.guardId||'?');g[nm]=(g[nm]||0)+1;});
  t2+='🔁 巡邏趟 Rounds: <b>'+rounds.length+'</b>'+(scans?' · 📍 打點 Scans: '+scans:'')+'\n';
  t2+=(bad?'🔴 異常 Issues: <b>'+bad+'</b>':'🟢 異常 Issues: 0')+'\n';
  Object.keys(g).slice(0,8).forEach(function(nm){t2+='👮 '+esc(nm)+' · '+g[nm]+'\n';});
  return t2+'ℹ️ 依雲端已存紀錄；日夜班與趟數目標以巡邏頁為準 / From saved records; see Patrol page for shift targets'+foot;
}
function secMkOne_(tool,day,dry){
  var lock=LockService.getScriptLock();if(!lock.tryLock(20000))return {tool:tool,status:'busy'};
  try{
    if(secMkSentDay_(tool,day))return {tool:tool,status:'already-sent'};
    var p=PropertiesService.getScriptProperties(),key='sec_mk_attempt_'+tool+'_'+day,att=p.getProperty(key),a=att?JSON.parse(att):null;
    if(a&&a.state==='sent')return {tool:tool,status:'already-sent(attempt)'};
    if(a&&a.state==='sending')return {tool:tool,status:'unknown-delivery-no-retry'};
    var data=secMkCloud_(tool),msg=secMkText_(tool,day,data);
    if(dry)return {tool:tool,status:'preview',rows:data.rows.length,text:msg};
    p.setProperty(key,JSON.stringify({state:'sending',at:new Date().toISOString()}));
    var sent=null,err='';
    try{sent=tgSend(SEC_CFG.CHAT_ID,msg,summaryKeyboard('both',tool));}catch(e){err=String(e&&e.message||e);}
    var id=sent&&(sent.message_id||(sent.result&&sent.result.message_id));
    if(!id){p.setProperty(key,JSON.stringify({state:'failed',err:err.slice(0,200),at:new Date().toISOString()}));return {tool:tool,status:'failed-will-retry',error:err};}
    p.setProperty(key,JSON.stringify({state:'sent',messageId:String(id),at:new Date().toISOString()}));
    secMkWriteReceipt_(tool,day,id);
    try{markTelegramReport_({module:tool,period:day,periodType:'day',mode:'summary',reportKind:tool==='cctv'?'inspection':'',scope:'all'});}catch(e2){}
    return {tool:tool,status:'sent',messageId:String(id)};
  }finally{lock.releaseLock();}
}
function secMkRun_(now,dry){
  var d=secMkDay_(now);
  if(!dry&&d.hour!==11)return {status:'outside-window',day:d.day};
  var nw=dispatchNonWorkingDay_(d.day);
  if(nw)return {status:'non-working:'+nw,day:d.day};
  return {day:d.day,results:SEC_MK_TOOLS.map(function(t){try{return secMkOne_(t,d.day,dry);}catch(e){return {tool:t,status:'blocked',error:String(e&&e.message||e)};}})};
}
function secDailyMakeupPreview(){var r=secMkRun_(new Date(),true);Logger.log(JSON.stringify(r,null,1));return r;}
function secDailyMakeupJob(){
  if(Number(Utilities.formatDate(new Date(),SEC_MK_TZ,'H'))!==11)return;
  if(PropertiesService.getScriptProperties().getProperty('SEC_DAILY_MAKEUP_ENABLED')!=='yes')return;
  var r=secMkRun_(new Date(),false);console.log(JSON.stringify(r));
}
/** 安裝：每 15 分鐘檢查一次，只有 11 點時段會動作（11:00–11:59 內可重試明確失敗）。不動其他觸發器。 */
function secDailyMakeupInstall(){
  var h='secDailyMakeupJob',list=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()===h;});
  if(!list.length)ScriptApp.newTrigger(h).timeBased().everyMinutes(15).create();
  return 'triggers='+ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()===h;}).length;
}
