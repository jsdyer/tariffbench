const $=id=>document.getElementById(id), money=v=>v.toLocaleString('en-CA',{style:'currency',currency:'CAD'}), options=(id,items)=>$(id).replaceChildren(...items.map(x=>new Option(x,x)));
function valid(raw,min,max){if(raw.trim()==='')return null;const n=Number(raw);return Number.isFinite(n)&&n>=min&&n<=max?n:null}
async function setup(){
 try{const resp=await fetch('./scales-2016.json');if(!resp.ok)throw Error();const {rows}=await resp.json();
 $('status').textContent=`${rows.length} published size/class ranges · 2016 · 11 appliance categories`;
 options('category',[...new Set(rows.map(x=>x.category))]);
 function typeOptions(){options('type',[...new Set(rows.filter(x=>x.category===$('category').value).map(x=>x.type))]);if($('category').value==='Refrigerators')$('type').selectedIndex=2;sizeOptions()}
 function sizeOptions(){const group=rows.filter(x=>x.category===$('category').value&&x.type===$('type').value);options('size',group.map(x=>x.size));if($('category').value==='Refrigerators'&&group.some(x=>x.size==='18.5–20.4 ft³'))$('size').value='18.5–20.4 ft³';render()}
 function render(){const group=rows.filter(x=>x.category===$('category').value&&x.type===$('type').value),r=group.find(x=>x.size===$('size').value);if(!r)return;const rate=valid($('rate').value,0,1000),own=valid($('own').value,0,10000);
 $('result-title').textContent=r.type+' · '+r.size;
 $('lower').textContent=r.lower+' kWh/yr';$('upper').textContent=r.upper+' kWh/yr';
 $('low-cost').textContent=rate===null?'':money(r.lower*rate/100)+'/year';$('high-cost').textContent=rate===null?'':money(r.upper*rate/100)+'/year';
 const max=Math.max(r.upper*1.12,(own??0)*1.08,1);$('range-fill').style.left=(100*r.lower/max)+'%';$('range-fill').style.width=(100*(r.upper-r.lower)/max)+'%';
 $('own-mark').hidden=own===null;if(own!==null)$('own-mark').style.left=100*own/max+'%';
 $('comparison').textContent=own===null? 'Enter your rating to compare with these historical endpoints.': `Your rating: ${own} kWh/year${rate===null?'':' · '+money(own*rate/100)+'/year'}. ${own<r.lower?(r.lower-own)+' kWh below the lower endpoint.':own>r.upper?(own-r.upper)+' kWh above the upper endpoint.':'Between the published endpoints (inclusive).'} Not a percentile or a measure of actual consumption.`;
 $('reference').textContent='Source: 2016 scales, printed page '+r.page+(r.unchangedSince?' · marked unchanged from '+r.unchangedSince+'.':'.');
 $('all-classes').replaceChildren();for(const v of group){const div=document.createElement('div');div.className='class-row';const b=document.createElement('button');b.type='button';b.textContent=v.size;b.onclick=()=>{$('size').value=v.size;render()};const s=document.createElement('span');s.textContent=v.lower+'–'+v.upper+' kWh/year';div.append(b,s);$('all-classes').append(div)}
 };$('category').onchange=typeOptions;$('type').onchange=sizeOptions;$('size').onchange=render;$('rate').oninput=render;$('own').oninput=render;
 $('controls').hidden=false;$('result').hidden=false;typeOptions()
 }catch{$('status').textContent='Historical data could not be loaded. Try downloading the source data below.'}
}
setup();
