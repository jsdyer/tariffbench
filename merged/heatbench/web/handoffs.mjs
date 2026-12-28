const areas=new Set('BC AB SK MB ON QC NB NS PE NL YT NT NU'.split(' '));
const tariffAreas=new Set(['BC','MB','SK','NS']);
export const HEAT_KEY='coolcode:tariffbench:heat-v1';

export function rebateURL(code) {
  if(!areas.has(code))return null;
  return '/rebateroutes/?province='+code+'&project=heat-pump&tenure=';
}

export function electricity(inputs,output) {
  if(!output)return null;
  const heat=output.heat;
  const backup=Number(inputs.backupPercent)/100;
  // An existing fuel boiler adds no electricity here. Delivered heat alone
  // cannot tell us the energy carrier of the existing backup system.
  if(inputs.fuel==='delivered' && inputs.backup==='existing' && backup>0) return null;
  const electricBackup=inputs.backup==='electric'||inputs.fuel==='electric';
  const kwh=cop=>heat*((1-backup)/cop+(electricBackup?backup:0));
  const low=kwh(output.copHigh), high=kwh(output.copLow);
  if(!(low>0 && high>=low && high<=8760000)) return null;
  return {low,high};
}

export function heatingMessage(area,loads,now=Date.now()) {
  if(!tariffAreas.has(area)||!loads)return null;
  return {version:1,region:area.toLowerCase(),at:now,low:loads.low,high:loads.high};
}
