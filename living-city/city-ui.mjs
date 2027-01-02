import {CITY_ASSETS,cityOwner,ownsCity,cityInventory,balance,buyCityAsset,debt,saleValue,sellAsset,assetPrice} from './economy.mjs?v=11';
import {MARKET_CITIES,HOME_TIERS,VEHICLE_TIERS} from './catalog.mjs?v=11';
import {renderAssetPreview} from './world-render.mjs?v=11';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const btn=(name,fn,disabled=false,cls='primary-btn')=>{const b=el('button',cls,name);b.type='button';b.disabled=disabled;b.onclick=fn;return b};
const fmt=n=>Number(n).toLocaleString('en-US');
export function createCity({getState,apply,feedback,visit,confirm}){
 let marketCity='hcmc',filter='all';
 const select=$('market-city');for(const p of MARKET_CITIES){const o=el('option','',p.name);o.value=p.id;select.append(o)}
 select.onchange=()=>{marketCity=select.value;render()};
 for(const b of $('market-filters').querySelectorAll('button'))b.onclick=()=>{filter=b.dataset.tier;render()};
 function preview(a){const c=el('canvas','estate-art');c.width=450;c.height=300;c.setAttribute('aria-label',a.name+' isometric preview');renderAssetPreview(c,a);return c}
 function price(a,s,id){const taken=a.kind==='home'&&a.tier!=='apartment'&&cityOwner(s,a.id)&&!ownsCity(s,id,a.id),mine=ownsCity(s,id,a.id),cost=assetPrice(s,a),missing=Math.max(0,cost-balance(s,id));return {taken,mine,missing,cost,locked:debt(s,id)>0}}
 function stat(title,value,detail){const n=el('div','estate-stat');n.append(el('span','',title),el('strong','',value),el('small','',detail));return n}
 function renderSummary(s,id){
  const owned=cityInventory(s,id),h=owned.filter(a=>a.kind==='home'),v=owned.filter(a=>a.kind==='vehicle'),r=$('my-city-assets');r.replaceChildren(
   stat('Portfolio',h.length+' '+(h.length===1?'property':'properties'),h.length?h.map(a=>a.tierLabel).join(' · '):'Find your first home'),
   stat('Garage',v.length+' '+(v.length===1?'vehicle':'vehicles'),v.length?v.map(a=>a.name).join(' · '):'Walk and ride public transport'),
   stat('Available balance',fmt(balance(s,id))+' C',debt(s,id)?fmt(debt(s,id))+' C debt outstanding':'No outstanding debt')
  );
  const grid=$('owned-grid');grid.replaceChildren();
  if(!owned.length){grid.append(el('p','estate-empty','Your portfolio begins here. Complete missions and save for your first acquisition.'));return}
  for(const a of owned){const card=el('article','portfolio-card');card.append(preview(a));const body=el('div','portfolio-body');body.append(el('span','estate-label',a.kind==='home'?a.tierLabel:'Transport'),el('h3','',a.name),el('p','',a.kind==='home'?MARKET_CITIES.find(c=>c.id===a.city)?.name:'Ready for city journeys'));
   const actions=el('div','portfolio-actions');actions.append(btn(a.kind==='home'?'Visit home':'See in city',()=>visit(a),false,'small-btn'),btn('Sell',()=>{const val=saleValue(getState(),id,a.id);confirm('Sell '+a.name+'?','You will receive '+val+' City Coins. Outstanding debt is paid first. The asset will leave your portfolio.',()=>apply(sellAsset(getState(),id,a.id)))},false,'estate-text-btn'));body.append(actions);card.append(body);grid.append(card)}
 }
 function card(a,s,id){
  const p=price(a,s,id),c=el('article','estate-card '+a.tier),art=el('div','estate-image');art.append(preview(a),el('span','estate-rarity',a.kind==='home'?a.tierLabel:a.tier==='car'?'Grand touring':a.tier==='scooter'?'Electric':'Everyday'));
  if(p.mine)art.append(el('span','estate-owned','OWNED'));c.append(art);
  const info=el('div','estate-info');info.append(el('span','estate-label',a.kind==='home'?a.district:'City Garage'),el('h3','',a.name),el('p','',a.description));
  const cost=el('div','estate-price');cost.append(el('span','gold-coin','C'),el('strong','',fmt(p.cost)),el('small','','City Coins'));info.append(cost);
  if(!p.mine&&!p.taken){const track=el('div','estate-savings'),fill=el('div');fill.style.width=Math.min(100,balance(s,id)/p.cost*100)+'%';track.append(fill);info.append(track,el('small','estate-progress',p.locked?'Clear outstanding debt first':p.missing?fmt(p.missing)+' coins to reach your goal':'Ready to acquire'))}
  const label=p.mine?(a.kind==='home'?'Visit property':'See your ride'):p.taken?'Claimed':p.locked?'Debt outstanding':p.missing?'Keep saving':'Acquire '+(a.kind==='home'?'property':'vehicle');
  const b=btn(label,()=>p.mine?visit(a):confirm('Acquire '+a.name+'?',fmt(p.cost)+' City Coins will be deducted. '+(a.kind==='home'?'Your companion can live here.':'Your companion can use this for city trips.'),()=>apply(buyCityAsset(getState(),id,a.id))),!p.mine&&(p.taken||p.locked||p.missing>0));
  b.setAttribute('aria-label',label+' · '+a.name);info.append(b);c.append(info);return c
 }
 function render(){
  const s=getState(),id=s.selected;renderSummary(s,id);select.value=marketCity;
  for(const b of $('market-filters').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.tier===filter));
  const h=$('property-grid');h.replaceChildren();for(const a of CITY_ASSETS.filter(a=>a.kind==='home'&&a.city===marketCity&&(filter==='all'||filter===a.tier)))h.append(card(a,s,id));
  const v=$('vehicle-grid');v.replaceChildren();for(const a of VEHICLE_TIERS)v.append(card(a,s,id));
  const history=$('wallet-history');history.replaceChildren();
  const entries=s.ledger.filter(e=>e.recipients.includes(id)).slice(-12).reverse();
  if(!entries.length)history.append(el('p','estate-empty','No transactions yet. Your first reward will appear here.'));
  for(const e of entries){const row=el('div','estate-transaction'),text=el('div');text.append(el('strong','',e.label),el('small','',new Date(e.at).toLocaleDateString()+(e.debtDelta?' · Debt '+(e.debtDelta>0?'+':'')+e.debtDelta+' C':'')));row.append(text,el('strong',e.delta<0?'debit':'credit',(e.delta>0?'+':'')+fmt(e.delta)+' C'));history.append(row)}
 }
 return{render}
}
