/** A. Attendance-only server adapter. Pending integration into the live Apps Script doGet.
 * Route action=attendanceMonthStats&month=YYYY-MM to secAttendanceMonthStats_(month).
 * Do not replace doGet; use the existing JSON response envelope. No trigger or writes.
 */
function secAttendanceReadJson_(action, tool, bucket) {
  var p={action:action,tool:tool};if(bucket)p.bucket=bucket;
  var response=doGet({parameter:p}),result=JSON.parse(response.getContent());
  if(result.ok===false)throw Error(result.error||'Cloud read failed');
  return result.data===undefined?result:result.data;
}
function secAttendanceMonthRecords_(month, manifest) {
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))throw Error('Invalid month');
  var m=manifest||secAttendanceReadJson_('smartManifest','attendance');
  if(!m||!m.exists||m.legacy)throw Error('Verified monthly attendance store unavailable');
  var hashes=m.hashes||{},keys=Object.keys(hashes).filter(function(k){return k==='m:'+month||k.indexOf('m:'+month+'~')===0;}).sort();
  var rows=[];
  keys.forEach(function(k){
    var bucket=secAttendanceReadJson_('smartBucket','attendance',k);
    if(!bucket||!Array.isArray(bucket.records))throw Error('Missing bucket '+k);
    rows=rows.concat(bucket.records);
  });
  return rows.filter(function(r){return r&&!r._deleted&&!r._del;});
}
function secAttendanceMonthCalculate_(month,records) {
  var codes=['W','O','R','L','A','H'],days={},people={},latest={};
  records.forEach(function(r){if(r.month!==month||!r.detail)return;var k=String(r._attKey||r.empId||r.name||'');if(!k)return;
    if(!latest[k]||String(r.updatedAt||'')>=String(latest[k].updatedAt||''))latest[k]=r;});
  Object.keys(latest).forEach(function(k){var r=latest[k],c={W:0,O:0,R:0,L:0,A:0,H:0};
    Object.keys(r.detail).forEach(function(d){var v=r.detail[d],day=String(d).padStart(2,'0');if(codes.indexOf(v)<0||!/^\d\d$/.test(day))return;
      c[v]++;if(!days[day])days[day]={W:0,O:0,R:0,L:0,A:0,H:0};days[day][v]++;});
    var denom=c.W+c.O+c.L+c.A;people[k]={codes:c,workUnits:c.W+1.5*c.O,rate:denom?Math.round((c.W+c.O)/denom*100):null};
  });
  return {month:month,people:people,days:days};
}
function secAttendanceMonthStats_(month) {
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))throw Error('Invalid month');
  var manifest=secAttendanceReadJson_('smartManifest','attendance');
  if(!manifest||!manifest.exists||manifest.legacy)throw Error('Verified monthly attendance store unavailable');
  var hashes=manifest.hashes||{},keys=Object.keys(hashes).filter(function(k){return k==='m:'+month||k.indexOf('m:'+month+'~')===0;}).sort();
  var version=keys.map(function(k){return k+'='+hashes[k];}).join('|');
  var digest=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,version)).slice(0,32);
  var cache=CacheService.getScriptCache(),key='sec_att_month_v1_'+month+'_'+digest,stored=cache.get(key);
  if(stored)return JSON.parse(stored);
  var out=secAttendanceMonthCalculate_(month,secAttendanceMonthRecords_(month,manifest));
  out.version=digest;var encoded=JSON.stringify(out);
  if(encoded.length<85000)cache.put(key,encoded,21600);
  return out;
}
