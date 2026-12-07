/* VRT 照片標準 v1.0（2026-11-29，Paul：把 PROD 的照片標準給到所有平台分頁）
   同一個物品（消防設備、CCTV、資產、設備、機台…）的照片都照這個規則：
   ・新的實物／樣品／改款照片進來 → 自動變成 ⭐ 主照片；原本的主照片退到「🕘 以前的標準照」，留著不刪。
   ・已經有實物照時再放圖稿（sketch）→ 主照片還是實物照，圖稿排在後面。
   ・歷史照片點「⭐ 設為主照片」就能換回來。
   ・刪除：一次只刪一張，而且要按確認（不會一次刪很多）。
   ・匯出：整個物品的照片打包成 ZIP；匯入：交給各平台的照片表匯入（zip／excel／pdf／word／jpg／msg）。
   資料欄位（全部是加上去的，不動原本的 photos）：
     item.photos      主照片在第一張，其餘是同一時期的其他角度（最多 max 張，預設 4）
     item.photoHist   以前的標準照（新的在前）
     item.photoStage  { 照片代號: 'sketch'|'photo'|'sample'|'revise' }
   不依賴任何平台；畫面文字中英柬三語。 */
(function (g) {
  'use strict';
  if (g.VRTPhotoStd) return;
  var STAGES = ['photo', 'sketch', 'sample', 'revise'];
  var STAGE_TX = {
    sketch: ['🖊 圖稿', '🖊 Sketch', '🖊 គំនូរ'], photo: ['📸 實物', '📸 Photo', '📸 រូបពិត'],
    sample: ['👕 樣品', '👕 Sample', '👕 គំរូ'], revise: ['✂️ 改款', '✂️ Revision', '✂️ កែប្រែ']
  };
  function key(s) { s = String(s || ''); var h = 5381, n = s.length, step = Math.max(1, Math.floor(n / 4000)); for (var i = 0; i < n; i += step) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return 'p' + (h >>> 0).toString(36) + n.toString(36); }
  function arr(x) { return Array.isArray(x) ? x.filter(Boolean) : []; }
  function norm(it) { it.photos = arr(it.photos); it.photoHist = arr(it.photoHist); if (!it.photoStage || typeof it.photoStage !== 'object' || Array.isArray(it.photoStage)) it.photoStage = {}; return it; }
  function stageOf(it, src) { var st = it && it.photoStage && it.photoStage[key(src)]; return STAGES.indexOf(st) >= 0 ? st : 'photo'; }
  function setStage(it, src, st) { norm(it); if (STAGES.indexOf(st) < 0) return; it.photoStage[key(src)] = st; }
  function overflow(it, max) { while (it.photos.length > max) it.photoHist.unshift(it.photos.pop()); }
  /* 放一張新照片。回傳 true＝有放進去；false＝同一張已經有了 */
  function add(it, src, o) {
    o = o || {}; norm(it); var max = o.max || 4, st = STAGES.indexOf(o.stage) >= 0 ? o.stage : 'photo';
    if (!src || it.photos.indexOf(src) >= 0 || it.photoHist.indexOf(src) >= 0) return false;
    it.photoStage[key(src)] = st;
    if (o.old) { it.photoHist.push(src); return true; }   /* 匯出的 _old 檔再匯回來 → 放回以前的標準照 */
    var main = it.photos[0];
    if (!main) it.photos.unshift(src);
    else if (st === 'sketch' && stageOf(it, main) !== 'sketch') it.photos.splice(1, 0, src); /* 已有實物照 → 圖稿排後面 */
    else { it.photos.shift(); it.photoHist.unshift(main); it.photos.unshift(src); }             /* 新主照片，舊的退到以前的標準照 */
    overflow(it, max); return true;
  }
  function setMain(it, src, o) {
    o = o || {}; norm(it); var max = o.max || 4, hi = it.photoHist.indexOf(src), pi = it.photos.indexOf(src);
    if (pi === 0) return false; var formerMain=it.photos[0];
    if (hi >= 0) { it.photoHist.splice(hi, 1); var old = it.photos.shift(); if (old) it.photoHist.unshift(old); it.photos.unshift(src); }
    else if (pi > 0) { it.photos.splice(pi, 1); it.photos.unshift(src); }
    else return false;
    if(it.photoRoles){it.photoRoles[key(src)]='standard';if(formerMain&&formerMain!==src&&it.photoHist.indexOf(formerMain)>=0)it.photoRoles[key(formerMain)]='history';}overflow(it, max); return true;
  }
  function remove(it, src) {
    norm(it); var pi = it.photos.indexOf(src), hi = it.photoHist.indexOf(src);
    if (pi >= 0) it.photos.splice(pi, 1); else if (hi >= 0) it.photoHist.splice(hi, 1); else return false;
    delete it.photoStage[key(src)]; if(it.photoRoles)delete it.photoRoles[key(src)];if(it.photoNotes)delete it.photoNotes[key(src)];return true;
  }
  /* 自動判斷是不是圖稿：白底多、顏色少 */
  function detect(src) {
    return new Promise(function (res) {
      try { var im = new Image(); im.crossOrigin = 'anonymous'; im.onload = function () { try { var c = document.createElement('canvas'); c.width = 48; c.height = 48; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 48, 48); x.drawImage(im, 0, 0, 48, 48); var d = x.getImageData(0, 0, 48, 48).data, wh = 0, sat = 0; for (var i = 0; i < d.length; i += 4) { var r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mn > 225) wh++; sat += mx ? (mx - mn) / mx : 0; } var n = d.length / 4; res(wh / n > 0.55 && sat / n < 0.08 ? 'sketch' : 'photo'); } catch (e) { res('photo'); } }; im.onerror = function () { res('photo'); }; im.src = src; } catch (e) { res('photo'); }
    });
  }
  function compress(file, maxW, q) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { var s = Math.min(1, (maxW || 1280) / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', q || 0.82)); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('photo unreadable')); }; im.src = u;
    });
  }
  /* ── ZIP（不壓縮，給匯出用） ── */
  var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], cen = [], off = 0;
    function le(n, b) { var a = []; for (var i = 0; i < b; i++) a.push((n >>> (8 * i)) & 255); return a; }
    files.forEach(function (f) {
      var nm = enc.encode(f.name), d = f.data, cr = crc32(d);
      var head = [].concat([0x50, 0x4b, 3, 4], le(20, 2), le(0x800, 2), le(0, 2), le(0, 4), le(cr, 4), le(d.length, 4), le(d.length, 4), le(nm.length, 2), le(0, 2));
      parts.push(new Uint8Array(head), nm, d);
      cen.push(new Uint8Array([].concat([0x50, 0x4b, 1, 2], le(20, 2), le(20, 2), le(0x800, 2), le(0, 2), le(0, 4), le(cr, 4), le(d.length, 4), le(d.length, 4), le(nm.length, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(off, 4))), nm);
      off += head.length + nm.length + d.length;
    });
    var cl = cen.reduce(function (n, x) { return n + x.length; }, 0);
    return new Blob(parts.concat(cen, [new Uint8Array([].concat([0x50, 0x4b, 5, 6], le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(cl, 4), le(off, 4), le(0, 2)))]), { type: 'application/zip' });
  }
  async function bytesOf(src) {
    if (/^data:/.test(src)) { var b = atob(src.split(',')[1] || ''), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
    var r = await fetch(src); return new Uint8Array(await r.arrayBuffer());
  }
  function safe(s) { return String(s || 'item').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60); }
  /* items: [{code, item}] → 下載 ZIP。檔名＝編號_main / 編號_2 / 編號_old1（再匯入時照片表會用檔名對編號） */
  async function exportZip(list, name) {
    var files = [], miss = 0;
    for (var k = 0; k < list.length; k++) {
      var it = norm(list[k].item), c = safe(list[k].code);
      var all = it.photos.map(function (p, i) { return [p, i ? c + '_' + (i + 1) : c]; }).concat(it.photoHist.map(function (p, i) { return [p, c + '_old' + (i + 1)]; }));
      for (var j = 0; j < all.length; j++) { try { var u = await bytesOf(all[j][0]); files.push({ name: all[j][1] + (/png/.test(String(all[j][0]).slice(0, 30)) ? '.png' : '.jpg'), data: u }); } catch (e) { miss++; } }
    }
    if (!files.length) return { n: 0, miss: miss };
    var a = document.createElement('a'); a.href = URL.createObjectURL(zip(files)); a.download = safe(name || 'photos') + '.zip'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return { n: files.length, miss: miss };
  }
  /* ── 照片管理視窗 ── */
  function css() {
    if (document.getElementById('vps-css')) return; var s = document.createElement('style'); s.id = 'vps-css';
    s.textContent = '.vps-bg{position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:10000;display:flex;align-items:center;justify-content:center;padding:10px}' +
      '.vps-box{background:#fff;border-radius:14px;max-width:820px;width:100%;max-height:94vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.35);font-size:14px;color:#0f172a}' +
      '.vps-h{padding:12px 16px;border-bottom:1px solid #e2e8f0;font-weight:700;font-size:16px;display:flex;gap:8px;align-items:center}.vps-h small{color:#64748b;font-weight:500}' +
      '.vps-b{overflow:auto;padding:10px 14px;flex:1}.vps-sec{margin:6px 0 12px}.vps-sec h5{margin:4px 0 8px;font-size:13px;color:#334155}' +
      '.vps-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.vps-c{border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#f8fafc;display:flex;flex-direction:column}' +
      '.vps-c.main{border:2px solid #f59e0b;box-shadow:0 0 0 3px #fef3c7}.vps-c img{width:100%;height:130px;object-fit:contain;background:#fff;cursor:zoom-in}' +
      '.vps-t{font-size:12px;padding:4px 6px;display:flex;gap:4px;align-items:center;flex-wrap:wrap}.vps-t .tag{background:#e0e7ff;color:#3730a3;border-radius:6px;padding:1px 6px;cursor:pointer;border:0;font-size:12px}' +
      '.vps-a{display:flex;gap:4px;padding:0 6px 6px}.vps-a button{flex:1;padding:5px 4px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;font-size:12px}.vps-a .del{color:#b91c1c;flex:0 0 34px}' +
      '.vps-f{padding:10px 14px;border-top:1px solid #e2e8f0;display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.vps-f button{padding:8px 14px;border-radius:9px;border:1px solid #cbd5e1;background:#fff;font-weight:600;cursor:pointer}.vps-f .go{background:#1e3a8a;color:#fff;border-color:#1e3a8a}' +
      '.vps-empty{color:#94a3b8;padding:10px;border:1px dashed #cbd5e1;border-radius:10px;text-align:center}.vps-zoom{position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:10001;display:flex;align-items:center;justify-content:center;cursor:zoom-out}.vps-zoom img{max-width:96vw;max-height:94vh}';
    document.head.appendChild(s);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lang() { try { var l = (document.documentElement.lang || localStorage.getItem('sec_lang') || localStorage.getItem('lang') || 'zh').toLowerCase(); return /^km/.test(l) ? 2 : /^en/.test(l) ? 1 : 0; } catch (e) { return 0; } }
  /* o: {title, code, L(zh,en,km), max, compress(file)→Promise<dataUrl>, onChange(item, what), onImport()} */
  function manage(it, o) {
    o = o || {}; norm(it); css();
    var L = o.L || function (zh, en, km) { var i = lang(); return [zh, en, km || en][i] || zh; }, max = o.max || 4;
    var tx = function (st) { var t = STAGE_TX[st] || STAGE_TX.photo; return L(t[0], t[1], t[2]); };
    var bg = document.createElement('div'); bg.className = 'vps-bg'; document.body.appendChild(bg);
    function card(src, where, i) {
      var isMain = where === 'p' && i === 0;var role=(it.photoRoles||{})[key(src)],note=(it.photoNotes||{})[key(src)];
      return '<div class="vps-c' + (isMain ? ' main' : '') + '"><img src="' + esc(src) + '" data-z="1" alt="" loading="lazy">' +
        '<div class="vps-t">' + (isMain ? '<b>⭐ ' + esc(L('主照片', 'Main photo', 'រូបមេ')) + '</b>' : '') + '<button class="tag" data-st="' + where + i + '" title="' + esc(L('點一下換類別', 'Tap to change type', 'ចុចដើម្បីប្ដូរ')) + '">' + esc(tx(stageOf(it, src))) + ' ⇄</button></div>' + (role==='anomaly'?'<div style="font-weight:700;color:#b91c1c">⚠ '+esc(L('異常照','Issue evidence','រូបបញ្ហា'))+'</div>':role==='history'?'<div>'+esc(L('歷史照','History','រូបប្រវត្តិ'))+'</div>':'')+(note?'<div style="overflow-wrap:anywhere">'+esc(note)+'</div>':'')+
        '<div class="vps-a">' + (isMain ? '' : '<button data-main="' + where + i + '">⭐ ' + esc(L('設為主照片', 'Set as main', 'ដាក់ជារូបមេ')) + '</button>') +
        '<button class="del" data-del="' + where + i + '" title="' + esc(L('刪除這一張', 'Delete this photo', 'លុបរូបនេះ')) + '">🗑</button></div></div>';
    }
    function srcOf(ref) { var w = ref[0], i = +ref.slice(1); return w === 'p' ? it.photos[i] : it.photoHist[i]; }
    function changed(what) { try { o.onChange && o.onChange(it, what); } catch (e) { try { console.warn('[photo std]', e); } catch (_) {} } paint(); }
    function paint() {
      bg.innerHTML = '<div class="vps-box"><div class="vps-h">🖼️ ' + esc(o.title || L('照片管理', 'Photos', 'រូបថត')) + ' <small>' + esc(o.code || '') + '</small></div><div class="vps-b">' +
        '<div class="vps-sec"><h5>⭐ ' + esc(L('目前的照片（第一張＝主照片）', 'Current photos (first = main)', 'រូបបច្ចុប្បន្ន')) + ' · ' + it.photos.length + '/' + max + '</h5>' +
        (it.photos.length ? '<div class="vps-g">' + it.photos.map(function (p, i) { return card(p, 'p', i); }).join('') + '</div>' : '<div class="vps-empty">' + esc(L('還沒有照片，按下面「📷 新增照片」', 'No photo yet — tap “📷 Add photo” below', 'មិនទាន់មានរូប')) + '</div>') + '</div>' +
        '<div class="vps-sec"><h5>🕘 ' + esc(L('以前的標準照（不會自動刪）', 'Earlier standard photos (kept)', 'រូបស្តង់ដារមុន')) + ' · ' + it.photoHist.length + '</h5>' +
        (it.photoHist.length ? '<div class="vps-g">' + it.photoHist.map(function (p, i) { return card(p, 'h', i); }).join('') + '</div>' : '<div class="vps-empty">—</div>') + '</div>' +
        '<div style="font-size:12px;color:#64748b">' + esc(L('新的實物／樣品／改款照 → 自動當主照片，舊主照片退到「以前的標準照」；已有實物照時再放圖稿，主照片不變。刪除一次只刪一張。',
          'New real/sample/revision photo becomes main; the old main moves to earlier photos. A sketch never replaces a real photo. Deleting is one photo at a time.',
          'រូបពិតថ្មីក្លាយជារូបមេ រូបចាស់ត្រូវរក្សាទុក។ លុបម្ដងមួយរូប។')) + '</div></div>' +
        '<div class="vps-f"><button data-add="1">📷 ' + esc(L('新增照片', 'Add photo', 'បន្ថែមរូប')) + '</button>' +
        (o.onImport ? '<button data-imp="1">⇧ ' + esc(L('匯入（zip／Excel／PDF／Word／JPG／msg）', 'Import (zip/Excel/PDF/Word/JPG/msg)', 'នាំចូល')) + '</button>' : '') +
        '<button data-exp="1">⬇ ' + esc(L('匯出 ZIP', 'Export ZIP', 'នាំចេញ ZIP')) + '</button><button class="go" data-x="1">' + esc(L('完成', 'Done', 'រួចរាល់')) + '</button></div></div>';
      bg.querySelector('[data-x]').onclick = function () { bg.remove(); };
      bg.querySelectorAll('[data-z]').forEach(function (im) { im.onclick = function () { var z = document.createElement('div'); z.className = 'vps-zoom'; z.innerHTML = '<img src="' + esc(im.src) + '" alt="">'; z.onclick = function () { z.remove(); }; document.body.appendChild(z); }; });
      bg.querySelectorAll('[data-main]').forEach(function (b) { b.onclick = function () { if (setMain(it, srcOf(b.dataset.main), { max: max })) changed('main'); }; });
      bg.querySelectorAll('[data-st]').forEach(function (b) { b.onclick = function () { var s = srcOf(b.dataset.st), cur = stageOf(it, s); setStage(it, s, STAGES[(STAGES.indexOf(cur) + 1) % STAGES.length]); changed('stage'); }; });
      bg.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { if (!confirm(L('確定刪除這一張照片？刪了就沒有了。', 'Delete this one photo? This cannot be undone.', 'លុបរូបនេះមែនទេ?'))) return; if (remove(it, srcOf(b.dataset.del))) changed('delete'); }; });
      bg.querySelector('[data-add]').onclick = function () {
        var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
        i.onchange = async function () { var n = 0; for (var k = 0; k < i.files.length; k++) { try { var d = o.compress ? await o.compress(i.files[k]) : await compress(i.files[k]); if (add(it, d, { max: max, stage: await detect(d) })) n++; } catch (e) {} } if (n) changed('add'); };
        i.click();
      };
      var imp = bg.querySelector('[data-imp]'); if (imp) imp.onclick = function () { bg.remove(); o.onImport(); };
      bg.querySelector('[data-exp]').onclick = async function () { var r = await exportZip([{ code: o.code || 'item', item: it }], (o.code || 'photos') + '_photos'); if (!r.n) alert(L('沒有照片可以匯出', 'No photos to export', 'គ្មានរូប')); };
    }
    paint(); return bg;
  }
  g.VRTPhotoStd = { version: '1.0.0', STAGES: STAGES, key: key, norm: norm, add: add, setMain: setMain, remove: remove, stageOf: stageOf, setStage: setStage, detect: detect, compress: compress, exportZip: exportZip, zip: zip, manage: manage };
})(typeof window !== 'undefined' ? window : globalThis);
