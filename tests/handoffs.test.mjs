import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {HEAT_KEY,takeHeating,fridgePair,fridgeLink,compareLoads} from '../web/handoffs.mjs';
const rates=JSON.parse(fs.readFileSync(new URL('../web/rates.json',import.meta.url)));
const heat={at:10,version:1,region:'mb',low:1000,high:2000};
test('heating use must be recent, plausible and consumed once',()=>{
  const memory=new Map();
  const storage={getItem:k=>memory.get(k),removeItem:k=>memory.delete(k)};
  memory.set(HEAT_KEY,JSON.stringify(heat));
  assert.deepEqual(takeHeating(storage,11).loads.map(l=>l.kwh),[1000,2000]);
  assert.throws(()=>takeHeating(storage,11),/expired/);
  for(const edit of [{at:11},{at:-300000},{region:'xx'},{low:0},{high:50},{high:'6000'},{version:2}]){
    memory.set(HEAT_KEY,JSON.stringify({...heat,...edit}));
    assert.throws(()=>takeHeating(storage,10),/expired/);
    assert.equal(memory.size,0);
  }
});
test('catalogue ID matches must be distinct and unambiguous',()=>{
  const a={id:'1',capacityFt3:10,annualKwh:365},b={...a,id:'2',annualKwh:730};
  const lookup=(s,records=[a,b])=>fridgePair(new URLSearchParams(s),{records,capturedAt:'2026-12-01'});
  assert.equal(fridgeLink(a,'mb'),'/tariffbench/applianceplate/?region=mb#compare=1');
  assert.equal(fridgeLink(a,'zz'),null);
  assert.deepEqual(lookup('first=1&second=2').loads.map(r=>r.kwh),[365,730]);
  for(const q of ['first=1','first=1&second=4','first=1&second=1','first=1&first=1&second=2'])assert.throws(()=>lookup(q),/missing/);
  assert.throws(()=>lookup('first=1&second=2',[a,b,b]),/missing/);
});
test('price each annual load separately for the billing days without other manual devices',()=>{
  const scenario={region:'ns',days:30,months:1,baseKwh:500,taxPercent:0,devices:[{name:'Invalid',watts:'',hours:0,quantity:0}]};
  const [plan]=compareLoads(rates,scenario,[{name:'A',kwh:365},{name:'B',kwh:730}]);
  assert.ok(Math.abs(plan.amounts[0]-30*.19128)<1e-8);
  assert.ok(Math.abs(plan.amounts[1]-60*.19128)<1e-8);
});
