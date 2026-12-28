import test from 'node:test';
import assert from 'node:assert/strict';
import {electricity,heatingMessage,rebateURL} from '../web/handoffs.mjs';
const inputs={backupPercent:20,fuel:'gas',backup:'existing'};
const output={heat:10000,copLow:2,copHigh:4};
test('electricity includes resistance backup and excludes the gas share',()=>{
  assert.deepEqual(electricity(inputs,output),{low:2000,high:4000});
  for(const settings of [{fuel:'electric'},{backup:'electric'}]){
    const load=electricity({...inputs,...settings},output);
    assert.ok(Math.abs(load.low-4000)<1e-9 && Math.abs(load.high-6000)<1e-9);
  }
  assert.equal(electricity({...inputs,fuel:'delivered'},output),null);
  assert.equal(electricity(inputs,null),null);
});
test('send only the power range and region where priced',()=>{
  assert.deepEqual(heatingMessage('MB',{low:60,high:120,bill:100},10),{version:1,region:'mb',at:10,low:60,high:120});
  assert.equal(heatingMessage('ON',{low:60,high:120}),null);
  assert.equal(heatingMessage('SK',null),null);
  for(const code of 'BC AB SK MB ON QC NB NS PE NL YT NT NU'.split(' ')){
    assert.equal(rebateURL(code),'/rebateroutes/?province='+code+'&project=heat-pump&tenure=');
  }
  assert.equal(rebateURL('BC&x=1'),null);
});
