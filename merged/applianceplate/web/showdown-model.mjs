// Use record IDs, never a model pattern. One pattern can have multiple ratings.
export const fridgeTypes = new Set(['Top Freezer','Bottom Freezer','Compact Refrigerator',
  'Side-by-Side','Freezerless and Single Door']);

export function playable(a,b) {
  return [a,b].every(r=>r && fridgeTypes.has(r.type) && Number(r.capacityFt3)>0 &&
    Number.isFinite(r.annualKwh) && r.annualKwh>0) && a.id!==b.id;
}

export function deck(byId,examples) {
  return examples.filter(([a,b])=>playable(byId.get(a),byId.get(b)));
}

export function describe(a,b) {
  if (!playable(a,b)) return null;
  const more = a.annualKwh>b.annualKwh?0:b.annualKwh>a.annualKwh?1:2;
  const gap = Math.abs(Math.round(a.annualKwh*1000)-Math.round(b.annualKwh*1000))/1000;
  const vol=[Number(a.capacityFt3),Number(b.capacityFt3)];
  return {more,gap,sameType:a.type===b.type,ratio:Math.max(...vol)/Math.min(...vol),
    bigger:vol[0]===vol[1]?null:vol[0]>vol[1]?0:1,
    heights:vol.map(v=>Math.cbrt(v/Math.max(...vol))),
    bars:[a,b].map(r=>r.annualKwh/Math.max(a.annualKwh,b.annualKwh))};
}

export function gameLink(ids,answered) {
  return '#fridge='+ids.join(',')+'&view='+(answered?'answer':'play');
}

export function readGame(byId,examples,hash) {
  const q=new URLSearchParams(hash.replace(/^#/,''));
  const [a,b,extra]=(q.get('fridge')||'').split(',');
  const found=playable(byId.get(a),byId.get(b)) && extra===undefined && q.getAll('fridge').length===1;
  const ids=found?[a,b]:examples[0]?.slice(0,2);
  if(!ids)return null;
  const i=examples.findIndex(row=>ids[0]===row[0] && ids[1]===row[1]);
  return {ids,i,invalid:q.has('fridge') && !found,answered:found && q.get('view')==='answer'};
}

export function rateGap(gap,rate) {
  if(!Number.isFinite(rate) || rate<0 || rate>1000)return null;
  return Math.round(gap*rate+1e-8)/100;
}
