import {cad, cents, whole, dateLabel, difference, marginalBlock, selection, fragment} from './model.mjs';

const $ = id => document.getElementById(id);
const archive = JSON.parse($('archive').textContent);
const {bills, rates} = archive;
let state = selection(location.hash, archive);
const billAt = year => bills.find(b => b.year === Number(year));
const rateAt = key => rates.find(r => r.key === key);
const exact = value => '$' + value.toLocaleString('en-CA', {minimumFractionDigits:2, maximumFractionDigits:8});

function options(id, rows, key, label) {
  $(id).replaceChildren(...rows.map(item => new Option(label(item), item[key])));
}
for (const id of ['from','to']) options(id,bills,'year',b => b.year);
options('rate',rates,'key',dateLabel);
for (const bill of bills) {
  const tr = $('rows').insertRow();
  tr.id = 'bill-' + bill.year;
  for (const item of [bill.year, exact(bill.amount), bill.row]) tr.insertCell().textContent = item;
}

const chart = $('chart');
const svg = (tag, attrs, label) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (label) el.textContent = label;
  chart.append(el);
  return el;
};
const left=34, right=12;
const max = Math.ceil(Math.max(...bills.map(b => b.amount)) / 20) * 20;
function plot() {
  const w = chart.clientWidth, h = chart.clientHeight;
  if (!w || !h) return;
  const {from,to} = state;
  const x = year => left+(year-bills[0].year)/(bills.at(-1).year-bills[0].year)*(w-left-right);
  const y = amount => h-24 - amount/max*(h-38);
  chart.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  chart.replaceChildren();
  svg('rect',{x:x(1993.5), y:y(max), width:x(2003.5)-x(1993.5),height:y(0)-y(max),fill:'#245278'});
  for(let tick=0;tick<=max;tick+=20) {
    svg('line',{x1:left, x2:w-right, y1:y(tick), y2:y(tick),stroke:'#49617f','stroke-dasharray':tick?'3 3':'none'});
    svg('text',{x:left-5,y:y(tick)+4,'text-anchor':'end'},'$'+tick);
  }
  for (const year of [bills[0].year,1980,1999,bills.at(-1).year]) {
    svg('text',{x:x(year),y:h-4,'text-anchor':year===bills.at(-1).year?'end':year===bills[0].year?'start':'middle'},String(year));
  }
  const points = bills.map(b => [x(b.year),y(b.amount)].join(',')).join(' ');
  svg('polyline',{points,fill:'none',stroke:'#ffcf62','stroke-width':3,'stroke-linejoin':'round','stroke-linecap':'round'});
  for(const [bill,col,rad] of [[from,'#81ebff',7],[to,'#ffdb82',from===to?3:6]]) {
    const cx=x(bill.year), cy=y(bill.amount);
    svg('line',{x1:cx,x2:cx,y1:cy,y2:y(0),stroke:col,'stroke-dasharray':'4 2'});
    svg('circle',{cx,cy,r:rad,fill:col,stroke:'#112746','stroke-width':2});
  }
  svg('text',{x:x(1998.5),y:y(76),'text-anchor':'middle',class:'freeze'},'Freeze');
}
chart.addEventListener('click', e => {
  const box=chart.getBoundingClientRect();
  const fraction=Math.max(0, Math.min(1, (e.clientX-box.left-left)/(box.width-left-right)));
  state.to=bills[Math.round((bills.length-1)*fraction)];
  update('bills');
});
new ResizeObserver(plot).observe(chart);

function compare() {
  const {from:a, to:b} = state;
  $('from').value = a.year;
  $('to').value = b.year;
  $('first').textContent = cad(a.amount);
  $('second').textContent = cad(b.amount);
  const {amount,percent,ratio} = difference(a,b);
  const direction = amount>0 ? 'more' : 'less';
  const desc = amount ? cad(Math.abs(amount))+' '+direction+' a month' : 'Same monthly cost';
  $('change').textContent = desc + ' · ' + (ratio>=2 ? ratio.toFixed(2)+'× the starting bill' :
    (percent>0?'+':'') + percent.toFixed(1)+'%');
  $('evidence').textContent = 'Sheet1 row ' + a.row + ' (' + a.year + ') gives ' + exact(a.amount) +
    '. Row ' + b.row + ' (' + b.year + ') gives ' + exact(b.amount) + '. The change is ' +
    cad(amount) + ' a month, or ' + percent.toFixed(1) + '%.';
  for (const bill of bills) $('bill-'+bill.year).classList.toggle('selected', bill===a || bill===b);
  const key = [a.year,b.year].join(',');
  for(const btn of document.querySelectorAll('[data-years]')) btn.setAttribute('aria-pressed',btn.dataset.years===key);
  const story = {
    '1994,2003':'Ten years, one price. Every example from 1994 to 2003 was $61.16. BC Hydro confirmed a rate freeze in the 1990s.',
    '2007,2008':'The example fell in 2008, then jumped to $71.33 in 2009. A second, more expensive energy tier appeared in October 2008.'
  };
  $('story').textContent = story[key] ?? 'The bill held at $61.16 for ten straight years. BC Hydro confirmed a rate freeze in the 1990s.';
  plot();
}

function describeRate() {
  const {rate:r,unit} = state;
  const active = marginalBlock(r,unit);
  $('rate').value = r.key;
  $('period').textContent = (r.months===1?'Monthly':'Two-month')+' billing' +
    (r===rates[0] ? ' · This first entry predates today’s structure.' : '.');
  $('unit-price').textContent = active ? cents(active.price)+' for kWh no. '+whole(unit)
    : 'Enter a whole number starting at 1.';
  $('unit').setAttribute('aria-invalid', String(!active));
  document.querySelector('[data-share="rates"]').disabled = !active;
  for(const btn of document.querySelectorAll('[data-rate]')) btn.setAttribute('aria-pressed',btn.dataset.rate===r.key);
  let lower = 1;
  const blocks = [];
  for (const [i,block] of r.blocks.entries()) {
    const start=lower;
    const btn=document.createElement('button');
    btn.type='button';
    const amount=document.createElement('b');
    amount.textContent=cents(block.price);
    const range=block.end ? whole(start)+'–'+whole(block.end) : start===1 ? 'All' : whole(start)+'+';
    btn.append(range+' kWh',amount);
    btn.setAttribute('aria-pressed',String(active===block));
    btn.style.setProperty('--len',100*block.price/Math.max(...r.blocks.map(b => b.price))+'%');
    btn.addEventListener('click',()=>{
      $('unit').value = state.unit = start;
      update('rates');
      $('blocks').children[i].focus({preventScroll:true});
    });
    blocks.push(btn);
    lower=block.end+1;
  }
  $('blocks').replaceChildren(...blocks);
  const fees=[];
  if (r.fixed) fees.push(r.fixed+' charge of $'+r.amount+' per '+(r.per==='day'?'day':'billing period')+'.');
  if (r.minimum) fees.push('Minimum of $'+r.minimum+' per '+(r.months===1?'month':'billing period')+'.');
  if (r.basicMinimum) fees.push('The basic charge is the minimum.');
  if (r.rider) fees.push('Rate rider of '+r.rider+'% before tax.');
  $('fees').textContent = fees.join(' ');
  $('note').textContent = r.note;
  $('note').hidden = !r.note;
  $('entry').textContent = 'Row '+r.row+' (including the header) · '+dateLabel(r)+'. Blocks cover '+(r.months===1?'one month':'two months')+'. '+
    (active ? 'For kWh no. '+whole(unit)+', $'+active.price+' × 100 = '+cents(active.price)+'.' : '') +
    (r===rates[0]?' The first 70 kWh, next 225 and next 500 give breakpoints at 70, 295 and 795 kWh.':'');
}

function update(view) {
  state.view=view;
  if(view==='rates') describeRate();
  else compare();
  if(marginalBlock(state.rate,state.unit)) history.replaceState(null,'',fragment(state));
}
function restore() {
  state = selection(location.hash, archive);
  $('unit').value=state.unit;
  compare();
  describeRate();
  if(state.view==='rates') requestAnimationFrame(()=>$('hydro-rates').scrollIntoView());
}
for (const id of ['from','to']) $(id).addEventListener('change', e=>{
  state[id]=billAt(e.target.value);
  update('bills');
});
$('unit').addEventListener('input', e=>{
  state.unit=e.target.valueAsNumber;
  update('rates');
});
$('rate').addEventListener('change',e=>{
  state.rate=rateAt(e.target.value);
  update('rates');
});
for(const btn of document.querySelectorAll('[data-years]')) btn.addEventListener('click',()=>{
  [state.from,state.to]=btn.dataset.years.split(',').map(billAt);
  update('bills');
});
for (const btn of document.querySelectorAll('[data-rate]')) btn.addEventListener('click',()=>{
  state.rate=rateAt(btn.dataset.rate);
  $('unit').value=state.unit=Number(btn.dataset.unit);
  update('rates');
});
for(const btn of document.querySelectorAll('[data-jump]')) btn.addEventListener('click',()=>{
  $(btn.dataset.jump).focus();
  $(btn.dataset.jump).scrollIntoView();
});
for(const btn of document.querySelectorAll('[data-share]')) btn.addEventListener('click',async()=>{
  const url=new URL(location.href);
  url.search='';
  url.hash=fragment({...state,unit:marginalBlock(state.rate,state.unit)?state.unit:296,view:btn.dataset.share});
  try {
    await navigator.clipboard.writeText(url.href);
    const original=btn.dataset.share==='rates'?'Copy rate link':'Copy comparison link';
    btn.textContent='Link copied';
    setTimeout(()=>btn.textContent=original,1800);
  } catch {
    window.prompt('Copy this link',url.href);
  }
});
document.querySelector('.mast a[href="#hydro-rates"]').addEventListener('click', e=>{
  if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  update('rates');
  $('hydro-rates').focus();
  $('hydro-rates').scrollIntoView();
});
window.addEventListener('hashchange',()=>{if(location.hash.includes('=')) restore();});
// The static bill is readable before the module arrives. Enable inputs only once their handlers are bound.
for (const input of document.querySelectorAll('#hydro-history [data-pending]')) {
  input.disabled = false;
  input.removeAttribute('data-pending');
}
restore();
