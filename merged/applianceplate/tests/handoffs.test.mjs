import test from 'node:test';
import assert from 'node:assert/strict';
import {nearest,tariffLink,repairLink} from '../web/model.mjs';
const a={id:'1',type:'bottom',capacityFt3:10,annualKwh:400,price:599};
const b={...a,id:'2',capacityFt3:11};
test('closest comparable model is deterministic and never the original',()=>{
  const c={...b,id:'3',annualKwh:399};
  const other=[a,{...b,type:'top'},{...b,capacityFt3:11.1}];
  assert.equal(nearest(other,a,.1),null);
  assert.equal(nearest([...other,b,c],a,.1),c);
  assert.equal(nearest([c,b,{...c,id:'4',capacityFt3:9.8}],a,.1).id,'4');
  assert.equal(nearest([b,{...b,id:'3'}],a,.1),b);
});
test('two public IDs with a supported provider, without prices',()=>{
  assert.equal(tariffLink(a,b,'sk'),'/tariffbench/?region=sk#first=1&second=2');
  for(const row of [a,null,{...b,id:'34&x'}])assert.equal(tariffLink(a,row,'bc'),null);
  assert.equal(tariffLink(a,b,'zz'),null);
});
test('repair comparison preserves A and B, includes only public IDs and accurate ratings',()=>{
  const alt={...b,annualKwh:321.25};
  assert.equal(repairLink(a,alt),'/repairreceipt/#a=1&b=2&oldKwh=400&newKwh=321.25');
  assert.equal(repairLink(alt,a),'/repairreceipt/#a=2&b=1&oldKwh=321.25&newKwh=400');
  for (const row of [null,a,{...b,id:'5&foo'},{...b,id:'012'},{...b,id:'1234567890123'},...[-1,0,NaN,Infinity,1e7,1.2345,'400'].map(annualKwh=>({...b,annualKwh}))]) {
    assert.equal(repairLink(a,row),null);
  }
});
