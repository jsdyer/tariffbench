import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkEdition, sample, prepare, compare, preset, periods, nightCrossover, exportHours} from '../web/ontario/model.mjs';
import {readCsv} from '../web/ontario/read.mjs';

const file=name=>readFileSync(new URL('../web/ontario/'+name,import.meta.url),'utf8');
const e=checkEdition(JSON.parse(file('edition.json')));
const s=sample(e.sample), months=prepare(s,e).months;
const select=(key,mm=months)=>compare(mm,preset('#'+key),e);
const approx=(v,w)=>assert.ok(Math.abs(v-w)<1e-7,v+' differs from '+w);

test('November sample remains reproducible by calendar and CSV on both sides of fall-back',()=>{
  const home=select('household');
  assert.equal(home.rows.length,721);
  assert.equal(home.rows[1].stamp,'2026-11-01T01:00-04:00');
  assert.equal(home.rows[2].stamp,'2026-11-01T01:00-05:00');
  assert.equal(exportHours(home.rows).replaceAll('\r',''),file('sample.csv'));
  const imported=prepare(readCsv(file('sample.csv')).readings,e);
  assert.equal(imported.months.length,1);
  approx(select('household',imported.months).total,665.56);
  assert.match(file('index.html'),/665\.56 kWh/);
});

test('At fixed wall kWh, competing plans win at 5 pm and midnight',()=>{
  const home=select('household'),night=select('overnight'),day=select('evening');
  assert.equal(night.sessions,21);
  assert.equal(night.changed,252);
  approx(night.total,917.56); approx(day.total,night.total);
  assert.equal(night.sorted[0],'ulo'); assert.equal(day.sorted[0],'tier');
  assert.equal(day.costs.tier.toFixed(2),'102.77');
  assert.equal(night.costs.ulo.toFixed(2),'98.36');
  approx(day.costs.ulo-night.costs.ulo,85.68);
  approx(night.costs.tou-home.costs.tou,252*.091);
  approx(night.hours.reduce((a,h)=>a+h.delta,0),night.costs.ulo-night.costs.tou);
  const threshold=nightCrossover(home,night,e);
  assert.equal(select('overnight&kwh='+threshold.toFixed(1)).sorted[0],'ulo');
  assert.notEqual(select('overnight&kwh='+(threshold-.1).toFixed(1)).sorted[0],'ulo');
});

test('Observed dates, winters, summer peak boundaries, weekend and night',()=>{
  function rate(d,h,weekday=true){return periods({d,h,weekday},e);}
  assert.deepEqual(rate('2026-12-28',17),{tou:'off',ulo:'off'});
  assert.deepEqual(rate('2026-12-28',23),{tou:'off',ulo:'night'});
  assert.deepEqual(rate('2026-11-03',11),{tou:'mid',ulo:'mid'});
  assert.deepEqual(rate('2026-06-03',11),{tou:'peak',ulo:'mid'});
  assert.deepEqual(rate('2026-06-03',18),{tou:'mid',ulo:'peak'});
  assert.deepEqual(rate('2026-06-03',21),{tou:'off',ulo:'mid'});
  assert.deepEqual(rate('2026-06-03',16),{tou:'peak',ulo:'peak'});
  assert.deepEqual(rate('2026-06-03',7),{tou:'mid',ulo:'mid'});
  assert.deepEqual(rate('2026-12-19',17,false),{tou:'off',ulo:'off'});
  const modified=structuredClone(e);modified.holidays['2026'].pop();
  assert.throws(()=>checkEdition(modified),/holiday schedule/);
});

test('Moving evening consumption keeps energy fixed and never exceeds available kWh',()=>{
  const home=select('household');
  const move=compare(months,{mode:'move',start:2,kwh:150,duration:4,days:'24'},e);
  assert.equal(move.sessions,8);
  approx(move.total,home.total);approx(move.costs.tier,home.costs.tier);
  assert.ok(move.changed<8*150);
  assert.ok(move.rows.every(r=>r.kwh>=0));
  assert.ok(move.rows.filter(r=>r.day===2 && r.h>=16 && r.h<21).every(r=>r.kwh===0));
  assert.throws(()=>compare(months,{mode:'move',start:6,kwh:1,duration:2},e),/07:00/);
});

test('Missing intervals, duplicates and a whole missing month never become zero',()=>{
  const d=prepare([...s.slice(0,3),...s.slice(4),...sample('2027-01')],e);
  assert.deepEqual(d.omitted.map(m=>m.key),['2026-11','2026-12']);
  assert.match(d.omitted[0].why,/1 incomplete hour/);
  assert.equal(d.months.length,1);
  assert.equal(d.months[0].key,'2027-01');
  assert.equal(prepare(sample('2024-12'),e).omitted[0].why,'calendar unavailable');
  assert.throws(()=>prepare([...s,s[0]],e),/overlapping/);
  assert.throws(()=>prepare([{...s[0],kwh:-1}],e),/net generation/);
  assert.throws(()=>prepare([{...s[0],duration:7200}],e),/aligned/);
});

test('Quarter-hour watt hours, sorting, omitted incomplete hours and invalid CSV',()=>{
  const start=s[0].start;
  const readings=readCsv('start,Wh,duration\n'+[3,2,0,1,4].map(i=>[start+i*900,25,900].join(',')).join('\n')).readings;
  const d=prepare(readings,e);
  approx(d.completeHours[0].kwh,.1);
  assert.equal(d.completeHours.length,1);
  assert.throws(()=>readCsv('date,kWh\n2026-11-01,3'),/CSV/);
  assert.throws(()=>readCsv('start,kWh\n2026-11-01T01:00,2'),/ISO/);
  assert.throws(()=>readCsv('start,kWh\n2026-02-30T07:00Z,2'),/ISO/);
  assert.throws(()=>readCsv('start,kWh\n2026-09-30T00:00Z,'),/energy/);
  assert.throws(()=>readCsv('start,kWh\n2026-09-30T00:00Z,-2'),/energy/);
});

test('Daily charge survives a spring transition and corrects duration',()=>{
  const march=prepare(sample('2026-03'),e).months;
  assert.equal(march[0].rows.length,743);
  const sim={...preset('#overnight'),duration:3,days:'0123456'};
  const trial=compare(march,sim,e);
  assert.equal(trial.adjusted,1); assert.equal(trial.sessions,31);
  approx(trial.total-select('household',march).total,31*12);
  assert.throws(()=>compare(march,{...sim,start:2,duration:1},e),/clock/);
});

test('Seasonal tier resets at every month and UTC timestamps stay local',()=>{
  const mm=prepare([...sample('2026-04'),...sample('2026-05')].map(r=>({...r,kwh:1})),e).months;
  const bill=select('household',mm);
  assert.deepEqual(mm.map(m=>m.limit),[1000,600]);
  approx(bill.costs.tier,(720+600)*.112+144*.132);
  assert.deepEqual(bill.buckets.tier,{first:1320,next:144});
});

test('Sample car links accept wall energy in tenths only',()=>{
  assert.equal(preset('#evening&kwh=12.5').kwh,12.5);
  assert.equal(preset('#overnight&kwh=150.0').kwh,150);
  assert.equal(preset('#format'),null);
  for (const n of ['0','0.01','-1','150.1','NaN','2e1']) assert.throws(()=>preset('#overnight&kwh='+n));
  assert.throws(()=>compare(months,{...preset('#evening'),duration:8},e));
});
