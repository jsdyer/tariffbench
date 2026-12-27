import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {group,analyze,sample} from '../web/away-watts/night.mjs';
const c=JSON.parse(fs.readFileSync('web/away-watts/settings.json'));
const rows=sample(),days=group(rows,c.zone);
const opt={...c,rate:9.1,low:c.stations[c.station].lows};
test('The overnight clock omits the long night and finds ten repeated steps',()=>{
 const x=analyze(days,opt);
 assert.equal(days.length,30);assert.equal(x.skipped.length,1);
 assert.equal(x.skipped[0].reason,'Clock change');
 assert.equal(x.bars[2].count,10);assert.equal(x.bars[2].rise,300);
 assert.equal(x.watts,159.5);assert.equal(x.good,10);
 assert.equal(x.kwh,9.57);assert.equal(x.delta,-48);
 assert.ok(Math.abs(x.cost-.87087)<.00001);
});
test('A gap excludes its morning. An unmatched low excludes only the pairing',()=>{
 const x=analyze(group(rows.filter(r=>r.start!==Date.parse('2026-11-11T07:00Z')/1000),c.zone),{...opt,low:{},step:301});
 assert.equal(x.matches.length,9);assert.equal(x.good,0);assert.equal(x.delta,null);
 assert.equal(x.bars[2].count,0);assert.equal(x.skipped.length,2);
 assert.equal(analyze(days,{...opt,low:undefined}).matches[0].paired.length,19);
});
test('Quarter hours retain energy. Reject duplicate readings and inverted periods',()=>{
 const split=rows.flatMap(r=>[0,1,2,3].map(i=>({kwh:r.kwh/4,duration:900,start:r.start+i*900})));
 assert.deepEqual(group(split,c.zone),days);
 assert.throws(()=>group([...rows,rows[0]],c.zone),/Overlapping/);
 assert.throws(()=>analyze(days,{...opt,last:days[0].date}),/first/);
 const ts=Date.parse('2026-03-08T05:00Z')/1000;
 assert.equal(group(Array.from({length:5},(_,i)=>({start:ts+3600*i,kwh:1,duration:3600})),c.zone)[0].reason,'Clock change');
});
