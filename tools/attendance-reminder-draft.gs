/** B. REVIEW ONLY. No trigger is installed by this file.
 * Depends on attendance-month-cache.gs and the existing GAS tgSend(chat,text).
 * Admin must set SEC_ATT_REMINDER_CHAT_ID to the already configured Security group,
 * SEC_ATT_REMINDER_HRA_CALENDAR_URL to the existing HRA calendar endpoint,
 * and SEC_ATT_REMINDER_APPROVED=YES only after Paul approves the EN/KM wording.
 * No credentials are stored in GitHub.
 */
var SEC_ATT_REMINDER_TZ='Asia/Phnom_Penh';
function secAttReminderDay_(date,offset){
  var day=Utilities.formatDate(date,SEC_ATT_REMINDER_TZ,'yyyy-MM-dd');
  return new Date(Date.parse(day+'T12:00:00Z')+offset*86400000).toISOString().slice(0,10);
}
function secAttReminderSunday_(day){return new Date(day+'T12:00:00Z').getUTCDay()===0;}
function secAttReminderCalendarOff_(rows,day){
  var off=false,work=false,offTypes=['legal','regular','substitute','annual','makeup','halfpay','vrt','stopwork'];
  rows.forEach(function(r){if(!r||!r.date||day<r.date||day>(r.enddate||r.date))return;
    if(['workday','cancelled','postponed'].indexOf(r.type)>=0)work=true;
    if(r.countsAsHoliday!==false&&r.appliesTo!=='partial'&&offTypes.indexOf(r.type)>=0)off=true;
  });return off&&!work;
}
function secAttReminderCalendar_(){
  var url=PropertiesService.getScriptProperties().getProperty('SEC_ATT_REMINDER_HRA_CALENDAR_URL');
  if(!url||!/^https:\/\/script\.google\.com\/macros\/s\//.test(url))throw Error('Calendar URL missing');
  function read(action,bucket){
    var query='action='+action+'&tool=calendar'+(bucket?'&bucket='+encodeURIComponent(bucket):'');
    var r=UrlFetchApp.fetch(url+(url.indexOf('?')>=0?'&':'?')+query,{muteHttpExceptions:true});
    if(r.getResponseCode()!==200)throw Error('Calendar read failed');
    var j=JSON.parse(r.getContentText());if(j.ok===false)throw Error('Calendar read rejected');return j.data||j;
  }
  var manifest=read('smartManifest'),keys=Object.keys(manifest.hashes||{});
  if(!keys.length)throw Error('Calendar snapshot unavailable');
  var bucket=read('smartBucket',keys.indexOf('s:snapshot')>=0?'s:snapshot':keys[0]),first=(bucket.records||[])[0]||{};
  var db=first.db||first.rows||bucket.records,rows=Array.isArray(db)?db:[];
  if(!Array.isArray(db)&&db)Object.keys(db).forEach(function(y){if(Array.isArray(db[y]))rows=rows.concat(db[y]);});
  if(!rows.length)throw Error('Calendar snapshot empty; no reminder sent');
  return rows;
}
function secAttReminderHasRecord_(rows,day){
  var m=day.slice(0,7),d=day.slice(8),codes=['W','O','R','L','A','H'];
  return rows.some(function(r){
    if(!r||r._deleted||r._del)return false;
    if(r.month===m&&r.detail)return codes.indexOf(r.detail[d]||r.detail[String(Number(d))])>=0;
    return r.date===day&&(codes.indexOf(r.status)>=0||!!r.inTime||!!r.outTime);
  });
}
function secAttReminderText_(day){
  var base='https://saintdou-weng.github.io/ac-gas-sec/';
  return '⚠️ <b>Security Attendance Reminder</b>\n<b>ការរំលឹកអំពីវត្តមានបុគ្គលិកសន្តិសុខ</b>\n\n'+
    '📅 Date / កាលបរិច្ឆេទ: '+day+'\n\n'+
    "Yesterday's security attendance has not been recorded in the system. Please check and update the day and night shift attendance as soon as possible.\n\n"+
    'វត្តមានបុគ្គលិកសន្តិសុខកាលពីម្សិលមិញមិនទាន់ត្រូវបានកត់ត្រាក្នុងប្រព័ន្ធទេ។ សូមពិនិត្យ និងបំពេញទិន្នន័យវត្តមានវេនថ្ងៃ និងវេនយប់ឱ្យបានឆាប់តាមដែលអាចធ្វើបាន។\n\n'+
    '📋 Attendance / តារាងវត្តមាន\n'+base+'ac_sec_attendance_v2.html?date='+day+'\n\n📊 Dashboard\n'+base;
}
function secAttendanceMissingReminderJob(){
  var props=PropertiesService.getScriptProperties();
  if(props.getProperty('SEC_ATT_REMINDER_APPROVED')!=='YES')return {state:'approval-required'};
  var today=secAttReminderDay_(new Date(),0),day=secAttReminderDay_(new Date(),-1),receipt='sec_att_reminder_'+day;
  if(secAttReminderSunday_(today)||secAttReminderSunday_(day))return {state:'sunday',day:day};
  var rows=secAttReminderCalendar_();
  if(secAttReminderCalendarOff_(rows,today)||secAttReminderCalendarOff_(rows,day))return {state:'holiday',day:day};
  if(secAttReminderHasRecord_(secAttendanceMonthRecords_(day.slice(0,7)),day))return {state:'has-record',day:day};
  var chat=props.getProperty('SEC_ATT_REMINDER_CHAT_ID');
  if(!chat||!/^-[0-9]+$/.test(chat))throw Error('Existing Security group not configured');
  var lock=LockService.getScriptLock();if(!lock.tryLock(10000))return {state:'busy'};
  try{
    if(props.getProperty(receipt))return {state:'already-attempted',day:day};
    // Reserve before external send. If its outcome is uncertain, do not duplicate the alert.
    props.setProperty(receipt,JSON.stringify({state:'sending',at:new Date().toISOString()}));
    try{
      var sent=tgSend(chat,secAttReminderText_(day));
      if(!sent||!sent.message_id)throw Error('No Telegram receipt; manual reconciliation required');
      props.setProperty(receipt,JSON.stringify({state:'sent',messageId:sent.message_id,at:new Date().toISOString()}));
      return {state:'sent',day:day};
    }catch(e){props.setProperty(receipt,JSON.stringify({state:'uncertain',at:new Date().toISOString()}));throw e;}
  }finally{lock.releaseLock();}
}
function secInstallAttendanceReminderAfterApproval(){
  var props=PropertiesService.getScriptProperties();
  if(props.getProperty('SEC_ATT_REMINDER_APPROVED')!=='YES')throw Error('Paul approval required');
  if(!props.getProperty('SEC_ATT_REMINDER_CHAT_ID')||!props.getProperty('SEC_ATT_REMINDER_HRA_CALENDAR_URL'))throw Error('Configure existing group and calendar first');
  if(typeof secAttendanceMonthRecords_!=='function'||typeof tgSend!=='function')throw Error('Backend integration incomplete');
  ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()==='secAttendanceMissingReminderJob';}).forEach(function(t){ScriptApp.deleteTrigger(t);});
  ScriptApp.newTrigger('secAttendanceMissingReminderJob').timeBased().atHour(11).nearMinute(30).everyDays(1).inTimezone(SEC_ATT_REMINDER_TZ).create();
  return 'Created an approximately 11:30 Cambodia-time daily trigger.';
}
