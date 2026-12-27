const hour=3600;
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
export const pad=n=>String(n).padStart(2,'0');
export function sample(){
 const rows=[];
 // November 1 includes both occurrences of 01:00 in Toronto.
 const first=Date.parse('2026-11-01T04:00Z')/1000;
 for(let i=0;i<721;i++){
  const start=first+i*hour;
  const local=new Date((start-(i<2?4:5)*hour)*1000);
  const d=local.getUTCDate(),h=local.getUTCHours(),home=d<10||d>19;
  const w=90+10*(d%4)+[5,0,0,0,0,10][h%6]+(h===2?300:0)+(home?(h<6?50:390+h*12):0);
  rows.push({start,duration:hour,kwh:w/1000});
 }
 return rows;
}
export function group(readings,zone){
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
 const dateOf=ts=>{
  const p=Object.fromEntries(fmt.formatToParts(ts*1000).map(x=>[x.type,x.value]));
  return [p.year+'-'+p.month+'-'+p.day,+p.hour,+p.minute];
 };
 let end=0;
 const buckets=new Map();
 for(const {start,duration,kwh} of [...readings].sort((a,b)=>a.start-b.start)){
  if(!Number.isSafeInteger(start)||start<946684800||start>=4102444800||!Number.isInteger(duration)||duration<60||hour%duration||start%duration||!(kwh>=0&&kwh<=10000))
   throw Error('Check the dates, energy and interval lengths. Use aligned readings of up to one hour from 2000 through 2099.');
  if(start<end)throw Error('Overlapping readings. Select one meter without duplicate intervals.');
  end=start+duration;
  if(!buckets.size||!buckets.has(start-start%hour))buckets.set(start-start%hour,{seconds:0,kwh:0});
  const b=buckets.get(start-start%hour);b.seconds+=duration;b.kwh+=kwh;
 }
 if(!buckets.size)throw Error('No readings found.');
 const t0=buckets.keys().next().value;
 if(end-t0>732*86400)throw Error('Use a file covering up to two years.');
 const days=new Map();
 const from=dateOf(t0)[0], to=dateOf(end-1)[0];
 for(let ts=Date.parse(from+'T00:00Z')/1000;ts<end+86400;ts+=hour){
  const [date,h,m]=dateOf(ts);
  if(date<from||date>to||h>=6)continue;
  if(m)throw Error('Use a whole-hour time zone.');
  if(!days.has(date))days.set(date,{date,values:[],seen:0});
  const day=days.get(date);day.seen++;
  const b=buckets.get(ts);
  if(b?.seconds===hour)day.values[h]=Math.round(b.kwh*1e6)/1000;
 }
 return [...days.values()].map(d=>({...d,reason:d.seen!==6?'Clock change':d.values.filter(Number.isFinite).length!==6?'Missing intervals':''}));
}
export function analyze(days,{first,last,low,limit,step,rate}){
 if(!first||!last||first>last||first<days[0].date||last>days.at(-1).date)throw Error('Choose the first and last mornings away within the file.');
 if(!(limit>=0&&limit<=20&&step>=1&&step<=1000000&&rate>=0&&rate<=1000))throw Error('Check the temperature tolerance, step size and rate.');
 const marked=d=>d.date>=first&&d.date<=last;
 const usable=days.filter(d=>!d.reason);
 const away=usable.filter(marked),home=usable.filter(d=>!marked(d));
 if(!away.length)throw Error('No complete mornings away. Check the dates, local clock and missing intervals.');
 const matches=away.map(d=>{
  const temps=home.filter(t=>!low||Number.isFinite(low[d.date])&&Number.isFinite(low[t.date])&&Math.abs(low[t.date]-low[d.date])<=limit+1e-9);
  if(low)temps.sort((a,b)=>Math.abs(low[a.date]-low[d.date])-Math.abs(low[b.date]-low[d.date])||a.date.localeCompare(b.date));
  const paired=low?temps.slice(0,1):temps;
  return {...d,temp:low?.[d.date],paired,home:paired.length?mean(paired.map(t=>mean(t.values))):null,watts:mean(d.values)};
 });
 const good=matches.filter(d=>d.home!==null);
 const watts=mean(matches.map(d=>d.watts)),kwh=watts*6*matches.length/1000;
 const bars=Array.from({length:6},(_,h)=>{
  const before=good.length?mean(good.map(d=>mean(d.paired.map(t=>t.values[h])))):null;
  const values=matches.map(d=>d.values[h]);
  const rises=h?matches.map(d=>d.values[h]-d.values[h-1]).filter(v=>v>=step):[];
  return {h,watts:mean(values),before,paired:good.length?mean(good.map(d=>d.values[h])):null,count:rises.length,rise:rises.length?mean(rises):0};
 });
 return {matches,bars,good:good.length,watts,kwh,cost:kwh*rate/100,delta:good.length?mean(good.map(d=>d.watts-d.home)):null,skipped:days.filter(d=>d.reason)};
}
