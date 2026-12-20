import { trialHours } from './model.mjs?v=meter';

const $ = id => document.getElementById(id);
const money = n => n.toLocaleString('en-CA',{style:'currency',currency:'CAD'});
const number = n => n.toLocaleString('en-CA',{maximumFractionDigits:2});
const plan = $('meter-plan'), device = $('test-device'), slider = $('test-hours');

function options(field, entries) {
  const selected = field.value;
  field.replaceChildren(...entries.map(([value,label])=>new Option(label,value)));
  if (entries.some(([value])=>value===selected)) field.value=selected;
}

export function setupMeter(rates) {
  let result;
  function trial() {
    if (!result || !device.value) return;
    const hours = Number(slider.value);
    const index = device.selectedIndex;
    const previous = result.scenario.devices[index].hours;
    $('test-duration').textContent=number(hours)+' h';
    slider.setAttribute('aria-valuetext', number(hours)+' hours per day');
    let test;
    try {
      test = trialHours(rates,result,index,hours,plan.value);
    } catch (error) {
      // A trial can exceed the energy limit even when the current inputs are valid.
      $('test-result').textContent='Preview unavailable. '+error.message;
      $('use-hours').disabled=true;
      return;
    }
    const change = Math.abs(test.delta)<.005 ? 'No change to the cent' :
      money(Math.abs(test.delta)) + (test.delta < 0 ? ' less' : ' more');
    $('test-result').textContent=plan.selectedOptions[0].textContent+' · '+result.scenario.days+' days. '+
      number(previous)+' → '+number(hours)+' h/day. This load would use '+number(test.kwh)+' kWh. '+
      'Household bill '+money(test.before)+' → '+money(test.after)+'. '+change+'.';
    $('use-hours').disabled=hours===previous;
  }
  function display() {
    if (!result) return;
    const active = result.plans.find(p=>p.plan===plan.value);
    $('meter-cost').textContent=money(active.incremental);
    $('meter-period').textContent=result.scenario.days+' days · CAD · '+
      (result.scenario.taxPercent ? number(result.scenario.taxPercent)+'% tax' : 'before tax');
    trial();
  }
  plan.addEventListener('change',display);
  device.addEventListener('change',trial);
  slider.addEventListener('input',trial);
  $('use-hours').addEventListener('click',()=>{
    if (!result || !device.value) return;
    const field=$(device.value);
    field.value=slider.value;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'center'});
  });

  return current=>{
    result = current;
    if (!result) {
      $('meter-cost').textContent=$('share-reading').textContent='—';
      $('meter-period').textContent='Check bill inputs';
      $('needle').setAttribute('visibility','hidden');
      $('runtime').hidden=true;
      plan.disabled=true;
      return;
    }
    const ratio = result.totalKwh ? result.addedKwh / result.totalKwh : 0;
    $('needle').setAttribute('visibility',result.totalKwh?'visible':'hidden');
    $('needle').setAttribute('transform','rotate('+(150*ratio-75)+' 130 119)');
    $('share-reading').textContent=result.totalKwh ? number(ratio*100)+'%' : '—';
    options(plan,result.plans.map(p=>[p.plan,p.name]));
    plan.disabled=result.plans.length===1;
    const fields=$('devices').querySelectorAll('input[data-key=hours]');
    options(device,result.scenario.devices.map((item,i)=>[fields[i].id, (i+1)+' · '+(item.name || 'Device')]));
    $('runtime').hidden=!fields.length;
    display();
  };
}
