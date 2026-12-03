import { loadingHtml } from '../ui-helpers/loading.js';
// Record visible companions and present the account's animated collection.
import {apiFetch,getToken} from '../core/state.js';
import {cursorDesigns} from './cursor-designs.js';
import {createDesignPreviews} from './cursor-previews.js';
import {seasonalEvents} from './calendar.js';
import {updateRubiesDisplay} from '../progression/rubies.js';
import {dismissTooltip,initTooltip} from '../ui-helpers/tooltip.js';
import '../ui-helpers/dialog-escape.js';
import { updateCompanionShopButton } from '../progression/companion-shop.js';
import { COIN_SVG, refreshCoinsDisplay, updateCoinsDisplay } from '../progression/shop.js';
import { playerXpAnimationDuration } from '../progression/xp-animation.js';
import { t } from '../i18n.js';
import { isTrackerSimplified } from '../ui-helpers/tracker-display.js';
import { savePrefs } from '../ui-helpers/prefs.js';
import { createThemedSelect } from '../ui-helpers/themed-select.js';

let identity=getToken(),seen=new Set(),pending=new Set(),retryAt=new Map(),dialog,stopPreviews,request=0;
let collectionKey=null;
let nextUpgradeCost=null, coinsBalance=0;
const fresh=new Set(),displayedNew=new Set();
const cards = new Map();
const numbers = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
let progress, readOnly, pendingAction, dialogReads, galleryKey, progressRevision=0;
const filterOptions=['all','equipped','unequipped'];
let collectionFilter='all',filterSelect,filterMenu,filterEmpty;

function applyCollectionFilter(value=collectionFilter){
 collectionFilter=filterOptions.includes(value)?value:'all';
 if(!filterSelect)return;
 filterSelect.value=collectionFilter;
 filterMenu.sync();
 let hasMatch=false;
 for(const [id,{card}] of cards){
  const equipped=!!progress?.companions[id]?.equipped;
  const visible=collectionFilter==='all'||equipped===(collectionFilter==='equipped');
  if(!visible&&card.contains(document.activeElement))filterMenu.focus();
  if(card.hidden===visible)card.hidden=!visible;
  hasMatch||=visible;
 }
 filterEmpty.hidden=hasMatch||collectionFilter==='all';
}
function hasAffordableUpgrade(){
 return nextUpgradeCost!==null&&coinsBalance>=nextUpgradeCost;
}
function updatePulse(){
 const attention=!dialog?.open&&(fresh.size>0||(!isTrackerSimplified()&&hasAffordableUpgrade()));
 for(const button of document.querySelectorAll('[data-open-collectibles]'))button.classList.toggle('collectibles-btn--new',attention);
}
function updateUpgradeAvailability(cost,balance){
 const wasAffordable=hasAffordableUpgrade();
 nextUpgradeCost=cost;
 coinsBalance=balance;
 if(wasAffordable!==hasAffordableUpgrade()&&!isTrackerSimplified())updatePulse();
}
function readFresh(){
 fresh.clear();
 try{for(const id of JSON.parse(localStorage.getItem(collectionKey)||'[]'))if(designs.some(d=>d.id===id))fresh.add(id);}catch{}
}
function saveFresh(){
 if(collectionKey)try{localStorage.setItem(collectionKey,JSON.stringify([...fresh]));}catch{}
 updatePulse();
}
function acceptCollection(data,newId){
 updateCompanionShopButton(data);
 if(data.userId!=null){collectionKey='gamebook_collectibles_new_'+data.userId;readFresh();}
 if(newId&&data.newlyCollected)fresh.add(newId);
 if(dialog?.open){for(const id of fresh)displayedNew.add(id);fresh.clear();}
 saveFresh();
}
const designs=Object.values(cursorDesigns).flat();
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('seasonal-collection'):null;
function clearGallery(){
 filterMenu?.destroy();
 filterMenu=filterSelect=filterEmpty=null;
 stopPreviews?.();stopPreviews=null;
 cards.clear();galleryKey=null;
 const tooltip=dialog?.querySelector('#app-tooltip');
 if(tooltip){dismissTooltip();document.body.append(tooltip);}
 dialog?.querySelector('.collectibles-body').replaceChildren();
}
function unloadItems(){
 ++request;dialogReads?.abort();dialogReads=null;
 clearGallery();progress=null;pendingAction=null;
}
function closeCollectibles(){unloadItems();displayedNew.clear();dialog?.close();updatePulse();}
function reset(){
 updateCompanionShopButton(null);
 identity=getToken();seen.clear();pending.clear();retryAt.clear();++request;
 collectionFilter='all';
 nextUpgradeCost=null;coinsBalance=0;
 collectionKey=null;fresh.clear();displayedNew.clear();
 closeCollectibles();
 if(identity)refreshCollection();
}
function checkIdentity(){if(identity!==getToken())reset();return identity;}
function changed(){channel?.postMessage({changed:true});}
async function refreshCollection(){
 const token=checkIdentity();if(!token)return;
 try{const response=await apiFetch('/api/collectibles');if(!response.ok)return;
 const data=await response.json();if(token!==getToken())return;
 acceptCollection(data);
 }catch{}
}

export async function recordSeenCompanion(id,occurrence=''){
 const token=checkIdentity();
 const key=occurrence+':'+id;
 if(!token||seen.has(key)||pending.has(key)||(retryAt.get(key)||0)>Date.now())return;
 pending.add(key);
 try{
  const response=await apiFetch(`/api/collectibles/${id}/seen`,{method:'POST'});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(getToken()!==token)return;
  acceptCollection(data,id);
  if(data.collectedForOccurrence)seen.add(key);
  if(!seen.has(key))retryAt.set(key,Date.now()+5000);
  else {changed();if(dialog?.open)openCollectibles();}
 }catch{if(getToken()===token)retryAt.set(key,Date.now()+5000);}
 finally{if(getToken()===token)pending.delete(key);}
}

export async function openCollectibles(){
 const token=checkIdentity();if(!token)return;
 initTooltip();
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='collectibles-dialog';
  dialog.setAttribute('aria-labelledby','collectibles-title');
  dialog.innerHTML='<header class="modal-title-row"><h2 id="collectibles-title" class="modal-title"></h2><button class="modal-close-btn" type="button" data-dialog-close aria-label="Close">✕</button></header><div class="collectibles-body"></div>';
  dialog.querySelector('#collectibles-title').textContent=t('companions.title');
  dialog.querySelector('[data-dialog-close]').addEventListener('click',closeCollectibles);
  dialog.addEventListener('cancel',unloadItems);
  dialog.addEventListener('close',()=>{if(!dialog.open){unloadItems();displayedNew.clear();updatePulse();}});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeCollectibles();}});
  document.body.append(dialog);
 }
 if(!dialog.open){dialog.showModal();dialogReads=new AbortController();}
 for(const id of fresh)displayedNew.add(id);
 fresh.clear();saveFresh();
 return loadCollection(token);
}

let collectionRead=null;
function loadCollection(token){
 const reads=dialogReads;
 if(collectionRead?.reads===reads){collectionRead.again=true;return collectionRead.promise;}
 const job={reads,again:false,promise:null};
 collectionRead=job;
 job.promise=(async()=>{
  do{
   job.again=false;
   await readCollection(token,reads);
  }while(job.again&&!reads.signal.aborted);
 })().finally(()=>{if(collectionRead===job)collectionRead=null;});
 return job.promise;
}

async function readCollection(token,reads){
 const body=dialog.querySelector('.collectibles-body'),revision=progressRevision;
 const simple=isTrackerSimplified();
 dialog.classList.toggle('collectibles-simple',simple);
 if(galleryKey===null)body.innerHTML=loadingHtml();
 try{
  const response=await apiFetch(simple?'/api/collectibles':'/api/collectibles?progress=1',{signal:reads.signal});if(!response.ok)throw Error();
  const data=await response.json();
  if(reads!==dialogReads||token!==getToken()||!dialog.open||simple!==isTrackerSimplified())return;
  acceptCollection(data);
  const collected=designs.filter(d=>data.items.includes(d.id))
   .sort((a,b)=>(data.collectedAt?.[b.id]||0)-(data.collectedAt?.[a.id]||0));
  const key=JSON.stringify([simple,!simple&&data.showSingleQuantity,collected.map(({id})=>[id,data.collectedAt?.[id],simple?null:data.quantities?.[id]])]);
  readOnly=!!data.readOnly;
  if(key===galleryKey){
   for(const [id,{card}] of cards)card.classList.toggle('collectible-item--new',displayedNew.has(id));
   if(cards.size&&revision===progressRevision&&!pendingAction)updateProgress(data.progression);
   return;
  }
  const latest=(pendingAction||revision!==progressRevision)&&progress?progress:data.progression;
  clearGallery();galleryKey=key;progress=null;
  if(!collected.length){
   const empty=document.createElement('p');empty.className='collectibles-empty';
   empty.textContent=t('companions.empty');empty.setAttribute('role','status');
   body.append(empty);return;
  }
  if(!simple){
   body.innerHTML='<div class="collectible-toolbar"><p class="collectible-slots"><span class="collectible-slot-count"></span> <span class="collectible-slot-hint"></span></p><div class="collectible-filter"><select></select></div></div><p class="collectible-error" role="status" hidden></p><p class="collectibles-empty" role="status" hidden></p>';
   body.querySelector('.collectible-slot-hint').textContent=t('companions.more_slots');
   filterSelect=body.querySelector('.collectible-filter select');
   filterSelect.setAttribute('aria-label',t('companions.filter'));
   for(const value of filterOptions)filterSelect.add(new Option(t('companions.filter.'+value),value));
   filterSelect.value=collectionFilter;
   filterMenu=createThemedSelect(filterSelect,{menuHost:dialog});
   filterSelect.addEventListener('change',()=>{
    applyCollectionFilter(filterSelect.value);
    savePrefs({companionFilter:collectionFilter});
   });
   filterEmpty=body.querySelector('.collectibles-empty');
   filterEmpty.textContent=t('companions.filter.empty');
  }
  const dateFormat=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeZone:'Europe/Sofia'});
  stopPreviews=createDesignPreviews(body,collected,id=>claim(id,token),id=>{
   const season=Object.entries(cursorDesigns).find(([,entries])=>entries.some(d=>d.id===id))?.[0];
   const event=seasonalEvents.find(e=>e.id===season)?.title.replace(/ event active$/,'')||season;
   const timestamp=data.collectedAt?.[id];
   return event+(Number.isFinite(timestamp)?'\n'+t('companions.claimed',{date:dateFormat.format(new Date(timestamp))}):'');
  },simple?null:(id,visible)=>{
   const entry=cards.get(id);
   if(!entry)return;
   entry.visible=visible;
   if(!visible)for(const bar of [entry.bar,entry.jobBar]){
    for(const animation of bar.firstElementChild.getAnimations())animation.cancel();
   }
  });
  if(simple)return;
  for(const host of body.querySelectorAll('[data-cursor-preview]')){
   const id=host.dataset.cursorPreview,quantity=data.quantities?.[id]??1;
   const item=host.parentElement;
   const card=document.createElement('article');card.className='collectible-card';
   const art=document.createElement('div');art.className='collectible-art';
   const name=item.lastElementChild;name.className='collectible-name';
   const eventName=document.createElement('span');eventName.className='collectible-boost-event';
   item.setAttribute('aria-label',name.textContent);
   item.before(card);card.append(art);art.append(item,name,eventName);
   card.classList.toggle('collectible-item--new',displayedNew.has(id));
   card.addEventListener('pointerenter',event=>{
    if(event.pointerType!=='mouse')return;
    displayedNew.delete(id);
    card.classList.remove('collectible-item--new');
   });
   if(quantity>1||data.showSingleQuantity){
    const badge=document.createElement('span');badge.className='collectible-quantity';
    badge.textContent='x'+quantity.toLocaleString();art.append(badge);
   }
   const details=document.createElement('div');
   details.className='collectible-details';
   details.innerHTML=`
    <div class="collectible-actions">
     <button type="button" class="collectible-equip"></button>
     <div class="collectible-upgrade-offer">
      <span class="collectible-cost" role="img">${COIN_SVG}<span class="collectible-price"></span></span>
      <span class="collectible-upgrade-target"><button type="button" class="collectible-upgrade"></button></span>
     </div>
     <div class="collectible-upgrade-offer" data-digging>
      <span class="collectible-cost" role="img">${COIN_SVG}<span class="collectible-price"></span></span>
      <span class="collectible-upgrade-target"><button type="button" class="collectible-upgrade"></button></span>
     </div>
    </div>
    <div class="collectible-bars">
     <div class="collectible-stats"><span class="collectible-level"></span><span class="collectible-xp-contributed"></span></div>
     <div class="collectible-xp" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="collectible-xp-fill"></div></div>
     <div class="collectible-boost"><span class="collectible-xp-to-next"></span><span class="collectible-boost-rate"></span></div>
     <div class="collectible-stats"><span class="collectible-job-level"></span><span class="collectible-rubies-contributed"></span></div>
     <div class="collectible-xp collectible-job-xp" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="collectible-xp-fill"></div></div>
     <div class="collectible-boost"><span class="collectible-ev-to-next"></span><span class="collectible-digging-rate"></span></div>
    </div>`;
   card.append(details);
   const equip=details.querySelector('.collectible-equip'),upgrade=details.querySelector('.collectible-upgrade');
   const diggingUpgrade=details.querySelector('[data-digging] .collectible-upgrade');
   equip.addEventListener('click',()=>changeProgress(id,'equip'));
   upgrade.addEventListener('click',()=>changeProgress(id,'upgrade'));
   diggingUpgrade.addEventListener('click',()=>changeProgress(id,'upgrade-digging'));
   cards.set(id,{card,equip,upgrade,visible:false,stats:details.querySelector('.collectible-level'),
    diggingUpgrade, diggingPrice:details.querySelector('[data-digging] .collectible-price'),
    jobBar:details.querySelector('.collectible-job-xp'), jobStats:details.querySelector('.collectible-job-level'),
    jobToNext:details.querySelector('.collectible-ev-to-next'),
    diggingRate:details.querySelector('.collectible-digging-rate'),
    rubiesContributed:details.querySelector('.collectible-rubies-contributed'),
    contributed:details.querySelector('.collectible-xp-contributed'),
    price:details.querySelector('.collectible-price'),
    bar:details.querySelector('.collectible-xp'),boostEvent:eventName,toNext:details.querySelector('.collectible-xp-to-next'),
    boostRate:details.querySelector('.collectible-boost-rate')});
  }
  updateProgress(latest);
  if(!latest)applyCollectionFilter();
 }catch{if(reads===dialogReads&&token===getToken()&&dialog.open&&galleryKey===null)body.textContent=t('companions.load_error');}
}

function paintCompanionXp(bar, state, previous, visible, label='companions.xp') {
 const fill=bar.firstElementChild;
 const goal=`scaleX(${state.progress})`;
 if(state.progress!==previous?.progress)bar.setAttribute('aria-valuenow',String(Math.round(state.progress*100)));
 if(wholeXp(state.xp)!==wholeXp(previous?.xp))bar.setAttribute('aria-label',t(label,{xp:numbers.format(wholeXp(state.xp))}));
 if(fill.style.transform===goal && state.level===previous?.level)return;
 if(!visible){fill.style.transform=goal;return;}
 const running=fill.getAnimations();
 const start=running.length?getComputedStyle(fill).transform:fill.style.transform;
 for(const animation of running)animation.cancel();
 fill.style.transform=goal;
 const duration=playerXpAnimationDuration(state.level);
 if(!previous||!duration)return;
 const frames=[{transform:start}];
 if(state.level>previous.level){
  frames.push({transform:'scaleX(1)',offset:0.55},{transform:'scaleX(0)',offset:0.55});
 }
 frames.push({transform:goal});
 fill.animate(frames,{duration,easing:'linear'});
}

function wholeXp(xp) {
 return Math.floor(Math.round(xp*1e6)/1e6);
}

function setText(element,value){if(element.textContent!==value)element.textContent=value;}

function paintUpgrade(button, price, state, data, id, action, equipped, available=true) {
 const {nextUpgradeCost,upgrades}=state;
 const digging=action==='upgrade-digging';
 const disabled=readOnly||!equipped||!available||(pendingAction?.id===id&&pendingAction.action===action)||nextUpgradeCost===null||data.coinsBalance<nextUpgradeCost;
 if(button.disabled!==disabled)button.disabled=disabled;
 setText(button,t(digging?'companions.dig_upgrade':nextUpgradeCost===null?'shop.btn.max':'companions.upgrade'));
 const tooltip=!readOnly&&!equipped&&nextUpgradeCost!==null?t('companions.error.not_equipped'):undefined;
 const target=button.parentElement;
 if(target.dataset.tooltip!==tooltip){
  if(tooltip)target.dataset.tooltip=tooltip;
  else delete target.dataset.tooltip;
 }
 const cost=(nextUpgradeCost??(upgrades+1)*(digging?10:1)).toLocaleString('en-US');
 if(price.textContent!==cost){
  price.textContent=cost;
  price.parentElement.setAttribute('aria-label',t('companions.upgrade_price',{price:cost}));
 }
}

function updateProgress(data) {
 if(!data)return;
 const previous=progress?.companions;
 progress=data;
 const slots=dialog.querySelector('.collectible-slots');
 setText(slots.firstElementChild,t('companions.slots',{used:data.equippedCount,total:data.slots}));
 if(data.equippedCount>=data.slots)slots.dataset.tooltip=t('companions.error.slots_full');
 else delete slots.dataset.tooltip;
 for(const [id,{card,equip,upgrade,stats,contributed,price,bar,boostEvent,boostRate,toNext,visible,diggingUpgrade,diggingPrice,jobBar,jobStats,jobToNext,diggingRate,rubiesContributed}] of cards){
  const state=data.companions[id];
  if(!state)continue;
  const {level,upgrades,equipped,event,job}=state;
  card.classList.toggle('collectible-card--equipped',equipped);
  setText(stats,t('companions.stats',{level,upgrades}));
  setText(contributed,t('companions.xp_contribs',{xp:numbers.format(state.xpContributed??0)}));
  paintCompanionXp(bar,state,previous?.[id],visible);
  if(job){
   setText(jobStats,t('companions.job_stats',job));
   setText(rubiesContributed,t('companions.ruby_contribs',{rubies:numbers.format(state.rubiesContributed??0)}));
   setText(jobToNext,t('companions.ev_to_next',{ev:numbers.format(job.eventsToNext)}));
   setText(diggingRate,event?t('companions.digging_rate',{value:numbers.format((job.level+job.upgrades)/10)}):'');
   paintCompanionXp(jobBar,job,previous?.[id]?.job,visible,'companions.job_xp');
   paintUpgrade(diggingUpgrade,diggingPrice,job,data,id,'upgrade-digging',equipped,!!event);
  }
  const eventKey='companions.event.'+event;
  const label=t(eventKey);
  const eventLabel=label===eventKey && event ? event.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase()) : label;
  setText(boostEvent,event?eventLabel:t('companions.no_boost'));
  setText(toNext,t('companions.xp_to_next',{xp:numbers.format(state.xpToNext)}));
  setText(boostRate,event?t('companions.boost',{value:numbers.format((level+upgrades)/10)}):'');
  setText(equip,t(equipped?'companions.unequip':'companions.equip'));
  if(equip.getAttribute('aria-pressed')!==String(equipped))equip.setAttribute('aria-pressed',String(equipped));
  const equipDisabled=readOnly||(pendingAction?.id===id&&pendingAction.action==='equip')||(!equipped&&data.equippedCount>=data.slots);
  if(equip.disabled!==equipDisabled)equip.disabled=equipDisabled;
  paintUpgrade(upgrade,price,state,data,id,'upgrade',equipped);
 }
 applyCollectionFilter();
}

async function changeProgress(id,action) {
 const state=progress?.companions[id],token=getToken(),sequence=request;
 if(!state||!token||readOnly||pendingAction)return;
 if(action!=='equip'&&!state.equipped)return;
 const payload=action==='equip'?{equipped:!state.equipped}:{expectedUpgrades:action==='upgrade-digging'?state.job.upgrades:state.upgrades};
 pendingAction={id,action};++progressRevision;showProgressError();updateProgress(progress);
 let latest=progress;
 try{
  const response=await apiFetch(`/api/collectibles/${id}/${action}`,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),
  });
  const data=await response.json();
  if(token!==getToken())return;
  if(Object.hasOwn(data,'companionUpgradeCost'))updateUpgradeAvailability(data.companionUpgradeCost,data.progression.coinsBalance);
  if(response.ok&&action!=='equip'){
   updateCoinsDisplay(data.progression.coinsBalance);
   refreshCoinsDisplay();
  }
  if(sequence!==request)return;
  latest=data.progression??latest;
  if(!response.ok){
   const key='companions.error.'+data.error;
   showProgressError(t(key)===key?t('msg.error'):t(key));
  }
 }catch{
  if(sequence===request)showProgressError(t('msg.error'));
 }finally{
  if(sequence===request){
   pendingAction=null;++progressRevision;
   if(collectionRead?.reads===dialogReads)collectionRead.again=true;
   if(cards.size)updateProgress(latest);
  }
 }
}

function showProgressError(message='') {
 const error=dialog.querySelector('.collectible-error');
 if(!error)return;
 error.hidden=!message;
 setText(error,message);
}

const claiming=new Set();
async function claim(id,token){
 if(token!==getToken()||claiming.has(token+id))return;
 claiming.add(token+id);
 try{
  const response=await apiFetch(`/api/collectibles/${id}/claim`,{method:'POST'});
  if(response.ok&&token===getToken()){
   await response.json();
   if(token!==getToken())return;
   const profile=await apiFetch('/api/profile');
   if(profile.ok){const data=await profile.json();if(token===getToken())updateRubiesDisplay(data.rubiesBalance,data);}
   changed();
  }
 }catch{}finally{claiming.delete(token+id);}
}

document.addEventListener('click',event=>{if(event.target.closest?.('[data-open-collectibles]'))openCollectibles();});
window.addEventListener('auth-token-change',reset);
window.addEventListener('auth-expired',reset);
window.addEventListener('companion-filter-pref',event=>applyCollectionFilter(event.detail));
window.addEventListener('storage',event=>{if(event.key===null||event.key==='gamebook_auth_token')reset();else if(event.key===collectionKey){readFresh();if(dialog?.open)openCollectibles();else updatePulse();}});
channel?.addEventListener('message',()=>{if(dialog?.open)openCollectibles();else refreshCollection();});
window.addEventListener('companions-changed',()=>{if(dialog?.open)openCollectibles();else refreshCollection();});
window.addEventListener('companion-upgrade-cost-changed',({detail})=>updateUpgradeAvailability(detail.cost,detail.balance));
window.addEventListener('coins-balance-changed',({detail})=>{
 if(detail.token===identity)updateUpgradeAvailability(nextUpgradeCost,detail.balance);
});
window.addEventListener('tracker-display-change',()=>{
 updatePulse();
 if(dialog?.open){
  clearGallery();
  progress=null;
  loadCollection(getToken());
 }else if(!isTrackerSimplified())refreshCollection();
});
window.addEventListener('companion-xp-changed',()=>{
 if(dialog?.open&&progress&&!pendingAction&&dialogReads)loadCollection(getToken());
});
if(identity)refreshCollection();
