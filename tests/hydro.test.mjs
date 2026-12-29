import test from 'node:test';
import assert from 'node:assert/strict';
import {cad, cents, difference, selection, fragment, marginalBlock} from '../web/bc-hydro-history/model.mjs';

const bills = [{year:1962, amount:16.25}, {year:1994, amount:61.16}, {year:2003, amount:61.16}, {year:2013, amount:89.0792175}];
const rates = [
  {key:'1958-07-24',blocks:[{end:70,price:.05},{end:295,price:.025},{end:795,price:.009},{end:null,price:.0125}]},
  {key:'2008-10-01-final',blocks:[{end:1350,price:.0546},{end:null,price:.0721}]}
];
test('archive differences use full precision and round only at display', () => {
  const diff = difference(bills[0], bills.at(-1));
  assert.equal(cad(diff.amount), '$72.83');
  assert.equal(diff.ratio.toFixed(2),'5.48');
  assert.equal(diff.percent.toFixed(1),'448.2');
  assert.equal(difference(bills[1],bills[2]).amount,0);
  assert.equal(cad(28.045),'$28.05');
  assert.equal(difference({amount:66.4938},{amount:64.383717}).amount,-2.110083);
});
test('blocks end inclusively and the following kWh changes price', () => {
  for(const [i,expected] of [[1,'5¢'],[70,'5¢'],[71,'2.5¢'],[295,'2.5¢'],[296,'0.9¢'],[795,'0.9¢'],[796,'1.25¢']]) {
    assert.equal(cents(marginalBlock(rates[0],i).price),expected);
  }
  assert.equal(cents(marginalBlock(rates[1],1350).price),'5.46¢');
  assert.equal(cents(marginalBlock(rates[1],1351).price),'7.21¢');
  for(const i of [NaN,0,1.2,-1,Infinity]) assert.equal(marginalBlock(rates[0],i),null);
});
test('real selections round trip, invalid options fall back to the archive limits',()=>{
  const selected = selection('#from=2003&to=1994&view=rates&rate=2008-10-01-final&unit=1351',{rates,bills});
  assert.equal(selected.rate,rates[1]);
  assert.equal(selected.from,bills[2]);
  assert.deepEqual(selection(fragment(selected),{rates,bills}),selected);
  assert.deepEqual(selection('#from=1958&to=9999&view=foo&unit=0&rate=0',{rates,bills}),selection('',{rates,bills}));
  const extended = [...bills,{year:2014,amount:90}];
  assert.equal(selection('',{rates,bills:extended}).to,extended.at(-1));
});
