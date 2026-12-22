import {checkEdition, sample, prepare, compare, preset, clock, names, nightCrossover, exportHours} from './model.mjs';
import {readFile} from './read.mjs';

const $=id=>document.getElementById(id);
const text=(id,t)=>{$(id).textContent=t;};
const dom=(tag,t,cls)=>{
  const el=document.createElement(tag);
  if (t!=null) el.textContent=t;
  if (cls) el.className=cls;
  return el;
};
const labelMonth=key=>new Date(key+'-01T12:00:00Z').toLocaleDateString('en-CA',{month:'short',year:'numeric',timeZone:'UTC'});
const num=n=>n.toLocaleString('en-CA',{maximumFractionDigits:2});
const money=n=>'$'+Math.abs(n).toFixed(2);
const signed=n=>(Math.abs(n)<.005?'':n<0?'−':'+')+money(n);
const delta=(n,other)=>Math.abs(n)<.005?'the same to the cent as '+other:money(n)+(n<0?' less than ':' more than ')+other;
const appendRow=(id,fields,highlight=-1)=>{
  const tr=dom('tr');
  for (const [i,v] of fields.entries()) {
    const cell=dom(i?'td':'th',v,i===highlight?'cheapest':'');
    if (!i) cell.scope='row';
    tr.append(cell);
  }
  $(id).append(tr);
};
let edition, source, current, sampleSource, version=0;
const bandNames={off:'Off-peak',mid:'Mid-peak',peak:'Peak',night:'Overnight',first:'Tier 1',next:'Tier 2'};

function ranked(result,before,s) {
  const {costs,sorted,changed,total,sessions}=result;
  const [win,next,top]=sorted, gap=costs[next]-costs[win];
  const tie=money(costs[next])===money(costs[win]);
  text('verdict',tie?'A tie to the cent':names[win]+' costs least');
  text('shortPlan',tie ? 'Tied for lowest' : names[win]+' leads');
  text('shortCost',money(costs[win])+' ↓');
  text('caption',money(costs[win])+' for '+num(total)+' kWh.'+
    (tie?' Check the breakdown for both plans.':' That’s '+money(gap)+' less than '+names[next]+'.'));
  $('ranked').replaceChildren();
  for (const code of sorted) {
    const card=dom('div',null,'plan'+(money(costs[code])===money(costs[win])?' low':''));
    const label=dom('div',null,'entry');
    label.append(dom('b',names[code]),dom('strong',money(costs[code])));
    const meter=dom('div',null,'line');
    const bar=dom('div');
    bar.style.width=(costs[top]?costs[code]/costs[top]*100:0)+'%';
    meter.append(bar); card.append(label,meter);
    if (s.mode!=='base') card.append(dom('small',money(before.costs[code])+' originally · '+signed(costs[code]-before.costs[code])+' change'));
    $('ranked').append(card);
  }
  const tip=$('tip');
  tip.replaceChildren();
  if (s.mode==='add') {
    const altStart=s.start===0?Math.min(17,24-s.duration):0;
    const alt=compare(source.selected,{...s,start:altStart},edition);
    tip.append(dom('strong','Same energy at '+clock(altStart)),
      dom('p',names[alt.sorted[0]]+' would lead at '+money(alt.costs[alt.sorted[0]])+'. On ULO you’d pay '+
        delta(alt.costs.ulo-costs.ulo,'at '+clock(s.start))+'.'));
    const kwh=nightCrossover(before,result,edition);
    text('crossover',kwh===null?'Overnight charging up to 150 kWh per session does not put ULO first.':
      kwh===0?'ULO is already lowest before charging.':
        'At midnight, ULO first beats both plans at '+kwh.toFixed(1)+' kWh per session, testing 0.1 kWh steps on these days. This assumes every added kWh falls before 7 am.');
    if (s.duration>7) text('crossover','For the overnight break-even point, choose a session of 7 hours or less.');
  } else if (s.mode==='move') {
    tip.append(dom('strong',num(changed)+' kWh moved across '+sessions+' days'),
      dom('p','The total stays at '+num(total)+' kWh. Tiered pricing is unchanged. On ULO you pay '+delta(costs.ulo-before.costs.ulo,'before')+'.'));
  } else {
    tip.append(dom('strong','What if part of the evening load could move?'),
      dom('p','Choose “Move evening use” to shift electricity out of the 4–9 pm window while keeping total kWh fixed.'));
  }
  $('crossover').hidden=s.mode!=='add';
  text('unitNote',s.mode==='add'? num(before.total)+' kWh at home + '+num(changed)+' kWh for the car.':num(total)+' kWh across '+result.rows.length.toLocaleString('en-CA')+' hours.');
}

function inspect() {
  if (!current) return;
  const index=Number($('hour').value);
  const h=current.hours[index];
  const stamp=clock(index)+'–'+clock(index+1);
  text('picked',stamp);
  $('hour').setAttribute('aria-valuetext',stamp);
  for (const [i,bar] of [...$('bars').children].entries()) bar.classList.toggle('selected',i===index);
  text('readout',stamp+' · '+num(h.usage)+' kWh across the selected days. ULO costs '+delta(h.delta,'TOU')+' for this hour.');
}
function explain(result) {
  let more=0,less=0;
  const max=Math.max(...result.hours.map(h=>h.usage),.001);
  $('bars').replaceChildren();
  $('audit').replaceChildren();
  result.hours.forEach((hour,i)=>{
    const d=hour.delta;
    if (d>0) more+=d;
    else less-=d;
    const column=dom('div',null,'col');
    const bar=dom('div',null,Math.abs(d)<.005?'same':d>0?'dearer':'cheaper');
    bar.style.height=hour.usage?Math.max(1,100*hour.usage/max)+'%':'0';
    const mark=dom('span',Math.abs(d)<.005?'=':d>0?'+':'−');
    column.append(mark,bar);
    column.title=clock(i)+' · '+num(hour.usage)+' kWh · '+signed(d);
    column.onclick=()=>{ $('hour').value=i; inspect(); };
    $('bars').append(column);
    appendRow('audit',[clock(i),num(hour.baseline),num(hour.usage),signed(d)]);
  });
  text('balance','Compared with time-of-use, ULO saves '+money(less)+' overnight and adds '+money(more)+
    ' during costlier hours. Overall, ULO costs '+delta(result.costs.ulo-result.costs.tou,'TOU')+'.');
  inspect();
}
function ledger(result) {
  $('byBand').replaceChildren(); $('byMonth').replaceChildren();
  const order=['tou','tier','ulo'];
  const totals={tou:0,tier:0,ulo:0};
  let ties=0;
  for (const m of result.priced) {
    const min=Math.min(...Object.values(m.costs));
    const wins=order.filter(c=>money(m.costs[c])===money(min));
    if (wins.length===1) totals[wins[0]]++;
    else ties++;
    appendRow('byMonth',[m.key,num(m.total),...order.map(c=>money(m.costs[c]))],wins.length===1?2+order.indexOf(wins[0]):-1);
  }
  text('best',result.priced.length===1?'Tier 1 covers up to '+num(result.priced[0].limit)+' kWh this month. Green marks the lowest cost.':
    'Months with the lowest cost · TOU '+totals.tou+' / Tiered '+totals.tier+' / ULO '+totals.ulo+(ties?' / Ties '+ties:'')+'. A monthly low does not imply you can switch each month.');
  for (const code of order) {
    const head=dom('tr'),th=dom('th',names[code]);
    th.colSpan=4; head.append(th); $('byBand').append(head);
    for (const [band,cents] of Object.entries(edition.cents[code])) {
      const kwh=result.buckets[code][band];
      appendRow('byBand',[bandNames[band],num(kwh),cents.toFixed(1),money(kwh*cents/100)]);
    }
  }
}
function showError(message) {
  text('invalid',message); $('invalid').hidden=!message;
  for (const id of ['totals','profile','breakdown','quick']) $(id).hidden=Boolean(message);
}
function update() {
  if (!source?.months.length) return;
  const mode=$('mode').value;
  $('settings').hidden=mode==='base';
  $('dinner').hidden=mode==='move';
  $('power').hidden=true;
  if (mode==='move' && Number($('duration').value)>7) $('duration').value='7';
  $('duration').lastElementChild.disabled=mode==='move';
  const duration=Number($('duration').value);
  $('start').max=(mode==='move'?7:24)-duration;
  const start=Number($('start').value), kwh=$('kwh').valueAsNumber;
  const time=clock(start)+'–'+(start+duration===24?'24:00':clock(start+duration));
  text('window',time); $('start').setAttribute('aria-valuetext',time);
  $('night').setAttribute('aria-pressed',start===0);
  $('dinner').setAttribute('aria-pressed',start===17);
  $('dinner').disabled=duration>7;
  text('note',mode==='add'?'Use energy drawn from the wall, including charging losses. Check that your charger can deliver the power shown.':
    mode==='move'?'Moves up to the chosen kWh from 4–9 pm into the early hours of that same day. Removes the same fraction from each evening hour.':
    'Only the original hourly readings are included. Choose another scenario above to test a change.');
  text('detail','');
  current=null;
  try {
    source.selected=source.months.filter(m=>!$('month').value||m.key===$('month').value);
    const scenario={mode,start,duration,kwh,days:$('days').value};
    const result=compare(source.selected,scenario,edition);
    const before=mode==='base'?result:compare(source.selected,{mode:'base'},edition);
    current=result;
    ranked(result,before,scenario);
    explain(result); ledger(result); showError('');
    const kw=kwh/duration;
    text('detail',result.sessions+' session'+(result.sessions!==1?'s':'')+' · '+(mode==='move'?'up to ':'')+num(kw)+' kW average. Selected days include holidays.'+
      (result.adjusted?' Clock changes spread the same kWh across the actual hours in '+result.adjusted+' session(s).':''));
    if (mode!=='base' && kw>12) {
      $('power').hidden=false;
      text('power','High charging power. Check your equipment or extend the duration.');
    }
  } catch(e) {showError(e.message);}
}
function mount(dataset,kind,quality='') {
  current=null;
  source=dataset;
  $('desk').hidden=!source.months.length;
  const sample=source===sampleSource;
  $('report').hidden=sample;
  $('reset').hidden=sample;
  text('feed',sample?'Sample household · Ontario':kind+' · In this tab');
  const n=source.months.length;
  text('coverage',n===1?labelMonth(source.months[0].key)+' · '+source.months[0].rows.length+' hours':n+' complete months');
  $('month').replaceChildren();
  if (n>1) $('month').add(new Option('All '+n+' complete months',''));
  for (const m of source.months) $('month').add(new Option(labelMonth(m.key),m.key));
  $('month').disabled=n===1;
  text('count',source.omitted.length+' months excluded · Original hourly CSV');
  text('quality',quality);
  $('skipped').replaceChildren(...source.omitted.map(m=>dom('li',m.key+' · '+m.why)));
  $('report').open=source.omitted.length>0;
  $('extract').disabled=!source.completeHours.length;
  if (!n) problem('No complete calendar month. Check the excluded dates or choose a wider file. You can still export complete hours below.');
}
function apply(s) {
  $('mode').value=s.mode;
  $('kwh').value=s.kwh;
  $('duration').value=s.duration;
  $('days').value='12345';
  $('start').max=22;
  $('start').value=s.start;
  $('hour').value=s.start;
  update();
}
function problem(message='') {
  text('importError',message);
  $('importError').hidden=!message;
}
function restart(hash) {
  version++;
  problem();
  mount(sampleSource,'');
  try { apply(preset(hash)||preset('#overnight')); }
  catch(e) {apply(preset('#household')); problem(e.message+' Showing sample household only.');}
}
function removeFragment() {
  if (location.hash) history.replaceState(null,'',location.pathname);
}
async function upload(file) {
  if (!file) return;
  const token=++version;
  removeFragment(); problem();
  current=null; source=null;
  $('desk').hidden=true;
  $('report').hidden=true;
  $('reset').hidden=false;
  text('feed','Checking file…'); text('coverage','');
  try {
    const {readings,format,quality}=await readFile(file);
    if (token!==version) return;
    mount(prepare(readings,edition),format,quality);
    apply(preset('#household'));
  } catch(e) {
    if (token!==version) return;
    text('feed','File not loaded');
    problem(e.message);
  }
}
function download(rows,name) {
  const url=URL.createObjectURL(new Blob([exportHours(rows)],{type:'text/csv;charset=utf-8'}));
  const a=dom('a'); a.href=url; a.download='ontario-'+name+'.csv'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),15000);
}
async function init() {
  text('loading','Loading the Ontario rate sheet…');
  try {
    const res=await fetch('./edition.json',{credentials:'omit'});
    if (!res.ok) throw Error();
    edition=checkEdition(await res.json());
    sampleSource=prepare(sample(edition.sample),edition);
  } catch {
    text('loading','The Ontario rate sheet did not load. Reload to try again or see the official links below.'); return;
  }
  text('loading','');
  const years=Object.keys(edition.holidays).sort();
  text('calendar','Toronto local time · '+years[0]+'–'+years.at(-1)+' meter dates');
  if (new Date().toISOString().slice(0,10)>edition.reviewBy) {
    const alert=dom('p','Price sheet due for review. Check the current OEB rates before relying on this edition.','alert');
    $('app').prepend(alert);
  }
  for(let n=1;n<=8;n++) $('duration').add(new Option(n+' hour'+(n===1?'':'s'),String(n)));
  for(const id of ['mode','month','days','duration','start','kwh']) $(id).oninput=()=>{removeFragment(); update();};
  $('hour').oninput=inspect;
  $('dinner').onclick=()=>{removeFragment(); $('start').value=17; $('hour').value=17; update();};
  $('night').onclick=()=>{removeFragment(); $('start').value=0; $('hour').value=0; update();};
  $('reset').onclick=()=>{removeFragment(); restart('');};
  $('open').onclick=()=>$('file').click();
  $('file').onchange=()=>{const file=$('file').files[0]; $('file').value=''; upload(file);};
  $('csv').onclick=()=>{ if (current) download(current.rows,$('mode').value); };
  $('extract').onclick=()=>{ if (source) download(source.completeHours,'meter'); };
  $('print').onclick=()=>window.print();
  for (const a of document.querySelectorAll('[data-demo]')) a.onclick=e=>{
    e.preventDefault();
    history.replaceState(null,'',a.hash);
    restart(a.hash);
    $('app').scrollIntoView();
    $('mode').focus({preventScroll:true});
  };
  window.addEventListener('hashchange',()=>{if (/^#(overnight|evening|household)(?:&|$)/.test(location.hash)) restart(location.hash);});
  restart(location.hash);
  $('app').hidden=false;
}
init();
