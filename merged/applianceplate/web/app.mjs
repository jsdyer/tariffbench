import {showdown} from './showdown.mjs';
import {playable} from './showdown-model.mjs';
const $ = (id) => document.getElementById(id);
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function link(title, href) {
  const a = el('a', title);
  a.href = href;
  return a;
}
function svg(parent, tag, attrs, text) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  parent.append(n);
  return n;
}
async function read(path) {
  const r = await fetch(path, {
    credentials: 'omit',
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error('Unavailable');
  return r.json();
}
import { fold, litres, comparable, matches, costs, nearest, tariffLink, repairLink } from './model.mjs';
let rows, cfg, current, byId;
const percent = n => n.toLocaleString('en-CA', {style:'percent', maximumFractionDigits:4});
const money = (n) =>
  n.toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });
const name = (r) => r.brand + ' ' + r.model;
const selected = (k) => byId.get($(k).value);
const summary = (n) =>
  Math.abs(n) < 0.005
    ? 'Both cost the same'
    : (n > 0 ? 'A' : 'B') + ' costs ' + money(Math.abs(n)) + ' less';
function options(k, wanted) {
  const q = $('q' + k).value,
    a = selected('a');
  const list = rows.filter(
    (r) =>
      matches(r, q) &&
      (k === 'a' ||
        !$('similar').checked ||
        (a && r.id !== a.id && comparable(a, r, cfg.tolerance))),
  );
  const best = list.find((r) => r.id === q.trim() || fold(r.model) === fold(q));
  const chosen = list.find((r) => r.id === wanted) || best || list[0];
  const shown = list.slice(0, 160);
  if (chosen && !shown.includes(chosen)) shown.unshift(chosen);
  $(k).replaceChildren(
    ...shown.map(
      (r) =>
        new Option(
          name(r) +
            ' · ' +
            r.capacityFt3 +
            ' ft³ · ' +
            r.annualKwh +
            ' kWh · ' +
            r.id,
          r.id,
        ),
    ),
  );
  $(k).disabled = !chosen;
  if (chosen) $(k).value = chosen.id;
  $('n' + k).textContent =
    list.length.toLocaleString('en-CA') +
    ' candidate records' +
    (shown.length < list.length
      ? ' · showing ' + shown.length + '. Narrow the search for more.'
      : '');
}
function cabinet(r, i, max) {
  const color = i ? '#8ee2c9' : '#ffc667',
    x = i ? 375 : 125;
  const g = svg($('cabinets'), 'g', {
    transform:
      'translate(' + x + ' 225) scale(' + Math.cbrt(litres(r) / max) + ')',
  });
  const rect = (x, y, width, height, fill, rx = 5) =>
    svg(g, 'rect', { x, y, width, height, fill, rx });
  rect(-68, -180, 136, 180, color, 10);
  rect(-60, -172, 120, 164, '#dceff1');
  for (let j = 0; j < 3; j++) rect(-60, -133 + j * 43, 120, 4, '#86aaba');
  if (/Side-by-Side/i.test(r.type)) rect(-9, -176, 7, 174, '#102f40');
  else if (/Freezer/i.test(r.type) && !/freezerless/i.test(r.type))
    rect(-66, r.type.startsWith('Bottom') ? -50 : -135, 132, 7, '#102f40');
  rect(41, -116, 6, 53, '#102f40');
  for (const [y, t] of [
    [28, (i ? 'B' : 'A') + ' · ' + Math.round(litres(r)) + ' L'],
    [263, r.annualKwh + ' kWh/yr'],
  ])
    svg(
      $('cabinets'),
      'text',
      {
        x,
        y,
        fill: color,
        'font-size': 23,
        'text-anchor': 'middle',
        'font-weight': 700,
      },
      t,
    );
  svg(
    $('cabinets'),
    'text',
    { x, y: 290, fill: 'white', 'text-anchor': 'middle', 'font-size': 20 },
    money((r.annualKwh * Number($('rate').value)) / 100) + '/yr',
  );
}
function tariffLinks() {
  const a=selected('a'), b=selected('b'), region=$('area').value;
  const href=tariffLink(a,b,region);
  const pair=$('bill-pair');
  pair.hidden=!href;
  if(href) pair.href=href;
  else pair.removeAttribute('href');
  $('bill-note').textContent=href?'Only the provider region and two public model IDs travel. Your prices stay here.':'Select two different models for a bill comparison.';
  for(const [index,link] of $('models').querySelectorAll('a[data-tariff]').entries()){
    const row=index?b:a;
    if(row)link.href='/tariffbench/?region='+region+'#appliance='+row.id;
  }
}
function draw() {
  const a = selected('a'),
    b = selected('b'),
    valid = ['rate', 'years', 'extra'].every(
      (k) => $(k).value !== '' && $(k).checkValidity(),
    );
  $('play-pair').hidden=!playable(a,b);
  $('results').hidden = !a || !b;
  $('origin-note').hidden=true;
  $('tariffs').hidden=!valid;
  $('bill-pair').removeAttribute('href');
  $('bill-pair').hidden=true;
  $('repair').hidden=true;
  $('quick').hidden=!valid || !a || !b;
  $('swap').disabled=!valid || !a || !b || a.id===b.id;
  $('repair-pair').removeAttribute('href');
  $('share').removeAttribute('href');
  $('missing').textContent = !a
    ? 'No model A found. Try a shorter model prefix.'
    : !b
      ? 'No model B matches. Clear its search or turn off the similar-size filter.'
      : '';
  if (!a || !b) return;
  $('timeline').hidden =
    $('share').hidden =
    $('cabinets').parentElement.hidden =
      !valid;
  if (!valid) {
    $('verdict').textContent =
      'Check all three numbers. Use whole years from 1 to 40.';
    return;
  }
  const rate = +$('rate').value,
    years = +$('years').value,
    extra = +$('extra').value;
  current = costs(a.annualKwh, b.annualKwh, rate, years, extra);
  $('cabinets').replaceChildren();
  $('models').replaceChildren();
  [a, b].forEach((r, i) => {
    cabinet(r, i, Math.max(litres(a), litres(b)));
    const card = el('div');
    card.append(
      el('h3', (i ? 'B' : 'A') + ' · ' + name(r)),
      el('p', r.type + ' · ' + r.capacityFt3 + ' ft³'),
      el(
        'p',
        r.certified
          ? 'Certified ' + r.certified + ' (US date)'
          : 'Certification date unavailable',
      ),
      link(
        'ENERGY STAR #' + r.id + '',
        'https://www.energystar.gov/productfinder/product/certified-residential-refrigerators/details/' +
          r.id,
      ),
      el('br'),
      link(
        'Use ' + (i ? 'B' : 'A') + ' in Tariff Bench →',
        '/tariffbench/#appliance=' + r.id,
      ),
    );
    card.lastElementChild.dataset.tariff='single';
    card.lastElementChild.referrerPolicy='no-referrer';
    $('models').append(card);
  });
  tariffLinks();
  $('annual-summary').textContent=summary(current.annual)+' per year in electricity at '+rate+'¢/kWh.';
  const repair=repairLink(a,b);
  $('repair-jump').hidden=!repair;
  if(repair) {
    $('repair').hidden=false;
    $('repair-pair').href=repair;
    const delta=a.annualKwh-b.annualKwh;
    const change=delta===0 ? 'Both labels have the same annual rating.' :
      'B uses '+Number(Math.abs(delta).toFixed(3))+' kWh '+(delta>0?'less':'more')+
      ' per year on the label. At your rate, that is '+money(Math.abs(current.annual))+
      (delta>0?' saved':' extra')+' per year.';
    $('repair-rating').textContent='Keep A ('+a.annualKwh+' kWh/year) or replace it with B ('+b.annualKwh+' kWh/year)? '+change;
  }
  const { annual, cross, series } = current;
  $('verdict').replaceChildren(
    el('h3', summary(series.at(-1)) + ' over ' + years + ' years'),
    el('p', summary(annual) + ' per year in electricity.'),
    el(
      'p',
      cross > 0
        ? 'The totals meet after ' +
            cross.toFixed(2) +
            ' years at this rate.' +
            (cross > years ? ' That is beyond your comparison.' : '')
        : extra === 0
          ? 'Both start at the same purchase price.'
          : 'There is no future crossover at this rate.',
    ),
  );
  if (!comparable(a, b, cfg.tolerance))
    $('verdict').append(
      el(
        'p',
        'Different type or capacity. Check what fits before comparing costs.',
        'warn',
      ),
    );
  $('share').href =
    '#' +
    new URLSearchParams({
      a: a.id,
      b: b.id,
      rate,
      years,
      extra,
      similar: +$('similar').checked,
    });
  $('cursor').max = years;
  $('cursor').value = years;
  plot();
}
function plot() {
  const p = $('plot'),
    s = current.series,
    i = +$('cursor').value;
  const lo = Math.min(0, ...s),
    hi = Math.max(0, ...s),
    x = (j) => 52 + (500 * j) / (s.length - 1),
    y = (n) => (hi === lo ? 100 : 171 - (130 * (n - lo)) / (hi - lo));
  p.replaceChildren();
  svg(p, 'line', {
    x1: 42,
    x2: 564,
    y1: y(0),
    y2: y(0),
    stroke: '#42586a',
    'stroke-dasharray': '6 4',
  });
  svg(p, 'text', { x: 4, y: y(0) + 6, 'font-size': 22 }, '$0');
  svg(p, 'line', {
    x1: x(0),
    y1: y(s[0]),
    x2: x(s.length - 1),
    y2: y(s.at(-1)),
    stroke: '#076756',
    'stroke-width': 4,
  });
  s.forEach((n, j) =>
    svg(p, 'circle', {
      cx: x(j),
      cy: y(n),
      r: j === i ? 9 : 4,
      fill: j === i ? '#ba4612' : '#076756',
    }),
  );
  svg(p, 'text', { x: 52, y: 206, 'font-size': 19 }, 'Purchase');
  svg(
    p,
    'text',
    { x: 552, y: 206, 'font-size': 19, 'text-anchor': 'end' },
    'Year ' + (s.length - 1),
  );
  svg(
    p,
    'text',
    {
      x: Math.max(100, Math.min(500, x(i))),
      y: y(s[i]) - 15,
      'font-size': 23,
      'text-anchor': 'middle',
    },
    money(s[i]),
  );
  $('yearText').textContent = i;
  $('reading').textContent =
    'Year ' +
    i +
    ' · ' +
    summary(s[i]) +
    ' including the initial price difference.';
}
function reset() {
  const q = new URLSearchParams(location.hash.slice(1));
  $('qa').value = $('qb').value = '';
  const requested=q.has('compare');
  const a = requested?q.get('compare'):(q.get('a') || cfg.a);
  const next=requested?nearest(rows,byId.get(a),cfg.tolerance):null;
  const b = requested?next?.id:q.get('b') || cfg.b;
  $('similar').checked =
    (requested || q.get('similar') !== '0') &&
    byId.has(a) &&
    (requested || (a!==b && byId.has(b) && comparable(byId.get(a), byId.get(b), cfg.tolerance)));
  for (const k of ['rate', 'years', 'extra']) $(k).value = requested ? (k==='extra'?0:cfg[k]) : q.get(k) ?? cfg[k];
  const [region,...extraRegions]=new URLSearchParams(location.search).getAll('region');
  const returned=region && q.has('a') && q.has('b') && !q.has('extra');
  if(returned)$('extra').value=0;
  const invalidRegion=extraRegions.length || (region!==undefined && !['bc','mb','sk','ns'].includes(region));
  if(region && !invalidRegion)$('area').value=region;
  options('a', a);
  options('b', b);
  const invalidIds=requested ? q.getAll('compare').length!==1 || q.has('a') || q.has('b') || !byId.has(a)
    : ['a','b'].some(k=>q.has(k) && (q.getAll(k).length!==1 || !byId.has(q.get(k))));
  if(invalidRegion || invalidIds){
    $('a').selectedIndex=$('b').selectedIndex=-1;
    $('models').replaceChildren();
    draw();
    $('missing').textContent=invalidRegion?'Unknown or duplicated provider. Restore the example and select your provider.':
      'A linked model is ambiguous or unavailable in this catalogue. Choose a model or restore the example.';
    return;
  }
  draw();
  if(returned){
    $('origin-note').hidden=false;
    $('origin-note').textContent='Both labels are selected. Prices are editable examples, starting with equal purchase prices. Use Back to recover earlier inputs.';
  }
  if(requested) {
    $('origin-note').hidden=false;
    $('origin-note').textContent='Model A came from Tariff Bench · '+name(byId.get(a))+' (#'+a+'). '+
      (next?'B is the closest listed capacity with the same layout within '+percent(cfg.tolerance)+'. Ties favour lower rated energy use. Prices below are editable examples, with equal purchase prices to start.':
        'No other model fits the size and layout filter. Turn it off to choose a different model.');
  }

}
async function start() {
  cfg = await read('./settings.json');
  $('tolerance').textContent=percent(cfg.tolerance);
  let data,
    sample = false;
  try {
    data = await read('/tariffbench/data/appliances.json');
    if (!data.records?.length) throw Error();
  } catch {
    data = await read('./sample.json');
    sample = true;
  }
  rows = data.records.filter(
    (r) =>
      /^\d+$/.test(r.id) &&
      litres(r) > 0 &&
      Number.isFinite(r.annualKwh) &&
      r.annualKwh > 0,
  );
  byId = new Map(rows.map((r) => [r.id, r]));
  if(byId.size!==rows.length)throw Error('Duplicate model IDs in this edition');
  $('edition').textContent =
    (sample
      ? 'Full catalogue unavailable. Saved sample · '
      : 'Canadian-market ENERGY STAR · ') +
    rows.length.toLocaleString('en-CA') +
    ' records with capacity and energy ratings · captured ' +
    data.capturedAt.slice(0, 10);
  $('work').hidden = false;
  reset();
  $('area').onchange=tariffLinks;
  $('qa').oninput = () => {
    options('a');
    options('b', $('b').value);
    draw();
  };
  $('qb').oninput = () => {
    options('b');
    draw();
  };
  $('a').onchange = $('similar').onchange = () => {
    options('b', $('b').value);
    draw();
  };
  $('b').onchange = draw;
  $('swap').onclick = () => {
    const a=selected('a'), b=selected('b');
    if (!a || !b || $('swap').disabled) return;
    const qa=$('qa').value;
    $('qa').value=$('qb').value;
    $('qb').value=qa;
    if (!comparable(b,a,cfg.tolerance)) $('similar').checked=false;
    options('a',b.id);
    options('b',a.id);
    $('extra').value=String(-Number($('extra').value));
    draw();
    $('origin-note').hidden=false;
    $('origin-note').textContent='Swapped A and B and reversed the purchase price difference. A is now '+name(b)+'.';
  };
  // Section anchors would replace the comparison values in the URL fragment.
  for (const button of $('quick').querySelectorAll('[data-go]')) {
    button.onclick=()=>{
      const panel=$(button.dataset.go);
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    };
  }
  for (const k of ['rate', 'years', 'extra']) $(k).oninput = draw;
  $('cursor').oninput = plot;
  $('plot').onpointermove = $('plot').onpointerdown = (e) => {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      $('plot').getScreenCTM().inverse(),
    );
    $('cursor').value = Math.round(
      ((pt.x - 52) / 500) * (current.series.length - 1),
    );
    plot();
  };
  const openGame=showdown({byId,cfg,selected,
    stamp:(sample?'Sample':'Canada')+' · '+data.capturedAt.slice(0,10),
    compare(ids,rate){
      const params=new URLSearchParams({a:ids[0],b:ids[1],rate,years:cfg.years,extra:0,similar:0});
      history.pushState(null,'','#'+params);
      reset();
    }
  });
  openGame();
  window.addEventListener('hashchange',()=>{ reset();openGame(); });
  $('reset').onclick = () => {
    history.replaceState(null, '', location.pathname);
    reset();
    openGame();
  };
}
start().catch(() => {
  $('edition').textContent =
    'The model list could not load. Retry or open the source below.';
});
