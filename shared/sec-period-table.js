/* sec-period-table.js — 日／週／月／年 的期間總表（2026-11-26 Paul：學 sewing 的方式，所有頁一體適用）
   sewing 的做法：
     日 → 當天明細（本表不顯示）
     週 → 這一週每天一列（星期一～日），沒資料的天標「—」，一眼看出哪天沒做
     月 → 每個月一列（月別報表），本月標亮
     年 → 每年一列（年別報表）
   每列有數字欄＋一條彩色長條；點一列就跳到那一天／那個月／那一年。
   用法：SEC.periodTable(host, { per:PER, rows:[...], date:function(r){return r.date;},
           metrics:[{ zh:'正常', en:'Normal', km:'…', color:'#16a34a', v:function(list){return n;} }, …],
           bar:[0,1] (要畫進長條的欄，預設全部), title:{zh,en,km}, onPick:function(){ renderAll(); } }) */
(function (g) {
  'use strict';
  var S = g.SEC; if (!S || S.periodTable) return;
  function L(zh, en, km) { var l = S.lang ? S.lang() : 'zh'; return l === 'en' ? en : l === 'km' ? (km || en) : zh; }
  function esc(v) { return S.esc ? S.esc(v) : String(v == null ? '' : v); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  var WD = { zh:'日一二三四五六', en:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], km:['អា','ច','អ','ពុ','ព្រ','សុ','ស'] };
  function wd(d) { var l = S.lang ? S.lang() : 'zh'; return l === 'zh' ? '週' + WD.zh.charAt(d.getDay()) : (WD[l] || WD.en)[d.getDay()]; }
  function css() {
    if (document.getElementById('sec-ptab-css')) return;
    var st = document.createElement('style'); st.id = 'sec-ptab-css';
    st.textContent = '.sptab{margin:8px 0 12px}.sptab h4{margin:0 0 6px;font-size:13.5px;display:flex;justify-content:space-between;align-items:center;gap:6px}' +
      '.sptab table{width:100%;border-collapse:collapse;font-size:12.5px}.sptab th{font-size:11px;color:var(--ink2,#64748b);font-weight:700;text-align:right;padding:4px 5px;border-bottom:2px solid var(--line,#e2e6f0);white-space:nowrap}.sptab th:first-child{text-align:left}' +
      '.sptab td{padding:6px 5px;border-bottom:1px solid var(--line,#eef2f6);text-align:right;white-space:nowrap}.sptab td:first-child{text-align:left;font-weight:800}' +
      '.sptab tr.pk{cursor:pointer}.sptab tr.pk:active td,.sptab tr.pk:hover td{background:rgba(59,130,246,.07)}.sptab tr.cur td{background:rgba(13,148,136,.1)}.sptab tr.nod td{color:#94a3b8}' +
      '.sptab .bar{display:flex;height:10px;border-radius:4px;overflow:hidden;background:#eef2f6;min-width:50px}.sptab .bar i{display:block;height:100%}.sptab td.bc{width:28%}' +
      '.sptab tfoot td{font-weight:800;border-top:2px solid var(--line,#e2e6f0);background:rgba(13,148,136,.06)}' +
      '@media(max-width:720px){.sptab td.bc{display:none}.sptab th.bc{display:none}}' +
      '.sptab .sp-trend{margin:8px 0 14px;padding:8px 0;border-bottom:1px solid var(--line,#e2e6f0)}.sp-trend h5{margin:0 0 6px;font-size:13px}.sp-legend{display:flex;flex-wrap:wrap;gap:8px;font-size:12px;margin-bottom:6px}.sp-trend .sp-trend-row{display:grid;grid-template-columns:minmax(55px,78px) minmax(0,1fr);gap:8px;width:100%;align-items:center;text-align:left;background:transparent;color:inherit;border:0;padding:5px 2px;font:inherit;font-size:12px;cursor:pointer}.sp-series{display:grid;gap:3px;min-width:0}.sp-track{display:grid;grid-template-columns:minmax(0,1fr) 44px;align-items:center;gap:5px}.sp-track b{text-align:right;font-variant-numeric:tabular-nums}.sp-filltrack{display:block;background:rgba(127,127,127,.13);border-radius:4px;min-width:0}.sp-trend .bar{height:8px;min-width:0!important}.sp-trend .bar i{flex:none;border-radius:3px}.sp-trend-row:focus-visible{outline:2px solid #2563eb}';
    document.head.appendChild(st);
  }

  /* ═══ 2026-12-01 Paul：月／年卡片不能只是一個數字按不動 → 點一列打開「這期間的明細」：
     第 1 層 圖表（每天／每月）＋明細列表 → 第 2 層 點一筆看那一筆（頁面提供 list.open）→ 第 3 層 頁面再往下（例如設備歷史），
     每一層都有 ↩ 回上一層。頁面沒給欄位時，自動挑資料裡的欄位列出來。 ═══ */
  var DR = { el:null, stack:[] };
  function drCss() {
    if (document.getElementById('sec-drill-css')) return;
    var st = document.createElement('style'); st.id = 'sec-drill-css';
    st.textContent = '#sec-drill{position:fixed;inset:0;z-index:2147482500;background:rgba(15,23,42,.45);display:flex;align-items:flex-end;justify-content:center}' +
      '#sec-drill .db{background:var(--card,#fff);color:var(--ink,#1e293b);width:min(860px,100%);max-height:92vh;border-radius:16px 16px 0 0;display:flex;flex-direction:column;box-shadow:0 -10px 40px rgba(0,0,0,.25);animation:secDrUp .22s ease}' +
      '@media(min-width:760px){#sec-drill{align-items:center}#sec-drill .db{border-radius:16px}}@keyframes secDrUp{from{transform:translateY(30px);opacity:.4}to{transform:none;opacity:1}}' +
      '#sec-drill .dh{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line,#e2e8f0)}#sec-drill .dh b{flex:1;font-size:15px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '#sec-drill .dh button{border:1px solid var(--line,#e2e8f0);background:var(--card,#fff);border-radius:10px;min-width:38px;min-height:36px;font-size:15px;cursor:pointer}#sec-drill .dc{overflow:auto;padding:10px 12px 18px}' +
      '#sec-drill .dk{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px;margin-bottom:8px}#sec-drill .dk div{background:var(--bg2,#f1f5f9);border-radius:10px;padding:6px 8px}#sec-drill .dk b{display:block;font-size:18px}#sec-drill .dk small{color:var(--ink2,#64748b)}' +
      '#sec-drill table{width:100%;border-collapse:collapse;font-size:12.5px}#sec-drill th{text-align:left;font-size:11px;color:var(--ink2,#64748b);padding:5px;border-bottom:2px solid var(--line,#e2e8f0);white-space:nowrap}#sec-drill td{padding:6px 5px;border-bottom:1px solid var(--line,#eef2f6);vertical-align:top}' +
      '#sec-drill tr.go{cursor:pointer}#sec-drill tr.go:hover td{background:rgba(59,130,246,.07)}#sec-drill .ch{display:flex;align-items:flex-end;gap:2px;height:90px;margin:4px 0 2px;padding:0 2px;border-bottom:1px solid var(--line,#e2e8f0)}' +
      '#sec-drill .ch i{flex:1;background:#3b82f6;border-radius:3px 3px 0 0;min-height:2px;position:relative}#sec-drill .ch i.z{background:#e2e8f0}#sec-drill .cl{display:flex;justify-content:space-between;font-size:10px;color:var(--ink2,#64748b);margin-bottom:8px}' +
      '#sec-drill .dn{font-size:11.5px;color:var(--ink2,#64748b);margin:6px 0}' +
      '#sec-drill .sq{padding-bottom:14px;margin-bottom:10px;border-bottom:2px dashed var(--line,#cbd5e1)}#sec-drill .sqh{font-size:12px;font-weight:700;color:#2563eb;margin:4px 0 8px}#sec-drill .squp{width:100%;border:1px dashed var(--line,#cbd5e1);background:transparent;border-radius:10px;padding:8px;margin-bottom:8px;color:var(--ink2,#64748b);cursor:pointer}#sec-drill .sqend{text-align:center;color:var(--ink2,#94a3b8);font-size:12px;padding:10px}';
    document.head.appendChild(st);
  }
  function drShow() {
    drCss();
    if (!DR.el) { DR.el = document.createElement('div'); DR.el.id = 'sec-drill'; DR.el.setAttribute('data-keynote', 'off'); document.body.appendChild(DR.el);
      DR.el.addEventListener('click', function (e) { if (e.target === DR.el) return drClose(); if (e.target.closest('[data-dx]')) return drClose(); if (e.target.closest('[data-db]')) { DR.stack.pop(); return DR.stack.length ? drShow() : drClose(); } }); }
    var top = DR.stack[DR.stack.length - 1]; if (!top) return drClose();
    DR.el.innerHTML = '<div class="db"><div class="dh">' + (DR.stack.length > 1 ? '<button data-db title="' + esc(L('回上一層', 'Back', 'ថយក្រោយ')) + '">↩</button>' : '') + '<b>' + esc(top.title) + '</b><small style="color:var(--ink2,#64748b)">' + DR.stack.length + '/' + Math.max(3, DR.stack.length) + '</small><button data-dx>✕</button></div><div class="dc">' + top.html + '</div></div>';
    DR.el.style.display = 'flex';
    if (top.bind) try { top.bind(DR.el.querySelector('.dc')); } catch (e) { console.warn(e); }
  }
  /* 2026-12-01 Paul：要可以「連續下滑」→ 打開一筆後，往下滑會接著出現下一筆（▼ 2/N …），往上可以看前面的，像重點卡片那樣 */
  function drillSeq(items, idx, view) {
    var N = items.length, lo = idx, hi = idx - 1;
    function sec(i) { var v = view(items[i], i) || {}; var d = document.createElement('section'); d.className = 'sq'; d.dataset.i = i;
      d.innerHTML = '<div class="sqh">' + (i === idx ? '' : '▼ ') + (i + 1) + ' / ' + N + ' · ' + esc(v.title || '') + '</div>' + (v.html || ''); if (v.bind) try { v.bind(d); } catch (e) { console.warn(e); } return d; }
    var top = view(items[idx], idx) || {};
    DR.stack.push({ title:top.title || '', html:'<div class="sqwrap"><button type="button" class="squp" style="display:none"></button><div class="sqlist"></div><div class="sqend"></div></div>', bind:function (box) {
      var list = box.querySelector('.sqlist'), up = box.querySelector('.squp'), end = box.querySelector('.sqend'), scroller = box;
      function more() { if (hi >= N - 1) { end.textContent = '— ' + L('已經是最後一筆', 'End of list', 'ចប់') + ' —'; return; } hi++; list.appendChild(sec(hi)); }
      function less() { if (lo <= 0) return; var h0 = scroller.scrollHeight; lo--; list.insertBefore(sec(lo), list.firstChild); scroller.scrollTop += scroller.scrollHeight - h0; paintUp(); }
      function paintUp() { if (lo > 0) { up.style.display = ''; up.textContent = '▲ ' + L('往上看前面 ' + lo + ' 筆', 'Earlier: ' + lo, 'មុន ' + lo); } else up.style.display = 'none'; }
      up.onclick = less; more(); more(); paintUp();
      scroller.addEventListener('scroll', function () { if (scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 300) more(); var hd = DR.el && DR.el.querySelector('.dh b'); var cur = [].slice.call(list.children).filter(function (s) { return s.offsetTop - scroller.scrollTop < 80; }).pop(); if (hd && cur) { var v = view(items[+cur.dataset.i], +cur.dataset.i) || {}; hd.textContent = (+cur.dataset.i + 1) + '/' + N + ' · ' + (v.title || ''); } }, { passive:true });
    } });
    drShow();
  }
  function drClose() { DR.stack = []; if (DR.el) DR.el.style.display = 'none'; }
  function drillPush(title, html, bind) { DR.stack.push({ title:title, html:html, bind:bind }); drShow(); }
  function cell(v) { if (v == null || v === '') return '—'; if (typeof v === 'object') { if (Array.isArray(v)) return esc(v.slice(0, 4).map(function (x) { return typeof x === 'object' ? (x.code || x.name || x.id || '') : x; }).join('、')); return '…'; } return esc(String(v)); }
  function autoCols(rows, dateOf) {
    var skip = /^(id|_id|key|_k|sk|_deleted|updatedAt|createdAt|syncedAt|photos?|photoHist|history|items|_rev|_ts|seedVersion|importKey)$/i, cnt = {};
    rows.slice(0, 80).forEach(function (r) { Object.keys(r).forEach(function (k) { var v = r[k]; if (!skip.test(k) && v != null && v !== '' && typeof v !== 'object') cnt[k] = (cnt[k] || 0) + 1; }); });
    var ks = Object.keys(cnt).filter(function (k) { return k !== 'date'; }).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 6);
    return [{ zh:'日期', en:'Date', km:'កាលបរិច្ឆេទ', v:function (r) { return String(dateOf(r) || '').slice(0, 16); } }].concat(ks.map(function (k) { return { zh:k, en:k, km:k, v:function (r) { return r[k]; } }; }));
  }
  function listTable(rows, cols, open) {
    return '<div style="overflow-x:auto"><table><thead><tr>' + cols.map(function (c) { return '<th>' + esc(L(c.zh, c.en, c.km)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r, i) { return '<tr' + (open ? ' class="go" data-ri="' + i + '"' : '') + '>' + cols.map(function (c) { var v = c.v(r); return '<td>' + (c.html ? (v == null ? '—' : v) : cell(v)) + '</td>'; }).join('') + (open ? '<td style="color:#94a3b8">›</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function openPeriod(o, gp, mode, dateOf, ms) {
    var rows = gp.list.slice().sort(function (a, b) { return String(dateOf(b) || '').localeCompare(String(dateOf(a) || '')); });
    var lst = o.list || {}, cols = lst.cols || autoCols(rows, dateOf), open = lst.open || null;
    var kp = '<div class="dk">' + ms.map(function (m, i) { var v = gp.vals[i]; return '<div><b style="color:' + (m.color || 'inherit') + '">' + (v == null ? '—' : (m.fmt ? m.fmt(v) : esc(String(v)))) + '</b><small>' + esc(L(m.zh, m.en, m.km)) + '</small></div>'; }).join('') + '<div><b>' + rows.length + '</b><small>' + esc(L('筆數', 'Records', 'កំណត់ត្រា')) + '</small></div></div>';
    /* 圖：月＝每天；年＝每月；週＝每天；用第一個指標 */
    var bk = {}, keys = [], m0 = ms[0];
    if (mode === 'year') { for (var mm = 1; mm <= 12; mm++) keys.push(gp.k + '-' + p2(mm)); rows.forEach(function (r) { var k = String(dateOf(r)).slice(0, 7); (bk[k] = bk[k] || []).push(r); }); }
    else if (mode === 'month') { var y = +gp.k.slice(0, 4), mo = +gp.k.slice(5, 7), nd = new Date(y, mo, 0).getDate(); for (var dd = 1; dd <= nd; dd++) keys.push(gp.k + '-' + p2(dd)); rows.forEach(function (r) { var k = String(dateOf(r)).slice(0, 10); (bk[k] = bk[k] || []).push(r); }); }
    else { keys = [gp.k]; bk[gp.k] = rows; }
    var vals = keys.map(function (k) { var a = bk[k] || []; return a.length ? (+(m0 ? m0.v(a, gp) : a.length) || 0) : 0; }), mx = Math.max.apply(null, vals) || 1;
    var chart = keys.length > 1 ? '<div class="ch">' + vals.map(function (v, i) { return '<i class="' + (v ? '' : 'z') + '" style="height:' + Math.max(2, v / mx * 100) + '%" title="' + esc(keys[i] + ' · ' + v) + '"></i>'; }).join('') + '</div><div class="cl"><span>' + esc(keys[0].slice(5)) + '</span><span>' + esc(m0 ? L(m0.zh, m0.en, m0.km) : '') + '</span><span>' + esc(keys[keys.length - 1].slice(5)) + '</span></div>' : '';
    var html = kp + chart + (rows.length ? listTable(rows, cols, open) : '<p class="dn">' + esc(L('這期間沒有紀錄', 'No records in this period', 'គ្មានកំណត់ត្រា')) + '</p>') +
      '<p class="dn">' + esc(open ? L('點一筆看那一筆的明細，再往下看歷史。', 'Tap a row for its detail, then its history.', 'ចុចជួរដើម្បីមើលលម្អិត') : L('這是這期間的全部紀錄。', 'All records in this period.', '')) + '</p>' +
      '<button type="button" data-jump style="border:1px solid var(--line,#e2e8f0);background:var(--card,#fff);border-radius:10px;padding:6px 12px;cursor:pointer">📅 ' + esc(L('把整頁切到這個期間', 'Switch the page to this period', 'ប្តូរទំព័រទៅរយៈពេលនេះ')) + '</button>';
    drillPush((o.title ? L(o.title.zh, o.title.en, o.title.km) + ' · ' : '') + gp.label, html, function (box) {
      box.querySelectorAll('tr.go').forEach(function (tr) { tr.onclick = function () { open(rows[+tr.dataset.ri], { push:drillPush, seq:drillSeq, back:function () { DR.stack.pop(); drShow(); }, close:drClose }, { rows:rows, idx:+tr.dataset.ri }); }; });
      var j = box.querySelector('[data-jump]'); if (j) j.onclick = function () { drClose(); jump(o, gp); };
    });
  }
  function jump(o, gp) {
    var per = o.per; if (!gp || !gp.pick) return; per.mode = gp.pick.m; per.at = gp.pick.at;
    var nav = document.querySelector('.pnav .pmode button[data-m="' + gp.pick.m + '"]');
    if (nav) nav.click(); else if (o.onPick) o.onPick(gp);
    try { (document.querySelector('.pnav') || document.body).scrollIntoView({ block:'start', behavior:'smooth' }); } catch (e) {}
  }
  function periodTable(host, o) {
    if (typeof host === 'string') host = document.getElementById(host);
    if (!host || !o || !o.per) return;
    css();
    var per = o.per, mode = per.mode;
    if (mode === 'day') { if(host.firstChild)host.replaceChildren(); host.__secPeriodMarkup=null; return; }
    var dateOf = o.date || function (r) { return r.date; }, rows = (o.rows || []).filter(function (r) { return r && !r._deleted && /^\d{4}-\d{2}/.test(String(dateOf(r) || '')); });
    var groups = [], idx = {};
    function add(k, label, sub, pick, cur) { var gp = { k:k, label:label, sub:sub || '', list:[], pick:pick, cur:!!cur }; groups.push(gp); idx[k] = gp; return gp; }
    if (mode === 'week') {
      var r = per.range(), d = new Date(r.fromD), today = ymd(new Date());
      for (var i = 0; i < 7; i++) { var k = ymd(d); add(k, k.slice(5), wd(d), { m:'day', at:new Date(d) }, k === today); d.setDate(d.getDate() + 1); }
      rows.forEach(function (x) { var k = String(dateOf(x)).slice(0, 10); if (idx[k]) idx[k].list.push(x); });
    } else if (mode === 'month') {
      var curM = per.key(), seen = {}; rows.forEach(function (x) { seen[String(dateOf(x)).slice(0, 7)] = 1; }); seen[curM] = 1;
      Object.keys(seen).sort().reverse().slice(0, o.maxMonths || 120).forEach(function (k) { add(k, k, '', { m:'month', at:new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, 1) }, k === curM); });
      rows.forEach(function (x) { var k = String(dateOf(x)).slice(0, 7); if (idx[k]) idx[k].list.push(x); });
    } else {
      var curY = per.key(), sy = {}; rows.forEach(function (x) { sy[String(dateOf(x)).slice(0, 4)] = 1; }); sy[curY] = 1;
      Object.keys(sy).sort().reverse().forEach(function (k) { add(k, k, '', { m:'year', at:new Date(+k, 0, 1) }, k === curY); });
      rows.forEach(function (x) { var k = String(dateOf(x)).slice(0, 4); if (idx[k]) idx[k].list.push(x); });
    }
    var ms = o.metrics || [], barIx = o.bar || ms.map(function (_, i) { return i; });
    groups.forEach(function (gp) { gp.vals = ms.map(function (m) { var v = gp.list.length ? m.v(gp.list, gp) : (m.empty != null ? m.empty : null); return v; }); });
    var mx = Math.max.apply(null, groups.map(function (gp) { return barIx.reduce(function (a, i) { return a + (+gp.vals[i] || 0); }, 0); })) || 1;
    var tot = ms.map(function (m, i) { if (m.total === false) return ''; if (typeof m.total === 'function') return m.total(rows.filter(function (x) { return groups.some(function (gp) { return gp.list.indexOf(x) >= 0; }); })); return groups.reduce(function (a, gp) { return a + (+gp.vals[i] || 0); }, 0); });
    var fmt = function (v, m) { if (v == null || v === '') return '—'; return (m.fmt ? m.fmt(v) : esc(String(v))); };
    var title = o.title ? L(o.title.zh, o.title.en, o.title.km) : (mode === 'week' ? L('本週每天', 'Each day this week', 'រៀងរាល់ថ្ងៃសប្តាហ៍នេះ') : mode === 'month' ? L('月別總表', 'By month', 'តាមខែ') : L('年別總表', 'By year', 'តាមឆ្នាំ'));
    var hint = mode === 'week' ? L('點一天看圖表＋明細', 'Tap a day for chart & detail', 'ចុចថ្ងៃដើម្បីមើល') : mode === 'month' ? L('點一個月看圖表＋明細', 'Tap a month for chart & detail', 'ចុចខែដើម្បីមើល') : L('點一年看圖表＋明細', 'Tap a year for chart & detail', 'ចុចឆ្នាំដើម្បីមើល');
    var head = '<tr><th>' + esc(mode === 'week' ? L('日期', 'Date', 'កាលបរិច្ឆេទ') : mode === 'month' ? L('月份', 'Month', 'ខែ') : L('年', 'Year', 'ឆ្នាំ')) + '</th>' + ms.map(function (m) { return '<th style="color:' + (m.color || 'inherit') + '">' + esc(L(m.zh, m.en, m.km)) + '</th>'; }).join('') + '<th class="bc"></th></tr>';
    var body = groups.map(function (gp, gi) {
      var sum = barIx.reduce(function (a, i) { return a + (+gp.vals[i] || 0); }, 0);
      var bar = '<div class="bar" style="width:' + Math.max(4, sum / mx * 100) + '%">' + barIx.map(function (i) { var v = +gp.vals[i] || 0; return v ? '<i style="flex:' + v + ';background:' + (ms[i].color || '#64748b') + '"></i>' : ''; }).join('') + '</div>';
      return '<tr class="pk' + (gp.cur ? ' cur' : '') + (gp.list.length ? '' : ' nod') + '" data-gi="' + gi + '"><td>' + esc(gp.label) + (gp.sub ? ' <small style="font-weight:600;color:var(--ink2,#64748b)">' + esc(gp.sub) + '</small>' : '') + (!gp.list.length && mode === 'week' ? ' <small style="color:#d97706">' + esc(L('無紀錄', 'none', 'គ្មាន')) + '</small>' : '') + '</td>' +
        ms.map(function (m, i) { var v = gp.vals[i], c = m.colorFn ? m.colorFn(v, gp) : (v ? m.color : ''); return '<td' + (c ? ' style="color:' + c + ';font-weight:800"' : '') + '>' + fmt(v, m) + '</td>'; }).join('') + '<td class="bc">' + (gp.list.length ? bar : '') + '</td></tr>';
    }).join('');
    var foot = '<tfoot><tr><td>Σ ' + esc(L('合計', 'Total', 'សរុប')) + '</td>' + ms.map(function (m, i) { return '<td>' + (tot[i] === '' ? '' : fmt(tot[i], m)) + '</td>'; }).join('') + '<td class="bc"></td></tr></tfoot>';
    var trend = '';
    if (groups.length && barIx.length && (mode === 'month' || mode === 'year' || mode === 'week')) {
      var trendGroups = groups.slice(0, mode === 'month' ? 12 : groups.length);
      var peak = Math.max(1, ...trendGroups.map(function(gp){return Math.max(0,...barIx.map(function(i){return Math.max(0,Number(gp.vals[i])||0)}))}));
      trend = '<section class="sp-trend"><h5>'+esc(L('期間圖表','Period chart','ក្រាហ្វតាមរយៈពេល'))+(trendGroups.length<groups.length?' · '+esc(L('最近12個有列出的月份','Latest 12 listed months','12 ខែចុងក្រោយ')):'')+'</h5><div class="sp-legend">'+barIx.map(function(i){return '<span style="color:'+ (ms[i].color||'#64748b') +'">● '+esc(L(ms[i].zh,ms[i].en,ms[i].km))+'</span>'}).join('')+'</div>'+trendGroups.map(function(gp,gi){
        return '<button type="button" class="sp-trend-row" data-trend-gi="'+gi+'"><span>'+esc(gp.label)+'</span><span class="sp-series">'+barIx.map(function(i){var v=Number(gp.vals[i])||0;return '<span class="sp-track"><span class="sp-filltrack"><span class="bar" style="width:'+ (Math.max(0,v)/peak*100) +'%;min-width:0;background:transparent"><i style="width:100%;background:'+(ms[i].color||'#64748b')+'"></i></span></span><b>'+fmt(gp.vals[i],ms[i])+'</b></span>'}).join('')+'</span></button>';
      }).join('')+'</section>';
    }
    var markup = '<div class="sptab"><h4><span>📅 ' + esc(title) + '</span><small style="font-weight:600;color:var(--ink2,#64748b)">' + esc(hint) + '</small></h4>' + trend + '<div class="tw" style="overflow-x:auto"><table><thead>' + head + '</thead><tbody>' + body + '</tbody>' + foot + '</table></div></div>';
    if(host.__secPeriodMarkup!==markup||!host.querySelector('.sptab')){host.innerHTML=markup;host.__secPeriodMarkup=markup;}
    host.setAttribute('data-keynote', 'off');
    host.querySelectorAll('[data-trend-gi]').forEach(function(btn){btn.onclick=function(){var gp=groups[+btn.dataset.trendGi];if(!gp)return;if(o.drill===false)return jump(o,gp);openPeriod(o,gp,mode,dateOf,ms)}});
    host.querySelectorAll('tr.pk').forEach(function (tr) {
      tr.onclick = function () {
        var gp = groups[+tr.dataset.gi]; if (!gp) return;
        if (o.drill === false) return jump(o, gp);
        openPeriod(o, gp, mode, dateOf, ms);
      };
    });
  }
  S.periodTable = periodTable; S.drillPush = drillPush; S.drillSeq = drillSeq; S.drillClose = drClose; S.drillTable = listTable;
})(window);
