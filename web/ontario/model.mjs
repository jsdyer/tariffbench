// The clock is always Toronto's. UTC keys keep the two autumn 01:00 readings distinct.
const HOUR = 3600;
const zone = new Intl.DateTimeFormat('en-CA', {
  timeZone:'America/Toronto', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', hourCycle:'h23'
});
const two = n => String(n).padStart(2, '0');
export const clock = n => two(n % 24) + ':00';
export const names = {tou:'Time-of-use', tier:'Tiered', ulo:'Ultra-low overnight'};
const codes = Object.keys(names);
const plus = (x,y) => x + y;
const sum = xs => xs.reduce(plus, 0);

function local(ts) {
  const p = Object.fromEntries(zone.formatToParts(ts*1000).map(x=>[x.type,x.value]));
  const d = p.year+'-'+p.month+'-'+p.day, h = Number(p.hour);
  const midnight = Date.parse(d+'T00:00Z')/1000;
  const offset = (ts-midnight)/HOUR-h;
  const day = new Date(midnight*1000).getUTCDay(), weekday = day%6 !== 0;
  return {ts, d, h, day, weekday, stamp:d+'T'+clock(h)+'-'+two(offset)+':00'};
}
function bounds(key) {
  const [year, m] = key.split('-').map(Number);
  function first(month) {
    const t = Date.UTC(year,month-1,1,5)/1000;
    return t - local(t).h*HOUR;
  }
  return [first(m), first(m+1)];
}
function allHours(key) {
  const [start,end] = bounds(key), rows=[];
  for (let t=start; t<end; t+=HOUR) rows.push(local(t));
  return rows;
}

export function checkEdition(e) {
  for (const [code,bands] of Object.entries({tou:['off','mid','peak'],ulo:['night','off','mid','peak'],tier:['first','next']})) {
    for (const band of bands) {
      const price = e.cents[code][band];
      if (!Number.isFinite(price) || price<=0) throw Error('Check Ontario rate data.');
    }
  }
  for (const [year,days] of Object.entries(e.holidays)) {
    if (new Set(days).size < 10 || !days.every(day=>new Date(year+'-'+day+'T00:00Z').toISOString().startsWith(year+'-'+day+'T')))
      throw Error('Check the Ontario holiday schedule.');
  }
  if (!e.holidays[e.sample.slice(0,4)] || !(e.limit.summer>0 && e.limit.winter>0)) throw Error('Check Ontario thresholds.');
  return e;
}
export function periods(row,edition) {
  const h=row.h, m=Number(row.d.slice(5,7)), winter=m<=4||m>=11;
  const dayOff = !row.weekday || edition.holidays[row.d.slice(0,4)].includes(row.d.slice(5));
  const tou = dayOff || h<7 || h>=19 ? 'off' : ((h<11 || h>=17)===winter ? 'peak' : 'mid');
  const ulo = h<7 || h>=23 ? 'night' : dayOff ? 'off' : h>=16 && h<21 ? 'peak' : 'mid';
  return {tou,ulo};
}

// The optional electric car is always separate from this synthetic load.
export function sample(key) {
  const profile = [.47,.41,.34,.34,.36,.41,.62,.95,1.1,.72,.61,.63,.78,.66,.60,.64,.76,1.11,1.36,1.15,.98,.81,.72,.62];
  return allHours(key).map(r=>({start:r.ts,duration:HOUR,kwh:profile[r.h]+(r.h<7 ? .65 : 0)+(!r.weekday && r.h>=10 && r.h<16 ? .25 : 0)}));
}

// Reject overlaps across the file. Exclude whole local months with gaps or missing holiday data.
export function prepare(readings, edition) {
  if (!readings?.length) throw Error('No consumption intervals found. Choose a usage export for one meter.');
  const byHour = new Map(), months=[], omitted=[];
  let end = -1;
  for (const row of [...readings].sort((x,y)=>x.start-y.start)) {
    const {start,duration,kwh} = row;
    if (!Number.isSafeInteger(start) || start < 946684800 || start >= 4102444800 ||
        !Number.isInteger(duration) || duration<60 || HOUR%duration || start%duration)
      throw Error('Use whole hours or aligned sub-hourly readings, with UTC epoch seconds or an ISO start time.');
    if (!Number.isFinite(kwh) || kwh<0 || kwh>10000) throw Error('Use positive or zero consumption in kWh. Check for net generation or unusual units.');
    if (start<end) throw Error('Duplicate or overlapping intervals. Select one import meter with one reading per interval.');
    end=start+duration;
    const t=start-start%HOUR;
    const hour=byHour.get(t) || {duration:0,kwh:0};
    hour.duration+=duration;
    hour.kwh+=kwh;
    byHour.set(t,hour);
  }
  let key=local(byHour.keys().next().value).d.slice(0,7);
  const last=local(end-end%HOUR-(end%HOUR?0:HOUR)).d.slice(0,7);
  while (key<=last) {
    if (!(key.slice(0,4) in edition.holidays)) omitted.push({key,why:'calendar unavailable'});
    else {
      const hours = allHours(key);
      const gaps=hours.filter(r=>byHour.get(r.ts)?.duration!==HOUR);
      if (gaps.length) omitted.push({key,why:gaps.length+' incomplete hour'+(gaps.length===1?'':'s')+' · first '+gaps[0].stamp.replace('T',' ')});
      else {
        const m=Number(key.slice(5));
        months.push({key,limit:edition.limit[m<=4||m>=11?'winter':'summer'],
          rows:hours.map(r=>({...r,...periods(r,edition),base:byHour.get(r.ts).kwh}))});
      }
    }
    const [y,m]=key.split('-').map(Number);
    key=new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);
  }
  const completeHours = [...byHour.entries()].filter(([,r])=>r.duration===HOUR)
    .map(([ts,r])=>({stamp:local(ts).stamp,kwh:r.kwh}));
  return {months,omitted,completeHours};
}

export function preset(hash) {
  const [key,...rest]=hash.replace(/^#/,'').split('&');
  if (!['overnight','evening','household'].includes(key)) return null;
  const value = new URLSearchParams(rest.join('&')).get('kwh');
  if (value!==null && (!/^\d{1,3}(?:\.\d)?$/.test(value) || Number(value)<=0 || Number(value)>150))
    throw Error('Example unavailable. Use 0.1 to 150 kWh per session, with up to one decimal place.');
  return {mode:key==='household'?'base':'add',start:key==='evening'?17:0,kwh:Number(value||12),duration:2};
}

function checked(s) {
  if (!['base','add','move'].includes(s.mode)) throw Error('Select a scenario.');
  if (s.mode==='base') return;
  if (!/^[0-6]+$/.test(s.days ?? '12345')) throw Error('Choose charging days.');
  if (!Number.isInteger(s.duration) || s.duration<1 || s.duration>8 ||
      !Number.isInteger(s.start) || s.start<0 || s.start+s.duration>24)
    throw Error('Choose a whole-hour session that finishes by midnight.');
  if (!Number.isFinite(s.kwh) || s.kwh<0.1 || s.kwh>150 || Math.abs(Math.round(s.kwh*10)-s.kwh*10)>1e-7)
    throw Error('Enter 0.1 to 150 kWh per session, with up to one decimal place.');
  if (s.mode==='move' && s.start+s.duration>7) throw Error('Choose a destination within 00:00–07:00 to move existing use.');
}

function scenario(rows,s) {
  let sessions=0, changed=0, adjusted=0;
  if (s.mode!=='base') {
    const days = new Map();
    for (const r of rows) {
      if (!(s.days ?? '12345').includes(String(r.day))) continue;
      if (!days.has(r.d)) days.set(r.d,[]);
      days.get(r.d).push(r);
    }
    for (const day of days.values()) {
      const target=day.filter(r=>r.h>=s.start && r.h<s.start+s.duration);
      if (!target.length) throw Error('No such hour on the day the clocks advance. Try a different start time.');
      if (target.length!==s.duration) adjusted++;
      let used=s.kwh;
      if (s.mode==='move') {
        const source=day.filter(r=>r.h>=16 && r.h<21);
        const available=sum(source.map(r=>r.base));
        if (available===0) continue;
        used=Math.min(s.kwh,available);
        for (const r of source) r.kwh=r.base*(1-used/available);
      }
      for (const r of target) r.kwh+=used/target.length;
      changed+=used;
      sessions++;
    }
  }
  return {sessions,changed,adjusted};
}
function priceMonth(month,s,edition) {
  const rows=month.rows.map(r=>({...r,kwh:r.base}));
  const {sessions,changed,adjusted}=scenario(rows,s);
  const costs={tou:0,ulo:0,tier:0}, buckets={tou:{},ulo:{},tier:{}};
  let total=0;
  for (const r of rows) {
    for (const code of ['tou','ulo']) {
      costs[code]+=edition.cents[code][r[code]]*r.kwh/100;
      buckets[code][r[code]]=(buckets[code][r[code]]||0)+r.kwh;
    }
    total+=r.kwh;
  }
  buckets.tier={first:Math.min(month.limit,total),next:Math.max(total-month.limit,0)};
  costs.tier=(buckets.tier.first*edition.cents.tier.first+buckets.tier.next*edition.cents.tier.next)/100;
  return {key:month.key,limit:month.limit,total,sessions,changed,adjusted,costs,buckets,rows};
}
export function compare(months,s,e) {
  checked(s);
  if (!months.length) throw Error('There is no complete month to compare.');
  const priced=months.map(m=>priceMonth(m,s,e));
  const costs={},buckets={},rows=priced.flatMap(p=>p.rows);
  const hours=Array.from({length:24},()=>({baseline:0,usage:0,delta:0}));
  for(const code of codes) {
    costs[code]=sum(priced.map(m=>m.costs[code]));
    buckets[code]={};
    for (const band of Object.keys(e.cents[code])) buckets[code][band]=sum(priced.map(m=>m.buckets[code][band]||0));
  }
  for (const r of rows) {
    const h=hours[r.h]; h.baseline+=r.base; h.usage+=r.kwh;
    h.delta+=r.kwh*(e.cents.ulo[r.ulo]-e.cents.tou[r.tou])/100;
  }
  const sorted=[...codes].sort((a,b)=>costs[a]-costs[b]);
  return {priced,sorted,rows,hours,buckets,costs,total:sum(priced.map(m=>m.total)),
    sessions:sum(priced.map(m=>m.sessions)),adjusted:sum(priced.map(m=>m.adjusted)),changed:sum(priced.map(m=>m.changed))};
}

export function exportHours(rows) {
  return ['start,kWh',...rows.map(r=>r.stamp+','+Number(r.kwh.toFixed(9)))].join('\r\n')+'\r\n';
}

// At night ULO's marginal price is lower than TOU and both tiers. Test 0.1 kWh steps
// by month so an EV that pushes only some months above the threshold is handled.
export function nightCrossover(baseline, trial, e) {
  const {tou,ulo,tier}=e.cents;
  if (!(ulo.night<Math.min(tou.off,tier.first,tier.next)) || trial.sessions===0) return null;
  function wins(kwh) {
    const added=kwh*trial.sessions;
    const night=baseline.costs.ulo+added*ulo.night/100;
    if (night>=baseline.costs.tou+added*tou.off/100) return false;
    let stepped=0;
    baseline.priced.forEach((m,i)=>{
      const energy=m.total+trial.priced[i].sessions*kwh;
      stepped+=(tier.first*Math.min(m.limit,energy)+tier.next*Math.max(0,energy-m.limit))/100;
    });
    return night<stepped;
  }
  if (!wins(150)) return null;
  let a=0,b=1500;
  while (a<b) {
    const mid=Math.floor((a+b)/2);
    if (wins(mid/10)) b=mid;
    else a=mid+1;
  }
  return a/10;
}
