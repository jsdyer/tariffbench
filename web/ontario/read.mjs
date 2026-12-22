// Read only interval starts, durations, units and consumption. Drop identifiers and charges.
export const maxBytes=32*1024*1024;
const decimal=/^(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/;
function numeric(text, field, signed=false) {
  if (typeof text!=='string' || !(signed ? /^-?\d+$/ : decimal).test(text) || !Number.isFinite(Number(text)))
    throw Error('Missing or invalid '+field+'. Use non-negative meter consumption with no currency symbols.');
  return Number(text);
}
function csvTime(value) {
  if (/^\d{10}$/.test(value)) return Number(value);
  // Fall-back 01:00 is ambiguous without a UTC offset. Require a zone even on regular days.
  const parsed=/^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):[0-5]\d(?::00(?:\.0+)?)?(?:Z|[+-]\d\d:\d\d)$/.exec(value);
  if (!parsed || !Number.isFinite(Date.parse(value)) || new Date(parsed[1]+'T00:00Z').toISOString().slice(0,10)!==parsed[1])
    throw Error('Each start needs an ISO date and a time with Z or a UTC offset. Use the sample CSV as a template.');
  return Date.parse(value)/1000;
}
function cells(line) {
  return line.split(',').map(x=>x.trim().replace(/^"([^"]*)"$/,'$1'));
}
export function readCsv(text) {
  const lines=text.trim().split(/\r?\n/);
  const header=cells(lines.shift()).map(x=>x.toLowerCase()).join(',');
  if (!['start,kwh','start,wh','start,kwh,duration','start,wh,duration'].includes(header))
    throw Error('CSV needs start,kWh or start,Wh with an optional third duration column in seconds. Download the sample to see the format.');
  const expected=header.split(',').length, scale=header.startsWith('start,wh') ? .001 : 1;
  const readings=[];
  for (const line of lines) {
    if (!line.trim()) continue;
    const f=cells(line);
    if (f.length!==expected) throw Error('A CSV row has the wrong number of fields. Use commas between fields and a decimal point for units.');
    readings.push({start:csvTime(f[0]),duration:expected===3?numeric(f[2],'duration'):3600,kwh:numeric(f[1],'energy')*scale});
  }
  return {readings,format:'CSV',quality:''};
}
const children=(el,tag)=>Array.from(el.children).filter(x=>x.localName===tag);
const all=(el,tag)=>Array.from(el.getElementsByTagNameNS('*',tag));
function child(el,name,required=true) {
  const match=children(el,name);
  if (match.length!==1 && (required || match.length)) throw Error('The XML needs one '+name+' per record. Select a Green Button usage file.');
  return match[0];
}
const field=(el,name,required=true)=>child(el,name,required)?.textContent.trim();
function links(item,rel) {
  let parent=item.parentElement;
  while (parent && parent.localName!=='entry') parent=parent.parentElement;
  if (!parent) return [];
  return children(parent,'link').filter(l=>l.getAttribute('rel')===rel)
    .map(l=>(l.getAttribute('href')||'').split(/[?#]/)[0].replace(/\/$/,''));
}
function resource(item,tag) {
  const path=links(item,'self')[0] || links(item,'up')[0] || '';
  return path.match(new RegExp('(?:^|/)'+tag+'/([^/]+)'))?.[1];
}
function readType(doc,blocks) {
  const types=all(doc,'ReadingType'), meters=all(doc,'MeterReading');
  const owners=blocks.map(b=>resource(b,'MeterReading'));
  const ids=new Set(owners);
  if (ids.size!==1 || (meters.length>1 && !owners[0]) || all(doc,'UsagePoint').length>1)
    throw Error('This file has multiple meters or interval channels. Export consumption for one electricity meter.');
  const meter=owners[0] ? meters.find(m=>resource(m,'MeterReading')===owners[0]) : meters[0];
  const typeLink=meter && links(meter,'related').find(url=>/ReadingType\/[^/]+$/.test(url));
  const type=typeLink ? types.find(t=>resource(t,'ReadingType')===typeLink.split('/').pop()) :
    types.length===1 ? types[0] : null;
  if (!type) throw Error('Cannot match the intervals to one ReadingType. Choose a single-meter Green Button electricity export.');
  const required={accumulationBehaviour:'4',accumulationBehavior:'4',commodity:'1',flowDirection:'1',kind:'12'};
  for (const [key,expected] of Object.entries(required)) {
    const v=field(type,key,false);
    if (expected && v!==undefined && v!==expected) throw Error('Use forward electricity consumption only. Net, export, cumulative and demand channels are unsupported.');
  }
  for (const category of all(doc,'ServiceCategory')) if (field(category,'kind')!=='0')
    throw Error('Only electricity usage is supported.');
  if (field(type,'uom')!=='72') throw Error('Choose electric energy intervals in watt-hours (ESPI unit 72). Power readings in watts cannot be priced.');
  const exponent=numeric(field(type,'powerOfTenMultiplier'),'powerOfTenMultiplier',true);
  if (exponent < -12 || exponent > 6) throw Error('Unexpected Green Button unit multiplier.');
  return {scale:10**(exponent-3),quality:field(type,'defaultQuality',false)};
}
export function readXml(text) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('XML with a DTD or entities is unsupported.');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if (all(doc,'parsererror').length) throw Error('Invalid XML. Select the uncompressed Green Button usage XML file.');
  const blocks=all(doc,'IntervalBlock');
  if (!blocks.length) throw Error('No interval blocks. Download your hourly electricity usage from the utility.');
  const type=readType(doc,blocks), readings=[], flags=new Set();
  for (const block of blocks) {
    for (const r of children(block,'IntervalReading')) {
      const p=child(r,'timePeriod');
      const start=numeric(field(p,'start'),'start'),duration=numeric(field(p,'duration'),'duration');
      const kwh=numeric(field(r,'value'),'energy')*type.scale;
      readings.push({start,duration,kwh});
      const quality=children(r,'ReadingQuality').map(q=>field(q,'quality',false));
      for (const code of quality.length ? quality : [type.quality]) {
        if (flags.size<10) flags.add(/^\d{1,3}$/.test(code)?code:'unspecified');
      }
    }
  }
  return {readings,format:'Green Button XML',quality:'Meter quality codes seen · '+[...flags].join(', ')+'. Values may include estimates. Check with the utility.'};
}
export async function readFile(file) {
  if (file.size>maxBytes || !file.size) throw Error('Choose a non-empty XML or CSV file up to 32 MiB. Try a shorter export.');
  const text=(await file.text()).trim();
  if (text.startsWith('PK')) throw Error('Extract the XML or CSV from the ZIP first.');
  return text.startsWith('<')? readXml(text):readCsv(text);
}
