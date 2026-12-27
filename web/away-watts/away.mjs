import {readFile} from '../ontario/read.mjs';
import {sample,group,analyze,pad} from './night.mjs';
const $=k=>document.getElementById(k);
const txt=(k,v)=>$(k).textContent=v;
const node=(tag,t)=>{const x=document.createElement(tag);x.textContent=t;return x};
const number=n=>Math.round(n).toLocaleString('en-CA');
const watts=n=>number(n)+' W';
const time=h=>pad(h)+':00';
const low=v=>Number.isFinite(v)?v.toFixed(1)+'°C':'—';
let rows,days,cfg,selected=2,result,custom,version=0;
function warn(e){$('warn').hidden=false;txt('warn',e.message)}
function urlFor(id,first,last){
 return 'https://api.weather.gc.ca/collections/climate-daily/items?'+new URLSearchParams({f:'json',CLIMATE_IDENTIFIER:id,datetime:first+'/'+last,limit:500,sortby:'LOCAL_DATE'});
}
function inspect(){
 const b=result.bars[selected];
 for(const [i,btn] of [...$('bars').children].entries())btn.setAttribute('aria-pressed',String(i===selected));
 txt('inspect',time(b.h)+' · '+watts(b.watts)+' away'+(b.before===null?'':' · '+watts(b.before)+' home')+
  (b.h?' · '+b.count+' qualifying '+(b.count===1?'rise':'rises'):' · First hour'));
}
function plot(){
 const {bars,matches,watts:average,cost,kwh,delta,good,skipped}=result;
 txt('mean',watts(average));txt('energy',kwh.toFixed(2)+' kWh');txt('cost','$'+cost.toFixed(2));
 const peak=bars.reduce((a,b)=>b.count>a.count||b.count===a.count&&b.rise>a.rise?b:a);
 const n=matches.length;
 txt('headline',peak.count?time(peak.h)+' · '+(peak.count===1?'A jump of ':'A recurring jump of ')+watts(peak.rise):'No jump reached the threshold');
 txt('detail',peak.count?'The draw rose by at least '+$('step').value+' W on '+peak.count+' of '+n+' away mornings at this hour. The headline averages those rises.':'Try a smaller step or inspect the six hours below.');
 const max=Math.max(...bars.map(b=>Math.max(b.watts,b.before||0)),1);
 $('bars').replaceChildren(...bars.map(b=>{
  const btn=node('button',number(b.watts)),plot=node('span','');plot.className='plot';
  for(const val of [b.watts,b.before]){const i=node('i','');i.style.height=(val||0)/max*100+'%';plot.append(i)}
  btn.setAttribute('aria-label',time(b.h)+', away '+watts(b.watts)+(b.before===null?'':', home '+watts(b.before)));
  btn.append(plot,time(b.h));btn.onclick=()=>{selected=b.h;inspect()};return btn;
 }));
 selected=peak.count?peak.h:2;inspect();
 txt('match',good?good+' of '+n+' away mornings compared · '+(Math.abs(delta)<0.5?'No difference to the nearest watt':watts(Math.abs(delta))+(delta>0?' more':' less')+' while away')+'.'+(good<n?' Unmatched mornings remain in the orange bars and totals.':''):'No home comparison. Check the dates, load local lows or choose all home mornings.');
 txt('skips',skipped.length?'Excluded from file · '+skipped.slice(0,3).map(d=>d.date+' ('+d.reason+')').join(', ')+(skipped.length>3?' and '+(skipped.length-3)+' more':''):'No incomplete or clock-change mornings.');
 txt('tip',peak.count?'A regular step suggests a timer. Check the schedule on a device you suspect, then compare another week. Meter data alone cannot identify the appliance.':'Use your away average as a test load in the bill calculator.');
 const w=Math.round(peak.count?peak.rise:average);
 $('carry').href='../#away='+w+'&hours='+(peak.count?1:6);
 txt('carry','Model '+watts(w)+' for '+(peak.count?'1 hour':'6 hours')+' a day →');
 $('pairs').replaceChildren(...matches.map(d=>{
  const tr=node('tr','');
  for(const v of [d.date,low(d.temp),number(d.watts),!d.paired.length?'—':$('place').value==='all'?'All':d.paired[0].date,d.home===null?'—':number(d.home)])tr.append(node('td',v));
  return tr;
 }));
}
function update(){
 $('warn').hidden=true;$('results').hidden=true;
 const id=$('place').value, station=id==='custom'?custom:cfg.stations[id];
 const limit=+$('limit').value,step=+$('step').value;
 $('limitBox').hidden=!station;txt('range',limit+'°C');txt('jump',step+' W');
 if(station) $('station').value=id==='custom'?custom.id:id;
 txt('weather',station?(id==='custom'?'Loaded · '+station.name:'Saved · November 2026 only'):'All complete home mornings. Weather is ignored.');
 $('eccc').href=urlFor(station?$('station').value:cfg.station,'2026-11-01','2026-11-30');
 try{
  result=analyze(days,{first:$('first').value,last:$('last').value,low:station?.lows,limit,step,rate:$('rate').valueAsNumber});
  plot();$('results').hidden=false;
 }catch(e){warn(e)}
}
function setData(data,kind,example){
 const temp=group(data,$('zone').value);
 days=temp;rows=data;version++;$('fetch').disabled=false;
 txt('dataset',kind+' · '+days[0].date+' to '+days.at(-1).date);
 $('place').querySelector('option[value=custom]')?.remove();custom=null;
 $('place').value=example?cfg.station:'all';
 for(const id of ['first','last']){
  const field=$(id);field.min=days[0].date;field.max=days.at(-1).date;
  field.value=example?cfg[id]:days[Math.floor((days.length-1)*(id==='first'?.35:.65))].date;
 }
 update();
}
function example(){
 $('zone').value=cfg.zone;$('step').value=cfg.step;$('limit').value=cfg.limit;$('rate').value=9.1;
 $('lookup').open=false;
 setData(sample(),'Example · simulated electricity, observed lows',true);
}
$('fetch').onclick=async()=>{
 const id=$('station').value.trim().toUpperCase(), token=++version;
 if(!/^\d[A-Z0-9]{6}$/.test(id))return warn(Error('Enter a seven-character Canadian climate ID.'));
 $('fetch').disabled=true;txt('weather','Loading daily lows…');
 try{
  const lows={},start=Date.parse(days[0].date),end=Date.parse(days.at(-1).date),iso=ms=>new Date(ms).toISOString().slice(0,10);
  let name;
  for(let from=start;from<=end;from+=365*86400000){
   const r=await fetch(urlFor(id,iso(from),iso(Math.min(end,from+364*86400000))),{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
   if(token!==version)return;
   if(!r.ok)throw Error();
   const data=await r.json();
   if(data.links?.some(l=>l.rel==='next'))throw Error();
   for(const {properties:p} of data.features){
    const date=p.LOCAL_DATE.slice(0,10);
    if(p.CLIMATE_IDENTIFIER!==id||Object.hasOwn(lows,date))throw Error();
    lows[date]=p.MIN_TEMPERATURE_FLAG?null:p.MIN_TEMPERATURE;name=p.STATION_NAME;
   }
  }
  if(token!==version)return;
  if(!Object.values(lows).some(Number.isFinite))throw Error();
  custom={id,name,lows};
  $('place').querySelector('option[value=custom]')?.remove();
  $('place').add(new Option(name+' · '+id,'custom'));$('place').value='custom';update();
 }catch{if(token===version)txt('weather','Could not load complete results for that station. Previous comparison retained.')}
 finally{if(token===version)$('fetch').disabled=false}
};
$('csv').onclick=()=>{
 const lines=['Local date,Low C,Mean W,Home reference,Home mean W,00 W,01 W,02 W,03 W,04 W,05 W'];
 for(const d of result.matches)lines.push([d.date,d.temp??'',d.watts.toFixed(2),$('place').value==='all'?'All':d.paired[0]?.date||'',d.home?.toFixed(2)??'',...d.values].join(','));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));a.download='away-watts.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
};
async function init(){
 cfg=await (await fetch('./settings.json')).json();
 for(const z of ['Toronto','Vancouver','Edmonton','Regina','Winnipeg','Halifax','Whitehorse','Moncton','Montreal','Iqaluit'])$('zone').add(new Option(z,'America/'+z));
 $('zone').add(new Option('UTC','UTC'));
 $('place').add(new Option('All home mornings','all'));
 for(const [id,t] of Object.entries(cfg.stations))$('place').add(new Option(t.name,id));
 $('zone').onchange=()=>setData(rows,'Same readings · new clock, check dates',false);
 for(const id of ['first','last','place','rate','step','limit'])$(id).oninput=update;
 $('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  try{const data=await readFile(file);setData(data.readings,data.format+' · '+data.readings.length+' readings. Review suggested dates. '+data.quality,false)}
  catch(error){warn(Error(error.message+' Previous data retained.'))}
 };
 $('open').onclick=()=>$('file').click();$('demo').onclick=example;example();
}
init().catch(()=>warn(Error('Could not open the example. Reload this page.')));
