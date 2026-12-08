/* Manual time entry and quarter-hour shortcuts for the SEC registers. */
(function (g) {
  'use strict';

  const quickSlots = ['09:00', '13:00', '15:00', '16:00'];
  const slots = Array.from({ length: 96 }, (_, i) =>
    String(Math.floor(i / 4)).padStart(2, '0') + ':' + String(i % 4 * 15).padStart(2, '0'));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

  function normalize(value) {
    let time = String(value ?? '').trim().normalize('NFKC');
    time = time.replace(/[០-៩]/g, digit => String(digit.charCodeAt(0) - 0x17E0));
    if (/^\d{3,4}$/.test(time)) time = time.padStart(4, '0').replace(/^(\d\d)(\d\d)$/, '$1:$2');
    else if (/^\d{5,6}$/.test(time)) time = time.padStart(6, '0').replace(/^(\d\d)(\d\d)(\d\d)$/, '$1:$2:$3');
    return g.VRTLogScan.time(time, true);
  }

  function field({ key, label, value = '', attribute = 'name', tr }) {
    const attr = attribute === 'data-k' ? 'data-k' : 'name';
    const quick = quickSlots.map(time => '<button type="button" class="sec-time-chip" data-time-quick="' + time +
      '" aria-pressed="false">' + time + '</button>').join('');
    return '<div class="sec-entry-time" data-entry-time>' +
      '<label><strong>' + esc(label) + '</strong><input ' + attr + '="' + esc(key) +
      '" type="text" inputmode="numeric" autocomplete="off" data-entry-time-value value="' + esc(value) +
      '" placeholder="' + esc(tr('手打時間，例如 0937', 'Type time, e.g. 0937', 'វាយម៉ោង ឧ. 0937')) + '"></label>' +
      '<div class="sec-time-quick" role="group" aria-label="' + esc(label + ' · ' + tr('快捷時段', 'Time shortcuts', 'ម៉ោងលឿន')) + '">' + quick + '</div>' +
      '<label class="sec-time-other"><span>' + esc(tr('15 分鐘時段', '15-minute slots', 'ចន្លោះ ១៥ នាទី')) + '</span><select data-time-slots>' +
      '<option value="">' + esc(tr('選擇時段', 'Choose a slot', 'ជ្រើសម៉ោង')) + '</option>' +
      slots.map(time => '<option value="' + time + '">' + time + '</option>').join('') + '</select></label>' +
      '<small class="sec-time-error" data-time-error role="status" hidden></small></div>';
  }

  function update(block, tr, commit = false) {
    const input = block.querySelector('[data-entry-time-value]');
    const raw = input.value.trim();
    const value = normalize(raw);
    const invalid = Boolean(raw && !value);
    if (commit && value) input.value = value;
    const err = block.querySelector('[data-time-error]');
    err.textContent = invalid ? tr('請輸入正確的 24 小時時間，例如 09:37。', 'Enter a valid 24-hour time, such as 09:37.', 'បញ្ចូលម៉ោង ២៤ ម៉ោង ឧ. 09:37។') : '';
    err.hidden = !invalid || !commit;
    input.setAttribute('aria-invalid', String(invalid && commit));
    for (const button of block.querySelectorAll('[data-time-quick]')) {
      button.setAttribute('aria-pressed', String(button.dataset.timeQuick === value));
    }
    block.querySelector('[data-time-slots]').value = slots.includes(value) ? value : '';
    return invalid ? input : null;
  }

  function bind(root, tr) {
    const sync = (event, commit) => {
      const input = event.target.closest('[data-entry-time-value]');
      if (input) update(input.closest('[data-entry-time]'), tr, commit);
    };
    root.addEventListener('input', event => sync(event, false));
    root.addEventListener('focusout', event => sync(event, true));
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-time-quick]');
      if (!button) return;
      const block = button.closest('[data-entry-time]');
      block.querySelector('[data-entry-time-value]').value = button.dataset.timeQuick;
      update(block, tr, true);
    });
    root.addEventListener('change', event => {
      if (!event.target.matches('[data-time-slots]')) return;
      const block = event.target.closest('[data-entry-time]');
      block.querySelector('[data-entry-time-value]').value = event.target.value;
      update(block, tr, true);
    });
    root.querySelectorAll('[data-entry-time]').forEach(block => update(block, tr));
  }

  function validate(root, tr) {
    const invalid = Array.from(root.querySelectorAll('[data-entry-time]'), block => update(block, tr, true)).find(Boolean);
    if (invalid) invalid.focus();
    return !invalid;
  }

  const api = { field, bind, normalize, validate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else g.SECEntryTime = api;
})(typeof window === 'undefined' ? globalThis : window);
