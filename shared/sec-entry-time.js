/* Compact daily time and personnel fields shared by the SEC registers. */
(function (g) {
  'use strict';

  const maxPeople = 10;
  const slots = Array.from({ length: 96 }, (_, i) =>
    String(Math.floor(i / 4)).padStart(2, '0') + ':' + String(i % 4 * 15).padStart(2, '0'));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const btn = (attr, text) => '<button type="button" class="sec-entry-action" '+attr+'>'+esc(text)+'</button>';

  function normalize(value) {
    let time = String(value ?? '').trim().normalize('NFKC');
    time = time.replace(/[០-៩]/g, digit => String(digit.charCodeAt(0) - 0x17E0));
    if (/^\d{3,4}$/.test(time)) time = time.padStart(4, '0').replace(/^(\d\d)(\d\d)$/, '$1:$2');
    else if (/^\d{5,6}$/.test(time)) time = time.padStart(6, '0').replace(/^(\d\d)(\d\d)(\d\d)$/, '$1:$2:$3');
    return g.VRTLogScan.time(time, true);
  }

  function timeField(label, value, tr) {
    const manual = value && !normalize(value);
    return '<div class="sec-entry-time" data-entry-time><label class="sec-entry-line"><span>'+esc(label)+'</span>'+
      '<select data-time-slots'+(manual?' hidden':'')+'><option value="">'+esc(tr('選擇時間','Select time','ជ្រើសម៉ោង'))+'</option>'+
      (value&&!manual&&!slots.includes(value)?'<option value="'+esc(value)+'" selected>'+esc(value)+'</option>':'')+
      slots.map(time=>'<option value="'+time+'"'+(time===value?' selected':'')+'>'+time+'</option>').join('')+
      '<option value="custom">'+esc(tr('自訂時間…','Custom time…','ម៉ោងផ្ទាល់ខ្លួន…'))+'</option></select>'+
      '<input data-time-custom type="text" inputmode="numeric" autocomplete="off"'+(manual?'':' hidden')+
      ' value="'+esc(manual?value:'')+'" placeholder="'+esc(tr('例如 0937','e.g. 0937','ឧ. 0937'))+'"></label>'+
      '<div class="sec-entry-time-options" data-custom-tools'+(manual?'':' hidden')+'>'+
      btn('data-time-back',tr('選時段','Choose a slot','ជ្រើសម៉ោង'))+'<small data-time-error role="status"></small></div></div>';
  }

  function intervals({ pairs, labels, multiple, tr }) {
    const [first,second]=labels;
    const render = ([start,end]=[], index=0) =>
      '<div class="sec-entry-item" data-time-pair>'+timeField(first,start,tr)+timeField(second,end,tr)+
      (index?btn('data-entry-remove',tr('移除這組時間','Remove this time pair','លុបគូម៉ោងនេះ')):'')+'</div>';
    return '<div class="sec-entry-group" data-intervals><div data-entry-list>'+pairs.map(render).join('')+'</div>'+
      (multiple?'<template data-entry-template>'+render([],1)+'</template>'+
      btn('data-entry-add',tr('＋ 再加一組時間','＋ Add another time pair','＋ បន្ថែមគូម៉ោង')):'')+'</div>';
  }

  function people({ values, labels, multiple, datalist, tr }) {
    const [nameLabel,idLabel]=labels;
    const render = ({emp='',name=''}={},index=0) => '<div class="sec-entry-item" data-person>'+
      '<label class="sec-entry-line"><span>'+esc(nameLabel)+'</span><input data-person-name value="'+esc(name)+'"></label>'+
      '<label class="sec-entry-line"><span>'+esc(idLabel)+'</span><input data-person-id autocomplete="off"'+
      (datalist?' list="'+esc(datalist)+'"':'')+' value="'+esc(emp)+'"></label>'+
      (index?btn('data-entry-remove',tr('移除此人','Remove this person','លុបអ្នកនេះ')):'')+'</div>';
    return '<div class="sec-entry-group" data-entry-people><div data-entry-list>'+
      (values.length?values:[{}]).map(render).join('')+'</div>'+
      (multiple?'<template data-entry-template>'+render({},1)+'</template>'+
      btn('data-entry-add',tr('＋ 加人員（最多 10 位）','＋ Add a person (max 10)','＋ បន្ថែមអ្នក (អតិបរមា ១០ នាក់)'))+
      '<small data-shared-times hidden>'+esc(tr('這批人員套用到上面的所有時段。','Apply these people to all time pairs above.','អ្នកទាំងនេះប្រើសម្រាប់គូម៉ោងទាំងអស់ខាងលើ។'))+'</small>':'')+'</div>';
  }

  function bind(root, tr) {
    const refresh = () => {
      const add=root.querySelector('[data-entry-people] [data-entry-add]');
      if(add)add.disabled=root.querySelectorAll('[data-person]').length>=maxPeople;
      const hint=root.querySelector('[data-shared-times]');
      if(hint)hint.hidden=root.querySelectorAll('[data-time-pair]').length<2;
    };
    refresh();
    root.addEventListener('click', event => {
      const add=event.target.closest('[data-entry-add]');
      const remove=event.target.closest('[data-entry-remove]');
      const back=event.target.closest('[data-time-back]');
      if(add||remove){
        const group=(add||remove).closest('.sec-entry-group');
        if(remove)remove.closest('.sec-entry-item').remove();
        else if(!add.disabled){
          const list=group.querySelector('[data-entry-list]');
          list.append(group.querySelector('template').content.cloneNode(true));
          list.lastElementChild.querySelector('select,input')?.focus();
        }
        refresh();
      } else if(back) {
        const block=back.closest('[data-entry-time]');
        const picker=block.querySelector('select');
        const value=normalize(block.querySelector('input').value);
        if(value&&!Array.from(picker.options).some(option=>option.value===value))picker.add(new Option(value,value),1);
        picker.value=value;
        toggleCustom(block,false);
        picker.focus();
      }
    });
    root.addEventListener('change', event => {
      if(event.target.matches('[data-time-slots]')&&event.target.value==='custom'){
        const block=event.target.closest('[data-entry-time]');
        const input=block.querySelector('input');
        input.value=event.target.dataset.lastTime||input.value;
        toggleCustom(block,true);
        input.focus();
      } else if(event.target.matches('[data-time-slots]'))event.target.dataset.lastTime=event.target.value;
    });
    root.addEventListener('focusout',event=>{
      if(event.target.matches('[data-time-custom]')&&!event.target.hidden)readTime(event.target.closest('[data-entry-time]'),tr);
    });
  }

  function toggleCustom(block, active) {
    block.querySelector('select').hidden=active;
    block.querySelector('input').hidden=!active;
    block.querySelector('[data-custom-tools]').hidden=!active;
  }

  function readTime(block,tr) {
    const input=block.querySelector('input');
    if(input.hidden)return block.querySelector('select').value;
    const raw=input.value.trim(),value=normalize(raw);
    if(!tr)return raw;
    const invalid=raw&&!value;
    input.setAttribute('aria-invalid',String(Boolean(invalid)));
    block.querySelector('[data-time-error]').textContent=invalid?
      tr('請輸入正確時間，例如 09:37。','Enter a valid time, such as 09:37.','បញ្ចូលម៉ោងត្រឹមត្រូវ ឧ. 09:37។'):'';
    if(value)input.value=value;
    return invalid?null:value;
  }

  function readIntervals(root,tr) {
    const pairs=Array.from(root.querySelectorAll('[data-time-pair]'),pair=>
      Array.from(pair.querySelectorAll('[data-entry-time]'),block=>readTime(block,tr)));
    if(tr&&pairs.some(pair=>pair.includes(null))){
      root.querySelector('[data-time-custom][aria-invalid="true"]:not([hidden])')?.focus();
      return null;
    }
    return pairs;
  }

  function readPeople(root) {
    return Array.from(root.querySelectorAll('[data-person]'),row=>({
      emp:row.querySelector('[data-person-id]').value.trim(),
      name:row.querySelector('[data-person-name]').value.trim()
    }));
  }

  function distinctPeople(values) {
    return values.length<=maxPeople&&new Set(values.map(p=>
      p.emp?'id:'+g.VRTLogScan.staffId(p.emp):'name:'+g.VRTLogScan.token(p.name))).size===values.length;
  }

  g.SECEntryTime={intervals,people,bind,readIntervals,readPeople,distinctPeople};
})(window);
