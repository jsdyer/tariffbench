import test from'node:test';import assert from'node:assert/strict';import{calculate,csv,costSeries}from'../web/model.mjs';
const s={fuel:'oil',annualUnits:1000,spaceHeatPercent:100,efficiency:80,fuelPrice:1.5,electricPrice:.2,copLow:2,copHigh:4,backupPercent:0,backup:'electric',installationCost:10000,maintenanceDifference:0,weatherFactor:1};
test('delivered oil heat and COP costs are dimensionally correct',()=>{const r=calculate(s);assert.equal(r.heat,8488);assert.equal(r.baseline,1500);assert.equal(r.lowCost,424.40000000000003);assert.equal(r.highCost,848.8000000000001)});
test('100% existing backup preserves baseline regardless COP',()=>{const r=calculate({...s,backupPercent:100,backup:'existing'});assert.equal(r.lowCost,r.baseline);assert.equal(r.paybackLow,null)});
test('electric resistance uses 100% efficiency and actual heat share',()=>{const r=calculate({...s,fuel:'electric',annualUnits:20000,fuelPrice:.2,spaceHeatPercent:60});assert.equal(r.heat,12000);assert.equal(r.baseline,2400)});
test('zero prices and heat are valid; missing, inverted and negative quantities fail',()=>{assert.equal(calculate({...s,annualUnits:0}).baseline,0);assert.equal(calculate({...s,fuelPrice:0}).baseline,0);for(const patch of[{annualUnits:''},{copLow:5,copHigh:2},{annualUnits:-1},{weatherFactor:Infinity}])assert.throws(()=>calculate({...s,...patch}))});
test('weather scaling and maintenance flow into output',()=>{const a=calculate(s),b=calculate({...s,weatherFactor:1.2,maintenanceDifference:80});assert.ok(Math.abs(b.lowCost-a.lowCost*1.2-80)<1e-8)});
test('unknown labels cannot become spreadsheet formulas',()=>{assert.ok(csv(s,calculate(s)).startsWith('field,value\n'));assert.ok(!csv(s,calculate(s)).includes('undefined'))});

test('cost chart labels each COP endpoint and keeps the same scale for monthly averages',()=>{
  const r=calculate(s);
  const year=costSeries(r),month=costSeries(r,true);
  assert.deepEqual(year.map(row=>row.value),[r.baseline,r.highCost,r.lowCost,r.resistance]);
  assert.deepEqual(year.slice(1,3).map(row=>row.label),['Heat pump · COP 2','Heat pump · COP 4']);
  assert.deepEqual(month,year.map(row=>({...row,value:row.value/12})));
  assert.equal(costSeries(calculate({...s,copHigh:2})).length,3);
});
test('cost chart handles zero demand and totals below zero',()=>{
  const zero=costSeries(calculate({...s,annualUnits:0}));
  assert.ok(zero.every(row=>row.size===0 && row.start===0 && row.zero===0));
  const mixed=costSeries(calculate({...s,maintenanceDifference:-600}));
  assert.ok(mixed[2].value<0 && mixed[2].start===0 && mixed[2].size===mixed[2].zero);
  assert.ok(mixed[1].value>0 && mixed[1].start===mixed[1].zero);
  assert.ok(mixed.every(row=>row.start>=0 && row.size>=0 && row.start+row.size<=100.00001));
});
