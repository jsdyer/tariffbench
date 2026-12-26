import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deck,describe,gameLink,playable,rateGap,readGame} from '../web/showdown-model.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../web/'+file,import.meta.url)));
const byId=new Map(read('sample.json').records.map(row=>[row.id,row]));
const games=read('settings.json').games;
const [a,b]=games[0].slice(0,2).map(id=>byId.get(id));

test('all seven rounds use the correct reviewed ratings on the offline sample',()=>{
  assert.deepEqual(deck(byId,games),games);
  assert.deepEqual(games.map(([x,y])=>[x,y].map(id=>byId.get(id).annualKwh)),
    [[329,285],[646,762],[226,226],[368,452],[439,298],[125,329],[799,362]]);
  const rounds=games.map(([x,y])=>describe(byId.get(x),byId.get(y)));
  assert.deepEqual(rounds.map(r=>r.more),[0,1,2,1,0,1,0]);
  assert.equal(rounds[0].bigger,1);
  assert.equal(rounds[0].ratio,11.8/4.4);
  assert.equal(rounds[0].bars[1],285/329);
  assert.equal(rounds[0].gap,44);
  assert.equal(rounds[3].bigger,null);
  assert.equal(rounds[3].gap,84);
  assert.equal(describe(b,a).more,1);
});

test('links keep both IDs in order, including custom pairs',()=>{
  for(const answered of [true,false]) {
    const ids=[b.id,a.id];
    assert.deepEqual(readGame(byId,games,gameLink(ids,answered)),{ids,i:-1,answered,invalid:false});
  }
  assert.equal(readGame(byId,games,'').answered,false);
  assert.equal(readGame(byId,games,gameLink([a.id,b.id],true)).i,0);
});
test('missing and ambiguous pairs never reveal a different answer',()=>{
  for(const query of ['bad,1',a.id+','+a.id,[a.id,b.id,b.id].join(','),a.id+','+b.id+'&fridge=1,2']) {
    const state=readGame(byId,games,'#fridge='+query+'&view=answer');
    assert.ok(state.invalid && !state.answered && state.i===0);
  }
  const subset=new Map(byId);
  subset.delete(a.id);
  assert.equal(deck(subset,games).length,5);
  assert.equal(readGame(subset,[],'#fridge=nonexistent'),null);
  for(const row of [a,undefined,{...a,id:'x',type:'Upright Freezer'},
    {...a,id:'x',capacityFt3:'0'},{...a,id:'x',annualKwh:Infinity}]) {
    assert.ok(!playable(a,row));
    assert.equal(describe(a,row),null);
  }
});
test('the difference uses cents per kWh and rounds only at the end',()=>{
  assert.equal(rateGap(44,15),6.6);
  assert.equal(rateGap(44,20),8.8);
  assert.equal(rateGap(0,15),0);
  assert.equal(rateGap(1,12.5),0.13);
  for(const v of [-1,NaN,1001])assert.equal(rateGap(44,v),null);
});
