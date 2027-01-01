/** SEC 每日 11:00 條件式補發昨日摘要（CCTV / Patrol）— Claude 2026-12-12
 * 規則：Asia/Phnom_Penh；昨日已有「日摘要」送出紀錄（人工或自動，dispatch_sent_YYYY-MM_tool 的 day|DAY|summary）就不發；
 * 週日/節假日沿用 dispatchNonWorkingDay_；以 script lock 序列化；只有 Telegram 回傳 message_id 才記 sent；
 * 送出失敗（明確失敗）可在 11 點時段內重試；送出結果不明（逾時）不自動重試，避免重複。
 * 12/13 Paul：昨日有人發過就不補；沒人發也沒有紀錄時，依前幾天的實際紀錄「系統自填」後照常發摘要，
 *   摘要和存檔都標「系統自填 / Auto-filled by system（未實際檢查 / not physically checked）」，存檔另放，不混入實際巡檢紀錄。
 * 開關：Script Property SEC_DAILY_MAKEUP_ENABLED=yes 才會真的發送；secDailyMakeupPreview() 只預覽不發送。
 * 12/23：每日補發與週一 CCTV 週摘要分開；SEC_DAILY_MAKEUP_ENABLED 只管每日兩類，週摘要只看 SEC_WEEKLY_ENABLED。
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
var SEC_MK_AUTO='🤖 系統自填 / Auto-filled by system（未實際檢查 / not physically checked）';
/** 找前幾天最近一筆實際紀錄（不含系統自填），當作自填的依據 */
function secMkAutoCctv_(day,data){
  var logs=(data.extra.log||[]).filter(function(r){return r&&!r._deleted&&!r.autoFilled&&r.date&&r.date<day&&r.st;}).sort(function(a,b){return String(b.date+b.updatedAt).localeCompare(String(a.date+a.updatedAt));});
  var base=logs[0];if(!base)return null;var st={};
  Object.keys(base.st).forEach(function(k){var v=base.st[k];st[k]=(v==='off'||v==='blur'||v==='fault'||v==='dis')?v:'ok';});
  return {date:day,st:st,by:'系統自填 / Auto-filled by system',note:'未實際檢查 / not physically checked；依 '+base.date+' 實際紀錄 / based on '+base.date,autoFilled:true,basedOn:base.date};
}
function secMkAutoPatrol_(day,data){
  var days={};data.rows.forEach(function(r){var d=secMkDayOf_(r);if(d&&d<day&&!r.autoFilled)(days[d]=days[d]||[]).push(r);});
  var ds=Object.keys(days).filter(function(d){return days[d].some(function(r){return r._k==='round'||r._k==='manual';});}).sort().reverse();if(!ds.length)return null;
  var b=days[ds[0]],g={};b.filter(function(r){return r._k==='round'||r._k==='manual';}).forEach(function(r){var nm=String(r.guard||r.guardId||'?');g[nm]=(g[nm]||0)+1;});
  return {date:day,rounds:Object.keys(g).reduce(function(t,k){return t+g[k];},0),scans:b.filter(function(r){return r._k==='scan';}).length,guards:g,issues:0,autoFilled:true,basedOn:ds[0]};
}
/** 自填紀錄另外存（每月一個 Script Property，只留 6 個月），不寫進實際巡檢資料 */
function secMkSaveAuto_(tool,day,rec,msgId){
  var p=PropertiesService.getScriptProperties(),name='sec_autofill_'+tool+'_'+day.slice(0,7),raw=p.getProperty(name),o=raw?JSON.parse(raw):{};
  var c=tool==='cctv'?(function(){var s={};Object.keys(rec.st).forEach(function(k){s[rec.st[k]]=(s[rec.st[k]]||0)+1;});return s;})():null;
  o[day]={tool:tool,autoFilled:true,label:SEC_MK_AUTO,basedOn:rec.basedOn,messageId:String(msgId||''),at:new Date().toISOString(),counts:c,rounds:rec.rounds,scans:rec.scans,guards:rec.guards,issues:rec.issues};
  p.setProperty(name,JSON.stringify(o));
  var keep=Utilities.formatDate(new Date(Date.now()-186*864e5),SEC_MK_TZ,'yyyy-MM');
  p.getKeys().forEach(function(k){var m=k.match(/^sec_autofill_[a-z]+_(\d{4}-\d{2})$/);if(m&&m[1]<keep)p.deleteProperty(k);});
}
function secMkText_(tool,day,data){
  var foot='\n⏰ 11:00 自動補發 / Auto makeup (昨日未發 / not sent yesterday)';
  if(tool==='cctv'){
    var seen={},cams=data.rows.filter(function(r){var k=cloudCctvKey(r);if(!k||seen[k])return false;seen[k]=1;return true;});
    var logs=(data.extra.log||[]).filter(function(r){return r&&!r._deleted&&r.date===day;}).sort(function(a,b){return String(b.updatedAt||'').localeCompare(String(a.updatedAt||''));});
    var rec=logs[0],auto=null,s={ok:0,off:0,blur:0,fault:0,dis:0,pending:0},bad=[];
    if(!rec&&data.auto!==false){auto=secMkAutoCctv_(day,data);if(auto){rec=auto;data.autoRec=auto;}}
    cams.forEach(function(c){var v=rec&&rec.st&&rec.st[c.id];if(!Object.prototype.hasOwnProperty.call(s,v))v='pending';s[v]++;if(v==='off'||v==='blur'||v==='fault')bad.push(String(c.code||c.no||c.name||c.id));});
    var t='📷 <b>CCTV 每日巡檢 / Daily Check</b>\n📅 '+day+'\n'+(auto?SEC_MK_AUTO+'\n':'');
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
  if(!m.length){
    var ap=data.auto!==false?secMkAutoPatrol_(day,data):null;
    if(!ap)return t2+'⚠️ 昨日無巡邏紀錄，不能判定正常 / No saved patrol record — status unknown'+foot;
    data.autoRec=ap;t2+=SEC_MK_AUTO+'\n';
    t2+='🔁 巡邏趟 Rounds: <b>'+ap.rounds+'</b>'+(ap.scans?' · 📍 打點 Scans: '+ap.scans:'')+'\n🟢 異常 Issues: 0\n';
    Object.keys(ap.guards).slice(0,8).forEach(function(nm){t2+='👮 '+esc(nm)+' · '+ap.guards[nm]+'\n';});
    return t2+'ℹ️ 依 '+ap.basedOn+' 實際紀錄自填 / Auto-filled from '+ap.basedOn+' records'+foot;
  }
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
    if(dry)return {tool:tool,status:'preview',rows:data.rows.length,autoFilled:!!data.autoRec,basedOn:data.autoRec&&data.autoRec.basedOn,text:msg};
    p.setProperty(key,JSON.stringify({state:'sending',at:new Date().toISOString()}));
    var sent=null,err='';
    try{sent=tgSend(SEC_CFG.CHAT_ID,msg,summaryKeyboard('both',tool));}catch(e){err=String(e&&e.message||e);}
    var id=sent&&(sent.message_id||(sent.result&&sent.result.message_id));
    if(!id){p.setProperty(key,JSON.stringify({state:'failed',err:err.slice(0,200),at:new Date().toISOString()}));return {tool:tool,status:'failed-will-retry',error:err};}
    p.setProperty(key,JSON.stringify({state:'sent',messageId:String(id),at:new Date().toISOString()}));
    secMkWriteReceipt_(tool,day,id);
    if(data.autoRec)try{secMkSaveAuto_(tool,day,data.autoRec,id);}catch(e3){console.warn('autofill save',e3);}
    try{markTelegramReport_({module:tool,period:day,periodType:'day',mode:'summary',reportKind:tool==='cctv'?'inspection':'',scope:'all'});}catch(e2){}
    return {tool:tool,status:'sent',messageId:String(id)};
  }finally{lock.releaseLock();}
}
function secMkRun_(now,dry){
  var d=secMkDay_(now);
  if(!dry&&d.hour!==11)return {status:'outside-window',day:d.day};
  // 12/13 Paul：節假日不發。今天是週日/假日就整天不補發；昨天是週日/假日也不補發。
  var nwT=secOffDay_(d.today);
  if(nwT&&!dry)return {status:'today-non-working:'+nwT,today:d.today,day:d.day};
  var nw=secOffDay_(d.day);
  if(nw)return {status:'non-working:'+nw,day:d.day};
  return {day:d.day,results:SEC_MK_TOOLS.map(function(t){try{return secMkOne_(t,d.day,dry);}catch(e){return {tool:t,status:'blocked',error:String(e&&e.message||e)};}})};
}

/** 12/13 Paul：每週一 11:00 時段發上週（週一到週日）CCTV 週摘要。
 * 上週結束後（週一起）已有人發過上週的週摘要就不發；週中提前發的週摘要資料不完整，不算；12/13 改：節假日不發，週一放假就在本週第一個上班日 11:00 發。
 * 同樣用 script lock、attempt 狀態與 message_id 判定送達；送出結果不明不自動重試。 */
function secWkRange_(now){
  var today=Utilities.formatDate(now,SEC_MK_TZ,'yyyy-MM-dd'),t=Date.parse(today+'T12:00:00Z'),dow=new Date(t).getUTCDay();
  var mon=new Date(t-((dow+6)%7+7)*864e5).toISOString().slice(0,10),days=[];
  for(var i=0;i<7;i++)days.push(new Date(Date.parse(mon+'T12:00:00Z')+i*864e5).toISOString().slice(0,10));
  return {today:today,isMonday:dow===1,from:mon,to:days[6],days:days};
}
function secWkSent_(tool,w){
  var p=PropertiesService.getScriptProperties(),ms={};ms[w.from.slice(0,7)]=1;ms[w.to.slice(0,7)]=1;
  return Object.keys(ms).some(function(m){var raw=p.getProperty(dispatchReceiptName_(tool,m)),o=raw?JSON.parse(raw):{};
    return Object.keys(o).some(function(k){var r=o[k];return r&&r.kind==='summary'&&r.type==='week'&&r.from===w.from&&Number(r.sentMs)>0&&Utilities.formatDate(new Date(Number(r.sentMs)),SEC_MK_TZ,'yyyy-MM-dd')>w.to;});});
}
function secWkWriteReceipt_(tool,w,msgId){
  var p=PropertiesService.getScriptProperties(),name=dispatchReceiptName_(tool,w.from.slice(0,7)),raw=p.getProperty(name),o=raw?JSON.parse(raw):{};
  o['week|'+w.from+'|summary']={kind:'summary',type:'week',from:w.from,to:w.to,sentMs:Date.now(),by:'auto-monday',messageId:String(msgId)};
  p.setProperty(name,JSON.stringify(o));
}
function secWkCctvText_(w,data){
  var seen={},cams=data.rows.filter(function(r){var k=cloudCctvKey(r);if(!k||seen[k])return false;seen[k]=1;return true;});
  var p=PropertiesService.getScriptProperties(),auto={};
  [w.from.slice(0,7),w.to.slice(0,7)].forEach(function(m){var raw=p.getProperty('sec_autofill_cctv_'+m),o=raw?JSON.parse(raw):{};Object.keys(o).forEach(function(d){auto[d]=1;});});
  var real=0,autoN=0,none=[],off=0,faultCam={},lines=[];
  w.days.forEach(function(d){
    var logs=(data.extra.log||[]).filter(function(r){return r&&!r._deleted&&r.date===d;}).sort(function(a,b){return String(b.updatedAt||'').localeCompare(String(a.updatedAt||''));});
    var rec=logs[0],nw=secOffDay_(d),wd=['一','二','三','四','五','六','日'][w.days.indexOf(d)];
    if(!rec){if(auto[d]){autoN++;lines.push(d.slice(5)+' ('+wd+') 🤖 系統自填 / auto');}else{lines.push(d.slice(5)+' ('+wd+') '+(nw?'⚪ 休 / off':'⚠️ 無紀錄 / none'));if(!nw)none.push(d.slice(5));}return;}
    var isAuto=!!rec.autoFilled;isAuto?autoN++:real++;
    var b=0;cams.forEach(function(c){var v=rec.st&&rec.st[c.id];if(v==='off'||v==='blur'||v==='fault'){b++;var k=String(c.code||c.no||c.name||c.id);faultCam[k]=(faultCam[k]||0)+1;}});
    off+=b;lines.push(d.slice(5)+' ('+wd+') '+(isAuto?'🤖':(b?'🔴':'🟢'))+' '+(b?'異常 '+b:'正常 OK')+(isAuto?' · 系統自填 / auto':''));
  });
  var t='📷 <b>CCTV 週摘要 / Weekly Check</b>\n📅 '+w.from+' ～ '+w.to+'\n';
  t+='📹 設備 / Cameras: '+cams.length+(cams.length!==SEC_MK_CCTV_BASE?' (基準 / base '+SEC_MK_CCTV_BASE+')':'')+'\n';
  t+='✅ 實際巡檢 / Checked: <b>'+real+'</b> 天'+(autoN?' · 🤖 系統自填 / Auto-filled: '+autoN+' 天':'')+(none.length?' · ⚠️ 無紀錄 / None: '+none.length+' 天':'')+'\n';
  t+=lines.join('\n')+'\n';
  var fc=Object.keys(faultCam).sort(function(a,b){return faultCam[b]-faultCam[a];});
  t+=fc.length?'🔴 本週異常鏡頭 / Faulty this week: '+esc(fc.slice(0,12).map(function(k){return k+'×'+faultCam[k];}).join(', '))+(fc.length>12?' …':''):'🟢 本週無異常鏡頭 / No faulty camera';
  if(autoN)t+='\n'+SEC_MK_AUTO;
  return t+'\n⏰ 週摘要自動發送 / Weekly auto summary';
}
function secWkOne_(tool,w,dry){
  var lock=LockService.getScriptLock();if(!lock.tryLock(20000))return {tool:tool,status:'busy'};
  try{
    if(secWkSent_(tool,w))return {tool:tool,status:'already-sent'};
    var p=PropertiesService.getScriptProperties(),key='sec_wk_attempt_'+tool+'_'+w.from,att=p.getProperty(key),a=att?JSON.parse(att):null;
    if(a&&a.state==='sent')return {tool:tool,status:'already-sent(attempt)'};
    if(a&&a.state==='sending')return {tool:tool,status:'unknown-delivery-no-retry'};
    var data=secMkCloud_(tool),msg=secWkCctvText_(w,data);
    if(dry)return {tool:tool,status:'preview',week:w.from,text:msg};
    p.setProperty(key,JSON.stringify({state:'sending',at:new Date().toISOString()}));
    var sent=null,err='';
    try{sent=tgSend(SEC_CFG.CHAT_ID,msg,summaryKeyboard('both',tool));}catch(e){err=String(e&&e.message||e);}
    var id=sent&&(sent.message_id||(sent.result&&sent.result.message_id));
    if(!id){p.setProperty(key,JSON.stringify({state:'failed',err:err.slice(0,200),at:new Date().toISOString()}));return {tool:tool,status:'failed-will-retry',error:err};}
    p.setProperty(key,JSON.stringify({state:'sent',messageId:String(id),at:new Date().toISOString()}));
    secWkWriteReceipt_(tool,w,id);
    try{markTelegramReport_({module:tool,period:w.from,periodType:'week',mode:'summary',reportKind:'inspection',scope:'all'});}catch(e2){}
    return {tool:tool,status:'sent',messageId:String(id)};
  }finally{lock.releaseLock();}
}
/** 12/13 Paul：節假日不發。週摘要在本週第一個上班日 11:00 發（週一放假就延到週二，以此類推）；今天放假不發。 */
function secWkFirstWorkday_(w){
  if(secOffDay_(w.today))return false;
  var t=Date.parse(w.today+'T12:00:00Z'),dow=new Date(t).getUTCDay(),back=(dow+6)%7;
  for(var i=back;i>=1;i--){if(!secOffDay_(new Date(t-i*864e5).toISOString().slice(0,10)))return false;}
  return true;
}
function secWeeklyRun_(now,dry){
  var w=secWkRange_(now);
  if(!dry&&(Number(Utilities.formatDate(now,SEC_MK_TZ,'H'))!==11||!secWkFirstWorkday_(w)))return {status:'outside-window',week:w.from};
  try{return {week:w.from,results:[secWkOne_('cctv',w,dry)]};}catch(e){return {week:w.from,status:'blocked',error:String(e&&e.message||e)};}
}
/** 預覽：用「下一個週一（含今天）」那一週的範圍，不發送 */
function secWeeklyPreview(){var n=new Date(),d=Number(Utilities.formatDate(n,SEC_MK_TZ,'u'));var r=secWeeklyRun_(new Date(n.getTime()+((8-d)%7)*864e5),true);Logger.log(JSON.stringify(r,null,1));return r;}
function secDailyMakeupPreview(){var r=secMkRun_(new Date(),true);Logger.log(JSON.stringify(r,null,1));return r;}
function secDailyMakeupJob(){
  if(Number(Utilities.formatDate(new Date(),SEC_MK_TZ,'H'))!==11)return;
  // 12/23 Paul：只停每日兩類（CCTV 巡檢、巡邏）自動補發；週一 CCTV 週摘要照發，只看 SEC_WEEKLY_ENABLED。
  var p=PropertiesService.getScriptProperties();
  if(p.getProperty('SEC_DAILY_MAKEUP_ENABLED')==='yes'){var r=secMkRun_(new Date(),false);console.log(JSON.stringify(r));}
  if(p.getProperty('SEC_WEEKLY_ENABLED')==='yes'){var w=secWeeklyRun_(new Date(),false);console.log(JSON.stringify(w));}
}
/** 12/23 Paul：停每日兩類自動補發（只改 SEC_DAILY_MAKEUP_ENABLED=no，不動觸發器、不動週摘要、不發訊息），並讀回。 */
function secDailyMakeupPause(){
  PropertiesService.getScriptProperties().setProperty('SEC_DAILY_MAKEUP_ENABLED','no');
  return secMakeupStatus();
}
/** 只讀：兩個開關與觸發器數量 */
function secMakeupStatus(){
  var p=PropertiesService.getScriptProperties(),t=ScriptApp.getProjectTriggers().filter(function(x){return x.getHandlerFunction()==='secDailyMakeupJob';}).length;
  var s='SEC_DAILY_MAKEUP_ENABLED='+p.getProperty('SEC_DAILY_MAKEUP_ENABLED')+', SEC_WEEKLY_ENABLED='+p.getProperty('SEC_WEEKLY_ENABLED')+', secDailyMakeupJob triggers='+t;
  Logger.log(s);return s;
}
/** 安裝：每 15 分鐘檢查一次，只有 11 點時段會動作（11:00–11:59 內可重試明確失敗）。不動其他觸發器。 */
function secDailyMakeupInstall(){
  var h='secDailyMakeupJob',list=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()===h;});
  if(!list.length)ScriptApp.newTrigger(h).timeBased().everyMinutes(15).create();
  return 'triggers='+ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()===h;}).length;
}
/** 只看週摘要文字（不檢查是否已發、不發送），並列出上週週摘要的送出紀錄 */
function secWeeklyPreviewText(){
  var n=new Date(),d=Number(Utilities.formatDate(n,SEC_MK_TZ,'u')),w=secWkRange_(new Date(n.getTime()+((8-d)%7)*864e5));
  var p=PropertiesService.getScriptProperties(),rc=[];
  Object.keys((function(){var x={};x[w.from.slice(0,7)]=1;x[w.to.slice(0,7)]=1;return x;})()).forEach(function(m){var raw=p.getProperty(dispatchReceiptName_('cctv',m)),o=raw?JSON.parse(raw):{};Object.keys(o).forEach(function(k){var r=o[k];if(r&&r.type==='week'&&r.from===w.from)rc.push({k:k,by:r.by,at:new Date(Number(r.sentMs)).toISOString(),counts:Utilities.formatDate(new Date(Number(r.sentMs)),SEC_MK_TZ,'yyyy-MM-dd')>w.to});});});
  var t=secWkCctvText_(w,secMkCloud_('cctv'));Logger.log(JSON.stringify(rc));Logger.log(t);return t;
}
/** 開啟週一週摘要（沿用 secDailyMakeupJob 的 15 分鐘觸發器，不另建觸發器）；要停用改成 'no' */
function secWeeklyEnable(){PropertiesService.getScriptProperties().setProperty('SEC_WEEKLY_ENABLED','yes');var t=ScriptApp.getProjectTriggers().filter(function(x){return x.getHandlerFunction()==='secDailyMakeupJob';}).length;Logger.log('SEC_WEEKLY_ENABLED=yes, makeup triggers='+t+', daily='+PropertiesService.getScriptProperties().getProperty('SEC_DAILY_MAKEUP_ENABLED'));}
/** 只讀檢查：今天起 9 天，每天 11:00 會不會補發（日摘要）、會不會發週摘要。不發送。 */
function secHolidayGateCheck(){
  var out=[],now=new Date();
  for(var i=0;i<9;i++){
    var n=new Date(now.getTime()+i*864e5),d=secMkDay_(n),w=secWkRange_(n);
    out.push(d.today+' today='+(secOffDay_(d.today)||'work')+' makeup('+d.day+')='+(secOffDay_(d.today)?'skip':secOffDay_(d.day)?'skip':'run')+' weekly='+(secWkFirstWorkday_(w)?'run('+w.from+')':'-'));
  }
  Logger.log(out.join('\n'));return out;
}

/** 2026-12-15：假日判斷再對一次 HRA Portal「柬埔寨假日行事曆」（2027 年已在裡面）。
 *  先用原本的 dispatchNonWorkingDay_；它說是上班日時，再查 HRA 行事曆，任一邊說放假就不發。只讀，不寫。 */
var SEC_HRA_CAL_DEFAULT='https://script.google.com/macros/s/AKfycbya4jZG7YixRmumt9vKA-5Cv92jP8fi_o4toiU-8J2exQCYBhBsLOtN4kX9hoKqzp12/exec';
var SEC_HRA_ROWS_=null;
function secHraRows_(){
  if(SEC_HRA_ROWS_)return SEC_HRA_ROWS_;
  var url=PropertiesService.getScriptProperties().getProperty('SEC_HRA_CALENDAR_URL')||SEC_HRA_CAL_DEFAULT;
  function read(q){var r=UrlFetchApp.fetch(url+(url.indexOf('?')>=0?'&':'?')+q,{muteHttpExceptions:true});if(r.getResponseCode()!==200)throw Error('calendar http '+r.getResponseCode());var j=JSON.parse(r.getContentText());if(j.ok===false)throw Error('calendar rejected');return j.data||j;}
  var m=read('action=smartManifest&tool=calendar'),keys=Object.keys(m.hashes||{});if(!keys.length)throw Error('calendar manifest empty');
  var b=read('action=smartBucket&tool=calendar&bucket='+encodeURIComponent(keys.indexOf('s:snapshot')>=0?'s:snapshot':keys[0]));
  var first=(b.records||[])[0]||{},db=first.db||first.rows||b.records,rows=Array.isArray(db)?db:[];
  if(!Array.isArray(db)&&db)Object.keys(db).forEach(function(y){if(Array.isArray(db[y]))rows=rows.concat(db[y]);});
  SEC_HRA_ROWS_=rows;return rows;
}
function secOffDay_(day){
  var a='';try{a=dispatchNonWorkingDay_(day)||''}catch(e){}
  if(a)return a;
  try{
    var OFF={legal:1,regular:1,substitute:1,annual:1,makeup:1,halfpay:1,vrt:1,stopwork:1},WORK={workday:1,cancelled:1,postponed:1},off='',work=false;
    secHraRows_().forEach(function(r){if(!r||!r.date||day<r.date||day>(r.enddate||r.date))return;if(WORK[r.type])work=true;if(r.countsAsHoliday!==false&&r.appliesTo!=='partial'&&OFF[r.type])off=r.type;});
    return off&&!work?'holiday':'';
  }catch(e){return '';}
}
/** 只讀檢查：幾個日子會不會被當成假日（不發送、不寫入）。 */
function secHolidayProbe(){var out=['2026-12-16','2027-01-01','2027-01-07','2027-01-08'].map(function(d){var a='';try{a=dispatchNonWorkingDay_(d)||''}catch(e){a='err'}return d+' old='+(a||'work')+' now='+(secOffDay_(d)||'work');});Logger.log(out.join('\n'));return out;}
