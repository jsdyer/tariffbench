import {compareLoads} from './handoffs.mjs';
const $=id=>document.getElementById(id);
const el=(tag,text,css)=>{
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  if(css) node.className=css;
  return node;
};
const money=v=>v.toLocaleString('en-CA',{style:'currency',currency:'CAD'});
const energy=v=>v.toLocaleString('en-CA',{maximumFractionDigits:2});
let request;
export function showError(message) {
  request=null;
  $('return-comparison').hidden=true;
  const root=$('side-by-side');
  root.hidden=false;
  root.replaceChildren(el('h2','Comparison unavailable'),el('p',message),
    el('p','The regular calculator below is separate.'));
}
export function startComparison(data) {request=data;}
export function displayComparison(rates,scenario) {
  if(!request)return;
  const root=$('side-by-side'), heat=request.kind==='heat';
  const {loads}=request;
  root.hidden=false;
  const region=$('region').selectedOptions[0].textContent;
  const back=el('a',heat?'Open Heat Bench':'Compare these two labels in Appliance Plate');
  back.href=heat?'./heatbench/#area='+scenario.region.toUpperCase():'/tariffbench/applianceplate/?region='+scenario.region+'#a='+request.ids[0]+'&b='+request.ids[1];
  back.referrerPolicy='no-referrer';
  $('estimate-title').textContent='SEPARATE DEVICE ESTIMATE';
  const edit=el('button','Change provider, billing days or household use ↓');
  edit.type='button';
  edit.onclick=()=>{
    $('region').focus({preventScroll:true});
    $('region').scrollIntoView({block:'center'});
  };
  $('return-comparison').hidden=false;
  $('return-comparison').onclick=()=>{root.focus();root.scrollIntoView({block:'start'});};
  root.replaceChildren(el('p',heat?'TARIFF BENCH · FROM HEAT BENCH':'FROM APPLIANCE PLATE','eyebrow'),
    el('h2',heat?'What could the heating electricity add?':'Which fridge costs less to run?'),
    el('p',region+' · '+scenario.days+' days · '+scenario.baseKwh+' kWh of other household use · '+(Number(scenario.taxPercent)?scenario.taxPercent+'% tax adjustment':'before tax')),
    edit);
  const labels=el('div',undefined,'pair-grid');
  for(const row of loads) {
    const card=el('div');
    card.append(el('strong',row.name),el('p',energy(row.kwh)+' kWh/year'));
    labels.append(card);
  }
  root.append(labels);
  try {
    const plans=compareLoads(rates,scenario,loads);
    const boxes=el('div',undefined,'pair-grid');
    for(const plan of plans){
      const [a,b]=plan.amounts;
      const box=el('article');
      const diff=Math.abs(Math.round(a*100)-Math.round(b*100))/100;
      const note=heat?'Electricity only':!diff?'Same cost to the cent':(a<b?'A':'B')+' costs '+money(diff)+' less';
      box.append(el('h3',plan.name),
        el('strong',heat?money(a)+' – '+money(b):'A '+money(a)+' · B '+money(b)),
        el('p',note+' over '+scenario.days+' days'));
      boxes.append(box);
    }
    root.append(boxes);
  }catch{
    root.append(el('p','Check the billing period, household kWh, tax and time shares below.','error'));
  }
  root.append(el('p',heat?
    'A full year spread evenly over 365 days. Winter bills can be much higher. Includes electric backup when selected. Fuel backup, installation and maintenance costs stay in Heat Bench.':
    'ENERGY STAR catalogue captured '+request.edition+' · Each annual rating is spread over 365 days. Purchase prices and your flat-rate assumptions stay in Appliance Plate.'),
    el('p','Use household kWh excluding the load being tested. Each option is priced separately against that amount. The devices below and their exports are separate. BC time-of-day plans use the added-device shares below.','hint'),
    back);
}
