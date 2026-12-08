const test=require('node:test');
const assert=require('node:assert/strict');
const A=require('../shared/sec-access-model');
const d='2026-12-07',d2='2026-12-08';
const visit=(time,end)=>A.applyVisit({kind:'vehicle',plate:'2AB-9090',emp:'0012',inDate:d,inTime:time,outDate:d,outTime:end});

test('completed visits stay one row and multiple visits by the same person stay distinct',()=>{
  const first=visit('09:01','09:50'),next=visit('11:30','14:17');
  assert.equal(A.match(first,next),false);
  assert.equal(A.match(first,{kind:'vehicle',plate:'2AB9090',emp:'12',date:d,dir:'in',time:'09:01:00'}),true);
  assert.deepEqual(A.stamps(first),{inDate:d,inTime:'09:01',outDate:d,outTime:'09:50'});
});
test('historical unpaired events are preserved and exact duplicate sides are hidden',()=>{
  const start={kind:'vehicle',plate:'2AB9090',emp:'12',date:d,dir:'in',time:'09:01'};
  const end={...start,dir:'out',time:'09:50'};
  const uncertain={...end,time:'09:51'};
  assert.deepEqual(A.distinctRows([start,end]),[start,end]);
  const row=visit('09:01','09:50');
  assert.deepEqual(A.distinctRows([start,end,uncertain,row]),[uncertain,row]);
});
test('overnight records are searchable on either date without changing the start date',()=>{
  const row=A.applyVisit({kind:'wh',place:'finished',emp:'12',inDate:d,inTime:'23:00',outDate:d2,outTime:'00:30'});
  assert.equal(A.chronological(row),true);
  assert.equal(A.chronological({...row,outDate:d}),false);
  assert.equal(A.within(row,{from:d2,to:d2}),true);
  assert.deepEqual(A.stamps({kind:'gen',date:d,start:'23:00',end:'01:00'}),{inDate:d,inTime:'23:00',outDate:d2,outTime:'01:00'});
});

test('the same forklift movement in Factory A and Factory B is tracked separately',()=>{
  const event={kind:'fk',plate:'1',emp:'0012',date:d,dir:'in',time:'09:00'};
  const factoryB={...event,place:'factoryB'};
  assert.equal(A.forkliftFactory(event),'factoryA');
  assert.equal(A.match(event,{...event,place:'factoryA'}),true);
  assert.equal(A.match(event,factoryB),false);
});
