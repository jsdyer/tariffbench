import {deck, describe, gameLink, playable, rateGap, readGame, fridgeTypes} from './showdown-model.mjs';

const $=s=>document.getElementById(s);
const fmt=n=>n.toLocaleString('en-CA',{maximumFractionDigits:3});
const money=n=>n.toLocaleString('en-CA',{style:'currency',currency:'CAD'});
function label(tag,text,cls='') {
  const v=document.createElement(tag);
  v.textContent=text;
  v.className=cls;
  return v;
}
function fridge(side,guess) {
  const panel=label('div','','machine');
  const button=label('button','');
  const box=label('span','','cupboard');
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 170 234');
  svg.setAttribute('aria-hidden','true');
  for(const id of ['supper','door']) {
    const use=document.createElementNS(ns,'use');
    use.setAttribute('href','#'+id);
    if(id==='door') use.classList.add('swing');
    svg.append(use);
  }
  box.append(svg);
  const brand=label('span','','brand');
  const capacity=label('span','','volume');
  const rating=label('strong','','rating');
  const gauge=label('span','','gauge'),bar=label('i','');
  gauge.append(bar);
  button.append(box,brand,capacity,rating,gauge);
  button.onclick=()=>guess(side);
  const link=label('a','');
  link.target='_blank';
  link.rel='noopener noreferrer';
  panel.append(button,link);
  $('duel').append(panel);
  return (r,round,revealed,clue)=>{
    const letter='AB'[side];
    const name=r.brand+' '+r.model;
    brand.textContent=letter+' · '+r.brand;
    capacity.textContent=r.capacityFt3+' ft³'+(clue?' · '+clue:'');
    button.setAttribute('aria-label',letter+', '+name+', '+capacity.textContent+
      (revealed?', '+r.annualKwh+' kWh per year':'. Pick this fridge'));
    button.setAttribute('aria-disabled',String(revealed));
    button.tabIndex=revealed?-1:0;
    svg.style.height=(100*round.heights[side])+'%';
    rating.textContent=revealed?fmt(r.annualKwh)+' kWh':'? kWh';
    bar.style.width=revealed?round.bars[side]*100+'%':'0%';
    panel.classList.toggle('higher',revealed && side===round.more);
    link.textContent=r.model;
    link.title=name+' · ENERGY STAR #'+r.id;
    link.setAttribute('aria-label',link.title+' (opens a new tab)');
    link.href='https://www.energystar.gov/productfinder/product/certified-residential-refrigerators/details/'+r.id;
  };
}
export function showdown({byId,cfg,stamp,compare,selected}) {
  const games=deck(byId,cfg.games || []);
  const usable=[...byId.values()].filter(r=>fridgeTypes.has(r.type));
  if(!games.length && usable.length>1)games.push([usable[0].id,usable[1].id,'First two labels']);
  if(!games.length)return ()=>{};
  let state,round;
  const panels=[fridge(0,guess),fridge(1,guess)];
  const price=$('game-rate');
  price.value=cfg.rate;
  $('edition-tag').textContent=stamp;
  const picker=$('rounds');
  $('play-fridge').hidden=$('find-fridge').hidden=false;
  function selectRound(ids,move=true) {
    state=readGame(byId,games,gameLink(ids,false));
    paint(null,true);
    if(move)focus();
  }
  function focus() {
    $('challenge').focus({preventScroll:true});
    $('showdown').scrollIntoView({block:'nearest'});
  }
  function guess(side) {
    if(state.answered)return;
    state.answered=true;
    paint(side,true);
    focus();
  }
  function bill() {
    const annual=price.checkValidity()?rateGap(round.gap,price.valueAsNumber):null;
    $('annual-gap').textContent=annual===null?'Check rate':money(annual)+' difference / year';
    $('use-pair').disabled=annual===null;
  }
  function winnerLink() {
    if(!state?.answered)return;
    const [a,b]=state.ids;
    const link=$('winner-bill');
    const tied=round.more===2;
    const winner=1-round.more;
    const target=tied?'#first='+a+'&second='+b:'#appliance='+state.ids[winner];
    link.href='/tariffbench/?region='+$('area').value+target;
    link.textContent=tied?'Compare both fridges on my bill →':
      'Add the lower-use fridge ('+'AB'[winner]+') to my bill →';
  }
  $('area').addEventListener('change',winnerLink);
  function paint(guess=null,write=false) {
    const {ids,i,invalid,answered}=state;
    const rows=ids.map(id=>byId.get(id));
    round=describe(...rows);
    picker.replaceChildren(...games.map((r,j)=>new Option((j+1)+' · '+r[2],j)));
    if(i<0)picker.add(new Option('Your pair',-1));
    picker.value=String(i);
    $('stale').hidden=!invalid;
    $('stale').textContent=invalid?'That pair is unavailable. Showing the opening round.':'';
    $('showdown').classList.toggle('unsealed',answered);
    panels.forEach((render,j)=>render(rows[j],round,answered,cfg.clues?.[ids[j]]));
    const headline=round.more===2?'An exact tie': 'AB'[round.more]+' uses '+fmt(round.gap)+' kWh more per year';
    const reply=guess===null?'':guess===round.more?'Correct! ':'';
    $('challenge').textContent=answered?reply+headline:'Which fridge uses more electricity?';
    $('pick-higher').hidden=answered;
    $('payoff').hidden=$('again').hidden=!answered;
    $('manual-link').hidden=true;
    $('copied').textContent='';
    if(answered) {
      const feedback=guess!=null && guess!==round.more?'You picked '+(['A','B','a tie'][guess])+'. ':'';
      let detail;
      if(round.bigger===null) {
        detail=rows[0].model===rows[1].model && cfg.clues?.[ids[0]] && cfg.clues?.[ids[1]] ?
          'Same model code and volume. Check which label includes an ice maker.' :
          'Both list '+rows[0].capacityFt3+' ft³. Compare the two model numbers below the fridges.';
      } else {
        const letter='AB'[round.bigger];
        detail=letter+' has '+fmt(+round.ratio.toFixed(2))+' times the capacity of '+(letter==='A'?'B':'A')+'.';
        if(!round.sameType)detail+=' The fridge types differ, too.';
      }
      $('contrast').textContent=feedback+detail;
      bill();
      winnerLink();
    }
    if(write)history.replaceState(null,'',gameLink(ids,answered));
  }
  $('pick-a').onclick=()=>guess(0);
  $('pick-b').onclick=()=>guess(1);
  $('pick-tie').onclick=()=>guess(2);
  price.oninput=bill;
  picker.onchange=()=>selectRound(games[+picker.value].slice(0,2),false);
  $('another').onclick=()=>selectRound(games[(state.i+1)%games.length].slice(0,2));
  $('again').onclick=()=>selectRound(state.ids);
  $('random').onclick=()=>{
    const i=Math.floor(Math.random()*usable.length);
    const j=(i+1+Math.floor(Math.random()*(usable.length-1)))%usable.length;
    selectRound([usable[i].id,usable[j].id]);
  };
  $('send-pair').onclick=async()=>{
    const url=new URL(gameLink(state.ids,state.answered),location.href).href;
    try{
      await navigator.clipboard.writeText(url);
      $('copied').textContent='Copied the pair without your guess or price.';
    } catch {
      $('manual-link').hidden=false;
      $('manual-link').value=url;
      $('manual-link').select();
    }
  };
  function show(pair) {
    $('showdown').hidden=false;
    selectRound(pair);
    $('showdown').scrollIntoView({block:'start'});
  }
  $('play-fridge').onclick=()=>show(state?.ids || games[0].slice(0,2));
  $('find-fridge').onclick=()=>{
    $('qa').focus({preventScroll:true});
    $('lookup').scrollIntoView({block:'start'});
  };
  $('use-pair').onclick=()=>{
    compare(state.ids,price.value);
    $('prices').focus({preventScroll:true});
    $('prices').scrollIntoView({block:'start'});
  };
  $('play-pair').onclick=()=>{
    const rows=[selected('a'),selected('b')];
    if(playable(...rows))show(rows.map(r=>r.id));
  };
  return ()=>{
    const params=new URLSearchParams(location.hash.slice(1));
    const visible=location.hash==='#play'||params.has('fridge')||(!location.hash&&!new URLSearchParams(location.search).has('region'));
    $('showdown').hidden=!visible;
    if(visible) {
      state=readGame(byId,games,location.hash);
      paint();
    }
  };
}
