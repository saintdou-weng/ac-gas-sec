const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../shared/sec-patrol-operations.js');
const point={id:'A1',label:'Gate',checked:true};
const manual=(date,time,guard,guardId='')=>({date,time,guard,guardId,round:{points:[point]}});
const rule=P.normalizeRule({
  dayStart:'06:00',nightStart:'18:00',
  D:{mode:'hour',min:3},N:{mode:'times',times:'22:00, 01:20, 01:40'}
});

test('counts three separate rounds in a day shift hour, including different guards',()=>{
  const rows=[manual('2026-12-07','07:02','A'),manual('2026-12-07','07:20','B'),manual('2026-12-07','07:40','A')];
  const events=P.actualRounds(rows,[],()=>false);
  const result=P.coverage(rule,'2026-12-07','D',events,'2026-12-07 08:05');
  assert.deepEqual(result.rows.find(r=>r.time==='07:00'),{date:'2026-12-07',time:'07:00',end:'08:00',target:3,actual:3,due:true});
  assert.equal(result.actual,3);
  assert.equal(result.due,3,'06:00 hour has three missing slots, later hours are pending');
});

test('assigns after-midnight rounds to the correct night and applies each round to one scheduled time',()=>{
  const events=P.actualRounds([
    manual('2026-12-07','22:04','A'),manual('2026-12-08','01:30','B')
  ],[],()=>false);
  const result=P.coverage(rule,'2026-12-07','N',events,'2026-12-08 06:15');
  assert.equal(result.actual,2);
  assert.equal(result.met,2);
  assert.equal(result.target,3);
  assert.equal(result.due,1);
  assert.equal(result.rows[1].date,'2026-12-08');
});

test('excludes incomplete rounds and counts matched wand and manual evidence once',()=>{
  const valid=manual('2026-12-07','07:03','Guard A','55');
  const other=manual('2026-12-07','07:03','Guard B','56');
  const incomplete={...manual('2026-12-07','07:15','Guard A'),round:{points:[{...point,checked:false}]}};
  const events=P.actualRounds([valid,{...valid},other,incomplete],[{date:'2026-12-07',start:'2026-12-07 07:03:45',g:'Guard A'}],()=>true);
  assert.deepEqual(events.map(x=>[x.guard,x.source]),[['Guard A','wand'],['Guard B','manual']]);
  assert.equal(P.sameEvent(valid,other),false);
  assert.equal(P.sameEvent(valid,{...valid,guardId:''}),true);
});

test('retains historical rules and rejects invalid settings',()=>{
  assert.equal(P.ruleFor({'2026-12-07':rule},'2026-12-06'),null);
  assert.equal(P.ruleFor({'2026-12-07':rule,'2026-12-08':P.emptyRule()},'2026-12-07'),rule);
  assert.equal(P.normalizeRule({...rule,D:{mode:'times',times:'22:00'}}),null);
  assert.equal(P.normalizeRule({...rule,N:{mode:'hour',min:0}}),null);
  assert.equal(P.validDate('2026-02-30'),false);
});

test('limits hourly targets to the interval selected for a night shift',()=>{
  const config=P.normalizeRule({dayStart:'06:00',nightStart:'18:00',
    D:{mode:'off'},N:{mode:'hour',min:2,from:'22:00',to:'02:00'}});
  const rows=[manual('2026-12-07','21:59','A'),manual('2026-12-07','22:31','A'),
    manual('2026-12-08','00:10','B'),manual('2026-12-08','00:27','A'),manual('2026-12-08','02:00','A')];
  const result=P.coverage(config,'2026-12-07','N',rows,'2026-12-08 01:05');
  assert.equal(result.target,8);
  assert.equal(result.actual,3);
  assert.equal(result.due,3);
  assert.equal(P.shiftContext({'2026-12-07':config},'2026-12-08','00:27').day,'2026-12-07');
});

test('only returns checkpoints assigned to the current shift and guard',()=>{
  const old={id:'old'};
  const day={id:'D',shifts:['D'],guards:[]},night={id:'N',shifts:['N'],guards:['a']};
  const versions={'2026-12-07':{points:[day,night]}};
  assert.deepEqual(P.assignedPoints(versions,'2026-12-06','N','a',[old]),[old]);
  assert.deepEqual(P.assignedPoints(versions,'2026-12-07','D','a',[old]),[day]);
  assert.deepEqual(P.assignedPoints(versions,'2026-12-07','N','a',[old]),[night]);
  assert.deepEqual(P.assignedPoints(versions,'2026-12-07','N','b',[old]),[]);
});

test('one checkpoint can have different guards on day and night shifts',()=>{
  const p={id:'gate',shifts:['D','N'],guardsByShift:{D:['101'],N:['205','309']},guards:['legacy']};
  const plan={teams:{D:['100'],N:['200']},points:[p]};
  const sites={'2026-12-07':plan};
  assert.deepEqual(P.assignedPoints(sites,'2026-12-07','D','101',[]),[p]);
  assert.deepEqual(P.assignedPoints(sites,'2026-12-07','N','101',[]),[]);
  assert.deepEqual(P.assignedPoints(sites,'2026-12-07','N','205',[]),[p]);
  assert.deepEqual(P.shiftIds(plan,'N'),['200','205','309']);
});
