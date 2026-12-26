import {calculate} from './model.mjs';

export const HEAT_KEY = 'coolcode:tariffbench:heat-v1';
export const providers = ['bc','ns','sk','mb'];
const record = /^[0-9]{1,15}$/;
const heatingError = 'This heating estimate is missing or expired. Open Heat Bench and send it again from this tab.';

export function takeHeating(storage, now=Date.now()) {
  try {
    const text=storage.getItem(HEAT_KEY);
    storage.removeItem(HEAT_KEY);
    if (!text || text.length>512) throw Error();
    const {version,at,region,low,high}=JSON.parse(text);
    if (version!==1 || !Number.isSafeInteger(at) || now<at || now-at>300000 ||
        !providers.includes(region) || !Number.isFinite(low) || !Number.isFinite(high) ||
        low<=0 || low>high || high>8760000) throw Error();
    return {kind:'heat',region,loads:[
      {name:'Higher efficiency',kwh:low}, {name:'Lower efficiency',kwh:high}
    ]};
  } catch { throw Error(heatingError); }
}

export function fridgeLink(row,region) {
  return row && record.test(row.id) && Number(row.capacityFt3)>0 && Number.isFinite(row.annualKwh)
    && row.annualKwh>0 && row.annualKwh<10000 && providers.includes(region)
    ? '/tariffbench/applianceplate/?region='+region+'#compare='+row.id : null;
}

export function fridgePair(params,catalogue) {
  const missing = 'The linked models are missing, duplicated or no longer available together. Choose another pair in Appliance Plate.';
  const ids=['first','second'].map(k=>params.get(k));
  if(ids[0]===ids[1] || ['first','second'].some(k=>params.getAll(k).length!==1)) throw Error(missing);
  const loads=ids.map((id,i)=>{
    const rows=catalogue.records.filter(r=>r.id===id);
    if (rows.length!==1 || !fridgeLink(rows[0],'bc')) throw Error(missing);
    const r=rows[0];
    return {name:(i?'B':'A')+' · '+r.brand+' '+r.model+' (#'+r.id+')', kwh:r.annualKwh};
  });
  return {kind:'fridge',ids,loads,edition:catalogue.capturedAt.slice(0,10)};
}

// Run each option against exactly the same household baseline. Device rows in
// the separate sandbox below never influence this two-way comparison.
export function compareLoads(rates,scenario,loads) {
  const results=loads.map(load=>calculate(rates,{...scenario,devices:[
    {name:load.name,watts:load.kwh*1000/(365*24),hours:24,quantity:1}
  ]}));
  return results[0].plans.map((p,i)=>({
    name:p.name, amounts:[p.incremental, results[1].plans[i].incremental]
  }));
}
