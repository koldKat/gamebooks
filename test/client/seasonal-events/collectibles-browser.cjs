// Exercise collection visibility, rewards and dialog lifecycle in Chromium.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const Database=require('better-sqlite3');
const checkBrowser=require('../battlesim/browser-harness.cjs');
const {initializeRubies,rubyInfoForUser}=require('../../../server/db/rubies');
const {initializeCollectibles,createCollectibles}=require('../../../server/db/collectibles');
const {initializeCompanionProgression}=require('../../../server/db/companion-progression');
const items=require('../../../public/js/seasonal-events/collectible-items.json');
const measureMemory=process.env.COMPANIONS_MEASURE_MEMORY==='1';
const project=path.resolve('.'),root=fs.mkdtempSync(path.join(process.env.TMPDIR||'/tmp','collectibles-browser-'));
const db=new Database(':memory:');
db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,is_admin INTEGER DEFAULT 0,ui_prefs TEXT,
 xp INTEGER DEFAULT 0,coins_spent INTEGER DEFAULT 0,bonus_coins INTEGER DEFAULT 10,bonus_gc_mint_purchased INTEGER DEFAULT 0);
INSERT INTO users(id,is_admin,ui_prefs,bonus_coins) VALUES(1,1,'{}',30),(2,0,'{}',10);
CREATE TABLE user_diamonds(user_id INTEGER PRIMARY KEY,diamonds_earned INTEGER NOT NULL DEFAULT 0);`);
initializeRubies(db);initializeCollectibles(db);
const progression=initializeCompanionProgression(db,[{event:'idle_heartbeat',amount:1}],{
 computeLevel:xp=>Math.floor((Math.sqrt(1+8*xp/1000)-1)/2),
 xpForLevel:level=>500*level*(level+1),coinBalance:user=>user.bonus_coins-user.coins_spent,pick:()=>0,
});
let timestamp=Date.parse('2026-10-31T14:30:42Z');
const store=createCollectibles(db,{now:()=>timestamp});
let pushes=0;
const route={exports:{}};
vm.runInNewContext(fs.readFileSync('server/routes/collectibles.js','utf8'),{module:route,require(name){
 if(name==='../request-helpers')return{
  authenticate:async(req,res)=>{const userId={'Bearer one':1,'Bearer two':2}[req.headers.authorization];if(!userId){send(res,401,{});return null;}return userId;},
  readBody:async req=>{let body='';for await(const chunk of req)body+=chunk;return JSON.parse(body);},
  send,isRequestImpersonating:()=>false,
 };
 if(name==='../db/connection')return{db};
 if(name==='../db/collectibles')return{createCollectibles:()=>store};
 if(name==='../db/companion-progression')return{getCompanionProgression:()=>progression};
 if(name==='../sse')return{userBadgePush:()=>pushes++};
 throw Error(name);
},URL});
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));}
const indexHtml=fs.readFileSync('public/index.html','utf8');
const gift=indexHtml.match(/<button id="collectibles-btn"[\s\S]*?<\/button>/)[0];
if(!indexHtml.includes(gift+'\n              <button id="display-settings-btn"'))throw Error('Gift belongs beside the app header settings');
const header=indexHtml.slice(indexHtml.indexOf('<div id="app-banner">'),indexHtml.indexOf('<div id="books-tip-bar">'));
const trackerPanels=[...indexHtml.matchAll(/<template data-tracker-panel="(?!lucky-coin)[^"]+"[\s\S]*?<\/template>/g)].map(match=>match[0]).join('');
const trackerSetting=indexHtml.match(/<div class="tracker-setting-row">[\s\S]*?<\/div>/)[0];
const html=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/layouts/landing.css"><link rel="stylesheet" href="/css/base/reduce-motion.css"><link rel="stylesheet" href="/css/layouts/responsive.css"><link rel="stylesheet" href="/css/seasonal/events.css"><link rel="stylesheet" href="/css/components/collectibles.css"><link rel="stylesheet" href="/css/components/tooltip.css"><style>body{background:#141d29;color:#ccc;font:14px sans-serif;margin:18px}#landing-wrapper{position:static;display:block}#rubies-display{position:fixed;right:18px;bottom:18px}</style>
<div id="landing-wrapper">${header}</div><button id="rubies-display"></button><section hidden>${trackerPanels}</section>${trackerSetting}
<script>addEventListener('error',e=>document.body.dataset.failure=e.error?.stack||e.message);addEventListener('unhandledrejection',e=>document.body.dataset.failure=e.reason?.stack||String(e.reason));</script>
<script type="module">
const check=(v,s)=>{if(!v)throw Error(s);},delay=ms=>new Promise(r=>setTimeout(r,ms));
const until=async fn=>{for(let i=0;i<100;i++){if(await fn())return;await delay(25);}throw Error('Timed out');};
const {setToken,clearToken}=await import('/js/core/state.js');setToken('one');
let activePreviewObservers=0;
const scheduledTimers=new Set(),nativeTimeout=window.setTimeout,nativeClear=window.clearTimeout;
window.setTimeout=(callback,ms,...args)=>{let id;id=nativeTimeout(()=>{scheduledTimers.delete(id);callback(...args);},ms);scheduledTimers.add(id);return id;};
window.clearTimeout=id=>{scheduledTimers.delete(id);nativeClear(id);};
const NativeObserver=window.IntersectionObserver;
window.IntersectionObserver=class extends NativeObserver{constructor(...args){super(...args);activePreviewObservers++;}disconnect(){super.disconnect();activePreviewObservers--;}};
const {openCollectibles}=await import('/js/seasonal-events/collectibles.js');
const {cursorDesigns}=await import('/js/seasonal-events/cursor-designs.js');
const {createRotatingCursor}=await import('/js/seasonal-events/rotating-cursor.js');
const {recordSeenCompanion}=await import('/js/seasonal-events/collectibles.js');
const {updateShopSnapshot,updateCoinsDisplay}=await import('/js/progression/shop.js');
const {applyTrackerDisplayPreference}=await import('/js/ui-helpers/tracker-display.js');
const {syncPrefs}=await import('/js/ui-helpers/prefs.js');
const api=async()=>fetch('/api/collectibles',{headers:{Authorization:'Bearer '+localStorage.getItem('gamebook_auth_token')}}).then(r=>r.json());
const giftStyle=getComputedStyle(document.getElementById('collectibles-btn')),settingsStyle=getComputedStyle(document.getElementById('display-settings-btn'));
for(const property of ['width','height','padding','borderRadius','borderColor','backgroundColor','color'])check(giftStyle[property]===settingsStyle[property],'gift matches header button '+property);
check(document.querySelector('#collectibles-btn .companion-icon').getBoundingClientRect().width>0,'the header displays the companion icon');
const companionButton=document.getElementById('collectibles-btn');
const updateOffer=(cost,balance)=>updateShopSnapshot({
 companionUpgradeCost:cost,coinsBalance:balance,level:0,xp:0,xpBoostPurchased:0,bonusHeartbeatXp:0,
 bonusGcChancePurchased:0,bonusGcMintPurchased:0,bonusUndos:0,bonusFastTravels:0,
});
const pulses=()=>companionButton.classList.contains('collectibles-btn--new');
updateOffer(10,9);
check(!pulses(),'an unaffordable upgrade stays quiet');
updateCoinsDisplay(10);
check(pulses()&&getComputedStyle(companionButton).animationDuration==='4s','an affordable upgrade uses the shared pulse');
applyTrackerDisplayPreference('1');
check(!pulses(),'simplified tracker hides the upgrade indicator');
applyTrackerDisplayPreference('0');
check(pulses(),'restoring the full tracker restores the upgrade indicator');
updateOffer(null,10);
check(!pulses(),'the button stops pulsing when no upgrade remains');
check(Object.keys(${JSON.stringify(items)}).sort().join()===Object.values(cursorDesigns).flat().map(d=>d.id).sort().join(),'server and client item registry agree');
let stop=createRotatingCursor(cursorDesigns.halloween,{random:()=>0,onSeen:recordSeenCompanion,switchDelay:()=>500});
await delay(60);check((await api()).items.length===0,'hidden mouse companion does not collect');
check(!document.querySelector('dialog')&&activePreviewObservers===0,'closed collection has no item DOM or preview observers');
document.dispatchEvent(new PointerEvent('pointermove',{pointerType:'touch',clientX:140,clientY:140}));await delay(60);check((await api()).items.length===0,'touch cannot collect invisible cursor');
document.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:140,clientY:140}));
await until(async()=> (await api()).items.includes('pumpkin'));
await until(()=>document.querySelector('.seasonal-mummy'));
await until(async()=> (await api()).items.includes('mummy'));
stop();check(!document.querySelector('.seasonal-cursor-particles'),'transition removes particle canvas');
await until(()=>document.querySelector('[data-open-collectibles]').classList.contains('collectibles-btn--new'));
check(getComputedStyle(document.querySelector('[data-open-collectibles]')).animationDuration==='4s','new collection pulses at the shared button rate');
check(getComputedStyle(document.querySelector('[data-open-collectibles]')).color==='rgb(74, 222, 128)','new collection turns the gift button green');
check(getComputedStyle(document.querySelector('#collectibles-btn .companion-icon')).backgroundColor==='rgb(74, 222, 128)','the companion artwork visibly inherits green');
document.body.classList.add('reduce-motion');
check(getComputedStyle(document.querySelector('[data-open-collectibles]')).animationName==='none','reduced animations stop the gift pulse');
check(getComputedStyle(document.querySelector('[data-open-collectibles]')).color==='rgb(74, 222, 128)','reduced animations retain the green unread indicator');
document.body.classList.remove('reduce-motion');
check(getComputedStyle(document.querySelector('[data-open-collectibles]')).animationDuration==='4s','reenabling animations restores the shared pulse');
document.querySelector('[data-open-collectibles]').click();await until(()=>document.querySelectorAll('.collectible-item').length===2);
check([...document.querySelectorAll('.collectible-quantity')].length===2&&[...document.querySelectorAll('.collectible-quantity')].every(el=>el.textContent==='x1'),'admin sees single-copy counts');
check(!document.querySelector('[data-open-collectibles]').classList.contains('collectibles-btn--new'),'opening stops the pulse');
await until(()=>getComputedStyle(document.querySelector('[data-open-collectibles]')).color===settingsStyle.color);
check(document.querySelectorAll('.collectible-item--new').length===2,'new items start with highlighted borders');
check(getComputedStyle(document.querySelector('.collectible-item--new .collectible-art')).animationDuration==='4s','new companion borders pulse at the shared button rate');
const hovered=document.querySelector('.collectible-item--new');
const hoveredId=hovered.querySelector('[data-cursor-preview]').dataset.cursorPreview;
hovered.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'touch'}));
check(hovered.classList.contains('collectible-item--new'),'touch entry keeps the highlight');
hovered.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
check(!hovered.classList.contains('collectible-item--new')&&document.querySelectorAll('.collectible-item--new').length===1,'mouse entry clears only the hovered highlight');
await openCollectibles();
check(!document.querySelector('[data-cursor-preview="'+hoveredId+'"]').closest('.collectible-card').classList.contains('collectible-item--new'),'a dialog refresh keeps the hovered highlight cleared');
document.querySelector('[data-dialog-close]').click();
await openCollectibles();
check(!document.querySelector('.collectible-item--new'),'opening and closing clears border pulses without clicking items');
const gridView=document.querySelector('.collectible-views [value="grid"]');
const detailedView=document.querySelector('.collectible-views [value="details"]');
check(gridView.getAttribute('aria-label')==='Grid View'&&detailedView.getAttribute('aria-label')==='Detailed View'&&
      gridView.querySelector('svg')&&detailedView.querySelector('svg')&&detailedView.getAttribute('aria-pressed')==='true',
      'the full dialog opens in Detailed View with labeled icons');
const viewBounds=gridView.parentElement.getBoundingClientRect();
const filterBounds=document.querySelector('.collectible-filter').getBoundingClientRect();
check(viewBounds.left>filterBounds.right&&viewBounds.top===filterBounds.top,'view icons sit across from the filter');
gridView.click();
await until(()=>document.querySelector('.collectible-item--with-bars'));
check(gridView.getAttribute('aria-pressed')==='true'&&
      document.querySelectorAll('.collectible-item').length===2&&
      !document.querySelector('.collectible-details')&&
      document.querySelector('.collectible-filter select')&&
      document.querySelector('.collectible-slots').textContent==='0 of 1 companion slots equipped',
      'Grid View keeps the filter and slot count without mounting progress controls');
for(const tile of document.querySelectorAll('.collectible-item')){
 const bars=[...tile.querySelectorAll('.collectible-grid-bars [role="progressbar"]')];
 check(bars.length===2&&bars.every(bar=>getComputedStyle(bar).height==='2px'&&bar.getAttribute('aria-valuenow')==='0')&&
       bars[1].classList.contains('collectible-job-xp'),'Grid View shows two thin, populated progress tracks');
 const badge=tile.querySelector('.collectible-quantity');
 check(badge?.textContent==='x1','admin sees single-copy counts in Grid View');
 const tileRect=tile.getBoundingClientRect(),badgeRect=badge.getBoundingClientRect();
 check(tileRect.right-badgeRect.right<=4&&badgeRect.top-tileRect.top<=4&&
       getComputedStyle(badge).pointerEvents==='none','grid badge is in the top-right and does not intercept clicks');
}
const gridFilter=document.querySelector('.collectible-filter select');
gridFilter.value='equipped';
gridFilter.dispatchEvent(new Event('change'));
check([...document.querySelectorAll('.collectible-item')].every(item=>getComputedStyle(item).display==='none'),
      'the equipped filter hides unequipped grid items');
gridFilter.value='all';
gridFilter.dispatchEvent(new Event('change'));
await until(async()=> (await fetch('/api/prefs').then(r=>r.json())).companionView==='grid');
detailedView.click();
await until(()=>document.querySelector('.collectible-details'));
check(detailedView.getAttribute('aria-pressed')==='true'&&document.querySelector('.collectible-filter'),
      'Detailed View restores the full collection controls');
gridView.click();
document.querySelector('[data-dialog-close]').click();
await openCollectibles();
check(document.querySelector('.collectible-views [value="grid"]').getAttribute('aria-pressed')==='true'&&
      document.querySelector('.collectibles-simple .collectible-item'),'reopening restores the chosen view even if a grid request was interrupted');
await until(async()=> (await fetch('/api/prefs').then(r=>r.json())).companionView==='grid');
await fetch('/api/prefs',{method:'PATCH',body:JSON.stringify({companionView:'details'})});
await syncPrefs({renderBooks:false});
await until(()=>document.querySelector('.collectible-details'));
check(document.querySelector('.collectible-views [value="details"]').getAttribute('aria-pressed')==='true',
      'a view preference synced from another device updates the open dialog');
await recordSeenCompanion('pumpkin');
check(!document.querySelector('[data-open-collectibles]').classList.contains('collectibles-btn--new')&&!document.querySelector('.collectible-item--new'),'an existing companion does not become new again');
check(document.querySelector('dialog').open,'gift opens dialog');
check(!document.querySelector('dialog').textContent.match(/diamond|claim|reward|year/i),'no reward hints');
check(getComputedStyle(document.querySelector('.collectible-item')).cursor==='default','no click cursor hint');
const tile=document.querySelector('.collectible-item');
const pumpkinRow=document.querySelector('[data-cursor-preview="pumpkin"]').closest('.collectible-card');
const eventName=pumpkinRow.querySelector('.collectible-boost-event'),eventRate=pumpkinRow.querySelector('.collectible-boost-rate');
const pumpkinName=pumpkinRow.querySelector('.collectible-name'),toNext=pumpkinRow.querySelector('.collectible-xp-to-next');
check(eventName.textContent==='Heartbeat'&&eventName.getBoundingClientRect().top>=pumpkinName.getBoundingClientRect().bottom&&
      getComputedStyle(eventName).color==='rgb(140, 240, 165)','the green event name sits beneath the companion name');
check(toNext.textContent==='1,000 XP to next level'&&eventRate.textContent==='+0% XP'&&
      toNext.getBoundingClientRect().right<=eventRate.getBoundingClientRect().left,'XP to next level and boost rate share the former event row');
const tileRow=tile.closest('.collectible-card');
const tileName=tileRow.querySelector('.collectible-name');
check(!tileRow.dataset.tooltip&&!tile.contains(tileName)&&!tileName.closest('[data-tooltip]'),'the tooltip is scoped to the sprite');
check(!tile.title&&tile.dataset.tooltip.includes('Halloween')&&tile.dataset.tooltip.includes('2026'),'hover gives event and collection date without browser title');
await delay(2);tile.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:160,clientY:200}));tile.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
const tip=document.getElementById('app-tooltip');check(tip.closest('dialog')&&getComputedStyle(tip).display==='block'&&getComputedStyle(tip).backgroundColor==='rgb(31, 41, 55)','themed tooltip appears in dialog top layer');
tileName.click();tileRow.querySelector('.collectible-details').click();
check((await fetch('/api/profile',{headers:{Authorization:'Bearer one'}}).then(r=>r.json())).rubiesBalance===0,'clicking outside the sprite does not claim a reward');
const equip=tile.closest('.collectible-card').querySelector('.collectible-equip');
check(getComputedStyle(equip).opacity==='1'&&getComputedStyle(equip).pointerEvents!=='none','Equip remains visible and interactive without hovering the row');
const unequippedButtonColor=getComputedStyle(equip).backgroundColor;
const artCard=tile.closest('.collectible-art'),detailsCard=tileRow.querySelector('.collectible-details');
const unequippedCardColor=getComputedStyle(artCard).backgroundColor;
equip.click();await until(()=>equip.textContent==='Unequip');
check(getComputedStyle(equip).backgroundColor!==unequippedButtonColor&&getComputedStyle(artCard).backgroundColor!==unequippedCardColor&&
      getComputedStyle(artCard).backgroundColor===getComputedStyle(detailsCard).backgroundColor,'equipment tints both matching cards');
check(artCard.contains(tileName)&&tileName.getBoundingClientRect().top>=tile.getBoundingClientRect().bottom&&
      artCard.getBoundingClientRect().right<detailsCard.getBoundingClientRect().left,'the caption is under the sprite in its own card');
check(document.querySelector('.collectible-slots').textContent==='1 of 1 companion slots equipped','equip refreshes the occupied slot count');
check([...document.querySelectorAll('.collectible-equip')].some(button=>button!==equip&&button.disabled),'the second companion needs a free slot');
const xpBar=tile.closest('.collectible-card').querySelector('.collectible-xp');
const jobBar=tileRow.querySelector('.collectible-job-xp');
const jobToNext=tileRow.querySelector('.collectible-ev-to-next');
check(jobToNext.textContent==='1,000 EV to next Job Level'&&jobToNext.getBoundingClientRect().top>=jobBar.getBoundingClientRect().bottom,'the EV counter sits below the Job Level bar');
const diggingRate=tileRow.querySelector('.collectible-digging-rate');
const rubyContribs=tileRow.querySelector('.collectible-rubies-contributed');
check(diggingRate.textContent==='+0% EV'&&diggingRate.getBoundingClientRect().top>=jobBar.getBoundingClientRect().bottom,'the EV rate sits below the Job Level bar');
check(rubyContribs.textContent==='+0 ruby contribs'&&rubyContribs.getBoundingClientRect().bottom<=jobBar.getBoundingClientRect().top,'ruby contributions sit above the Job Level bar');
const digUpgrade=tileRow.querySelector('[data-digging] button');
check(jobBar.getBoundingClientRect().left>=equip.getBoundingClientRect().right&&
      xpBar.getBoundingClientRect().width===jobBar.getBoundingClientRect().width&&
      jobBar.getBoundingClientRect().top>xpBar.getBoundingClientRect().top,'both XP bars are stacked to the right of the buttons');
const xpFill=xpBar.firstElementChild;
const contributed=tileRow.querySelector('.collectible-xp-contributed');
check(contributed.textContent==='+0 XP contribs'&&contributed.getBoundingClientRect().bottom<=xpBar.getBoundingClientRect().top,'only contributed XP appears above the bar');
check(getComputedStyle(rubyContribs).color==='rgb(251, 113, 133)','ruby contributions use the bright red accent');
check(getComputedStyle(diggingRate).color===getComputedStyle(tileRow.querySelector('.collectible-boost-rate')).color,'both percentage rates use the same color');
const upgrade=tileRow.querySelector('.collectible-upgrade'),price=tileRow.querySelector('.collectible-price');
check(upgrade.disabled&&price.textContent==='1'&&price.getBoundingClientRect().right<upgrade.getBoundingClientRect().left,'the next price sits left of Max');
async function grantXp(amount){
 await fetch('/xp/'+amount,{method:'POST'});
 window.dispatchEvent(new Event('companion-xp-changed'));
}
await grantXp(600);
await until(()=>xpBar.getAttribute('aria-valuenow')==='60');
check(toNext.textContent==='400 XP to next level','remaining XP updates when the companion earns XP');
check(contributed.textContent==='+0 XP contribs','XP earned by the companion does not count as XP credited to the player');
check(xpFill.getAnimations().length===0,'level 0 updates immediately, matching the player bar');
await grantXp(600);
await until(()=>xpBar.getAttribute('aria-valuenow')==='10');
const levelTween=xpFill.getAnimations()[0];
check(levelTween.effect.getTiming().duration===100,'level 1 companion XP uses the player duration of 100 ms');
check(levelTween.effect.getKeyframes().some(frame=>frame.transform==='scaleX(1)'),'level-up fills the old level before advancing');
await levelTween.finished;
check(upgrade.textContent==='Upgrade'&&price.textContent==='1'&&!upgrade.disabled,'the price stays next to the unlocked upgrade');
equip.click();
await until(()=>equip.textContent==='Equip');
check(upgrade.textContent==='Upgrade'&&upgrade.disabled,'an unequipped companion cannot upgrade even with XP and gold available');
const upgradeRect=upgrade.getBoundingClientRect();
const tooltipTarget=document.elementFromPoint(upgradeRect.left+upgradeRect.width/2,upgradeRect.top+upgradeRect.height/2);
check(tooltipTarget===upgrade.parentElement&&tooltipTarget.dataset.tooltip==='Equip companion to upgrade','the disabled button exposes a themed hover target');
equip.click();
await until(()=>equip.textContent==='Unequip'&&!upgrade.disabled);
check(!upgrade.parentElement.hasAttribute('data-tooltip'),'equipping clears the upgrade hint');
document.body.classList.add('reduce-motion');
await grantXp(200);
await until(()=>xpBar.getAttribute('aria-valuenow')==='20');
const reducedMotionTween=xpFill.getAnimations()[0];
check(reducedMotionTween?.effect.getTiming().duration===100,'Reduce Animations leaves companion XP animated at the player duration');
await reducedMotionTween.finished;
document.body.classList.remove('reduce-motion');
const otherCard=[...document.querySelectorAll('.collectible-card')].find(card=>card!==tileRow);
const otherSprite=otherCard.querySelector('.season-cursor-preview').firstElementChild;
let unrelatedChanges=0;
const unrelatedUpdates=new MutationObserver(records=>{unrelatedChanges+=records.length;});
unrelatedUpdates.observe(otherCard.querySelector('.collectible-details'),{subtree:true,childList:true,attributes:true});
const upgradeSize=upgrade.getBoundingClientRect();
upgrade.click();
await openCollectibles();
await until(()=>upgrade.textContent==='Max'&&price.textContent==='2');
const maxSize=upgrade.getBoundingClientRect();
check(maxSize.width===upgradeSize.width&&maxSize.height===upgradeSize.height,'Upgrade and Max have the same dimensions');
check(otherCard.isConnected&&otherCard.querySelector('.season-cursor-preview').firstElementChild===otherSprite,'upgrading keeps other cards and sprites mounted');
check(unrelatedChanges+unrelatedUpdates.takeRecords().length===0,'upgrading does not rewrite unrelated companion details');
unrelatedUpdates.disconnect();
await fetch('/job',{method:'POST'});
window.dispatchEvent(new Event('companion-xp-changed'));
await until(()=>tileRow.querySelector('.collectible-job-level').textContent.includes('Job Lvl 1'));
check(jobToNext.textContent==='2,000 EV to next Job Level','remaining EV resets to the next level threshold');
check(rubyContribs.textContent==='+2 ruby contribs','the ruby total includes the digging and Job Level rewards');
check(!digUpgrade.disabled&&tileRow.querySelector('[data-digging] .collectible-price').textContent==='10','Job Level 1 unlocks the 10-gold digging upgrade');
digUpgrade.click();
await until(()=>diggingRate.textContent==='+0.2% EV');
check(digUpgrade.disabled,'digging upgrades stop at the companion Job Level');
equip.click();await until(()=>equip.textContent==='Equip');
check(getComputedStyle(equip).backgroundColor===unequippedButtonColor&&getComputedStyle(artCard).backgroundColor===unequippedCardColor&&
      getComputedStyle(detailsCard).backgroundColor===unequippedCardColor,'unequip restores the neutral colors');
await until(()=>document.querySelectorAll('.season-cursor-preview > *').length===2);
document.querySelector('.collectible-item').click();document.querySelector('.collectible-item').click();
await until(()=>document.getElementById('rubies-display').textContent.trim()==='1');
await delay(200);check(!document.querySelector('dialog .reward-float--rubies'),'diamonds remain silent');
document.querySelector('.collectible-item').click();await delay(60);check(!document.querySelector('dialog .reward-float--rubies'),'cooldown click stays silent');
const balance=await fetch('/api/profile',{headers:{Authorization:'Bearer one'}}).then(r=>r.json());check(balance.rubiesBalance===1,'single blue diamond for repeated interaction');
await fetch('/advance/2027',{method:'POST'});
await recordSeenCompanion('pumpkin','halloween:2027-10-31');
await until(()=>document.querySelector('[data-cursor-preview="pumpkin"]')?.closest('.collectible-art').querySelector('.collectible-quantity')?.textContent==='x2');
check((await api()).quantities.pumpkin===2,'next occurrence is collected without reloading the tab');
await fetch('/api/collectibles/pumpkin/claim',{method:'POST',headers:{Authorization:'Bearer one'}});
check((await fetch('/api/profile',{headers:{Authorization:'Bearer one'}}).then(r=>r.json())).rubiesBalance===1,'extra stock does not reset the rolling diamond cooldown');
let hidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});document.dispatchEvent(new Event('visibilitychange'));
check(!document.querySelector('.season-cursor-preview > *'),'hidden dialog previews stop');hidden=false;document.dispatchEvent(new Event('visibilitychange'));await until(()=>document.querySelectorAll('.season-cursor-preview > *').length===2);
setToken('two');check(!document.querySelector('dialog').open&&!document.querySelector('.season-cursor-preview > *'),'account switch closes and disposes collection');
await openCollectibles();check(!document.querySelector('.collectible-item'),'other player sees empty collection');
const empty=document.querySelector('.collectibles-body [role="status"]');
check(empty?.textContent==='You have no companions yet.'&&empty.getBoundingClientRect().height>0,'empty collection has a visible message');
check(!document.querySelector('dialog .season-cursor-gallery')&&activePreviewObservers===0,'empty collection creates no preview work');
await recordSeenCompanion('pumpkin','halloween:2027-10-31');
await until(()=>document.querySelector('.collectible-item'));
check(!document.querySelector('.collectible-quantity'),'regular player has no x1 badge');
document.querySelector('.collectible-views [value="grid"]').click();
await until(()=>document.querySelector('.collectible-item--with-bars'));
check(!document.querySelector('.collectible-quantity'),'regular player also has no x1 badge in Grid View');
await fetch('/advance/2028',{method:'POST'});
await recordSeenCompanion('pumpkin','halloween:2028-10-31');
await until(()=>document.querySelector('.collectible-item--with-bars .collectible-quantity')?.textContent==='x2');
document.querySelector('.collectible-views [value="details"]').click();
await until(()=>document.querySelector('.collectible-art .collectible-quantity')?.textContent==='x2');
const badge=document.querySelector('.collectible-quantity'),preview=badge.closest('.collectible-art'),card=preview.querySelector('.collectible-item');
check(!card.contains(badge)&&getComputedStyle(badge).pointerEvents==='none','quantity badge has no claim interaction');
const badgeRect=badge.getBoundingClientRect(),previewRect=preview.getBoundingClientRect();
check(previewRect.right-badgeRect.right<=4&&badgeRect.top-previewRect.top<=4,'quantity fits at the top-right of the animation tile');
const row=card.closest('.collectible-card'),bar=row.querySelector('.collectible-xp'),boost=row.querySelector('.collectible-boost');
check(bar.getBoundingClientRect().left>card.getBoundingClientRect().right&&boost.getBoundingClientRect().top>=bar.getBoundingClientRect().bottom,'sprite sits left of the XP bar with the boosted event beneath it');
clearToken();check(!document.querySelector('dialog').open,'logout closes collection');
setToken('one');await fetch('/seed',{method:'POST'});await openCollectibles();await until(()=>document.querySelectorAll('.season-cursor-preview > *').length>=4);
check(document.querySelectorAll('.collectible-item').length===${Object.keys(items).length},'all registered items can be collected');
check(document.querySelectorAll('.season-cursor-preview > *').length>3&&scheduledTimers.size>15,'all visible collection previews schedule their animations');
for (const preview of document.querySelectorAll('.collectible-item [data-cursor-preview]')) {
  preview.scrollIntoView({block:'center',behavior:'instant'});
  await until(()=>preview.firstElementChild).catch(error=>{
    throw new Error(preview.dataset.cursorPreview+' did not start its preview when visible',{cause:error});
  });
  check(preview.childElementCount===1,preview.dataset.cursorPreview+' mounts exactly one sprite');
}
const collection=await api();
const displayed=[...document.querySelectorAll('.collectible-item [data-cursor-preview]')].map(node=>node.dataset.cursorPreview);
check(displayed.every((id,i)=>!i||collection.collectedAt[displayed[i-1]]>=collection.collectedAt[id]),'newest collection date first');
check(new Set(displayed.map(id=>collection.collectedAt[id])).size===${Object.keys(items).length},'ordering checked against distinct dates');
document.body.classList.add('reduce-motion');await delay(25);
const pumpkinPreview=document.querySelector('[data-cursor-preview="pumpkin"]');
pumpkinPreview.scrollIntoView({block:'center'});
await until(()=>document.querySelector('dialog .seasonal-pumpkin'));
const collectiblePumpkin=document.querySelector('dialog .seasonal-pumpkin');
collectiblePumpkin.classList.add('is-clacking');
check(scheduledTimers.size>0&&getComputedStyle(collectiblePumpkin.querySelector('.seasonal-pumpkin__upper-teeth')).animationName==='pumpkin-clack-upper','collectibles animate with reduced app animations');
collectiblePumpkin.classList.remove('is-clacking');document.body.classList.remove('reduce-motion');
const columns=getComputedStyle(document.querySelector('.season-cursor-gallery')).gridTemplateColumns.split(' ').length;
check(columns===1,'one companion per row');
check(document.querySelector('dialog').getBoundingClientRect().right<=innerWidth,'dialog fits viewport');
document.querySelector('.collectible-card:nth-child(3) .collectible-item').click();await until(async()=> (await fetch('/api/profile',{headers:{Authorization:'Bearer one'}}).then(r=>r.json())).rubiesBalance>=2);
const runningXp=document.querySelector('.collectible-xp-fill').animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],10000);
document.querySelector('[data-dialog-close]').click();check(!document.querySelector('.collectible-item,.season-cursor-preview > *')&&activePreviewObservers===0&&scheduledTimers.size===0,'close immediately unloads every item, timer and observer ('+scheduledTimers.size+' timers, '+activePreviewObservers+' observers)');
check(runningXp.playState==='idle','close cancels XP animations before removing their elements');
check(!document.querySelector('dialog #app-tooltip'),'close releases the tooltip immediately');
await openCollectibles();await until(()=>document.querySelectorAll('.season-cursor-preview > *').length>=4);
document.querySelector('.collectible-card:nth-child(4) .collectible-item').click();await until(async()=> (await fetch('/api/profile',{headers:{Authorization:'Bearer one'}}).then(r=>r.json())).rubiesBalance>=3);await delay(250);
const {initTrackerDisplay,initTrackerDisplaySetting}=await import('/js/ui-helpers/tracker-display.js');
const {applyTranslations}=await import('/js/i18n.js');
const {showToast}=await import('/mobile/js/toast.js');
const {floatiesEnabled}=await import('/js/progression/floaties.js');
localStorage.setItem('ui_prefs_v1:null',JSON.stringify({simplifyTracker:'1'}));
initTrackerDisplay();
const selector='.books-currencies, #books-app-xp-panel, #books-xp-summary, #play-xp-summary, #profile-xp-bar, #bonus-gc-btn';
check(!document.querySelector(selector),'saved simple mode does not mount tracker panels at startup');
applyTranslations();
const simpleSetting=document.getElementById('simplify-tracker-cb');
const simpleHelp=document.querySelector('.tracker-setting-help');
simpleHelp.click();
check(document.querySelector('#app-tooltip').textContent.includes('Progress continues in the background'),'help shows the themed explanation on tap');
simpleHelp.click();
let savedMode=null;
initTrackerDisplaySetting(patch=>{savedMode=patch.simplifyTracker;});
await until(()=>document.querySelector('#collectibles-dialog.collectibles-simple .collectible-item span'));
check(document.querySelectorAll('.collectible-item').length===${Object.keys(items).length},'simple grid keeps all companions');
check(!document.querySelector('.collectible-quantity, .collectible-details, .collectible-slots, .collectible-views, .collectible-grid-bars'),
      'simplified tracker mounts neither the view buttons nor the progression controls');
const pumpkinXp=async()=> (await fetch('/api/collectibles?progress=1',{headers:{Authorization:'Bearer one'}}).then(r=>r.json())).progression.companions.pumpkin.xp;
const xpBeforeSimpleReward=await pumpkinXp();
await grantXp(200);
check(await pumpkinXp()>xpBeforeSimpleReward,'companion XP continues while the progression controls are unmounted');
showToast('+10 XP');
check(!document.querySelector('#m-toast')&&!floatiesEnabled(),'mobile XP toast stays unmounted');
simpleSetting.click();
check(savedMode==='0'&&document.querySelectorAll(selector).length===6,'disabling simple mode remounts every panel');
await until(()=>document.querySelector('.collectible-details'));
check(floatiesEnabled()&&document.querySelector('.collectible-quantity'),'full companions and floaties return');
simpleSetting.click();
check(savedMode==='1'&&!document.querySelector(selector),'enabling simple mode removes the existing panel nodes');
await until(()=>document.querySelector('#collectibles-dialog.collectibles-simple .collectible-item span'));
simpleSetting.click();
await until(()=>document.querySelector('.collectible-details'));
localStorage.setItem('ui_prefs_v1:null',JSON.stringify({simplifyTracker:'0'}));
clearToken();
check(!document.querySelector('#bonus-gc-btn'),'guest view unmounts the lucky coin');
check(getComputedStyle(document.getElementById('collectibles-btn')).display==='none','guest view hides the companions button');
setToken('one');
check(document.querySelector('#bonus-gc-btn'),'signing back in mounts the lucky coin');
check(getComputedStyle(document.getElementById('collectibles-btn')).display!=='none','signing back in reveals the companions button');
await openCollectibles();
await until(()=>document.querySelector('.collectible-details'));
const filterTrigger=document.querySelector('.collectible-filter [role="combobox"]');
const slotsLine=document.querySelector('.collectible-slots');
check(filterTrigger.getBoundingClientRect().top>=slotsLine.getBoundingClientRect().bottom,'filter sits below the slot count');
check(getComputedStyle(document.querySelector('.collectible-filter select')).display==='none'&&
      getComputedStyle(filterTrigger).backgroundColor==='rgb(40, 53, 67)'&&
      getComputedStyle(filterTrigger).fontSize===getComputedStyle(document.querySelector('.collectibles-body')).fontSize,
      'only the themed filter button is visible and it keeps the dialog text size');
const chooseFilter=label=>{
 document.querySelector('.collectible-filter [role="combobox"]').click();
 const option=[...document.querySelectorAll('dialog [role="option"]')].find(row=>row.textContent===label);
 check(option?.getBoundingClientRect().height>0,'filter menu is visible inside the modal');
 option.click();
};
const visibleCards=()=>document.querySelectorAll('.collectible-card:not([hidden])').length;
chooseFilter('Equipped');
check(visibleCards()===0&&document.querySelector('.collectibles-empty:not([hidden])'),'equipped filter shows an empty state');
await until(async()=> (await fetch('/api/prefs').then(r=>r.json())).companionFilter==='equipped');
document.querySelector('[data-dialog-close]').click();
await openCollectibles();
check(visibleCards()===0,'reopening keeps the equipped filter');
await fetch('/api/prefs',{method:'PATCH',body:JSON.stringify({companionFilter:'unequipped'})});
await syncPrefs({renderBooks:false});
check(visibleCards()===${Object.keys(items).length},'a preference synced from another device updates the open dialog');
document.querySelector('.collectible-equip').click();
await until(()=>visibleCards()===${Object.keys(items).length}-1);
simpleSetting.click();
await until(()=>document.querySelector('#collectibles-dialog.collectibles-simple .collectible-item span'));
check(!document.querySelector('.collectible-filter')&&document.querySelectorAll('.collectible-item').length===${Object.keys(items).length},'simple view ignores the saved filter');
simpleSetting.click();
await until(()=>visibleCards()===${Object.keys(items).length}-1);
chooseFilter('All');
check(visibleCards()===${Object.keys(items).length},'All restores every card');
if(${measureMemory}){
 const checkpoint=async name=>{
  document.body.dataset.memoryCheckpoint=name;
  await until(()=>document.body.dataset.memoryAck===name);
 };
 const close=()=>document.querySelector('[data-dialog-close]').click();
 close();await checkpoint('closed-warm');
 for(let cycle=0;cycle<12;cycle++){
  await openCollectibles();
  await until(()=>document.querySelectorAll('.season-cursor-preview > *').length>=4);
  const top=document.querySelector('.season-cursor-preview');
  const bottom=document.querySelector('.collectible-card:last-child .season-cursor-preview');
  bottom.scrollIntoView({block:'center',behavior:'instant'});
  await until(()=>bottom.firstElementChild&&!top.firstElementChild);
  await openCollectibles();
  check(bottom.childElementCount===1,'refresh keeps one sprite after scrolling');
  if(cycle===11)await checkpoint('open-last-cycle');
  close();
  check(activePreviewObservers===0&&scheduledTimers.size===0,'each close releases all timers and observers');
 }
 await checkpoint('closed-after-12-cycles');
}
document.querySelector('[data-dialog-close]').click();
const forum=document.createElement('iframe');
forum.id='forum-modal-frame';
forum.style.cssText='position:fixed;left:40px;top:50px;width:210px;height:170px;border:0;z-index:3000';
document.body.append(forum);
let forumSeen=0;
const stopForumCursor=createRotatingCursor(cursorDesigns.halloween,{random:()=>0,onSeen:()=>forumSeen++});
const loadForum=async content=>{
 const ready=new Promise(resolve=>forum.addEventListener('load',resolve,{once:true}));
 forum.srcdoc=content;
 await ready;
};
const moveInForum=(x,y)=>forum.contentDocument.dispatchEvent(new forum.contentWindow.PointerEvent('pointermove',{pointerType:'mouse',clientX:x,clientY:y}));
const forumCursor=document.body.querySelector(':scope > .seasonal-pumpkin');
await loadForum('<button>Forum topic</button>');
moveInForum(10,20);
await until(()=>!forumCursor.hidden&&forumSeen>0);
const firstPosition=forumCursor.style.transform;
check(firstPosition.includes('px')&&getComputedStyle(forumCursor).pointerEvents==='none','the existing sprite appears above the forum without intercepting input');
moveInForum(80,90);
await until(()=>forumCursor.style.transform!==firstPosition);
await loadForum('<button>Another topic</button>');
const previousPosition=forumCursor.style.transform;
moveInForum(20,30);
await until(()=>forumCursor.style.transform!==previousPosition);
check(document.body.querySelector(':scope > .seasonal-pumpkin')===forumCursor,'navigating the iframe keeps the same seasonal sprite');
stopForumCursor();
moveInForum(30,40);
check(!forumCursor.isConnected,'disabling the cursor disposes the forum bridge');
forum.remove();
const {setUsername,clearUsername}=await import('/js/core/state.js');
const {_initCoverSearch}=await import('/js/covers/search-bindings.js');
const {resetGuestCoversPrefs}=await import('/js/covers/prefs.js');
const {applyNsfwPreference,hideNsfwBooks}=await import('/js/content/nsfw.js');
const {applySeasonalEventsPreference,seasonalEventsEnabled}=await import('/js/seasonal-events/preferences.js');
const catalog=document.createElement('div');
catalog.innerHTML=${JSON.stringify(indexHtml.slice(indexHtml.indexOf('<div id="covers-panel">'),indexHtml.indexOf('<div id="cover-preview-popup">')))};
document.body.append(catalog);
setUsername('Player');
_initCoverSearch();
const browseState=()=>[document.getElementById('covers-sort-label').textContent,
 document.getElementById('covers-kind-label').textContent,
 document.getElementById('covers-filter-livereading').getAttribute('aria-pressed')].join('/');
document.querySelector('#covers-sort-menu [data-value="oldest"]').click();
document.querySelector('#covers-kind-menu [data-value="books"]').click();
document.getElementById('covers-filter-livereading').click();
document.getElementById('covers-search').value='Previous search';
check(browseState()==='Oldest/Books/true','account can change the cover filters');
applyNsfwPreference('0');
applySeasonalEventsPreference('0');
check(!hideNsfwBooks()&&!seasonalEventsEnabled(),'account can change both display preferences');
clearToken();clearUsername();
resetGuestCoversPrefs();
check(browseState()==='Latest/All/false','logout resets sort, kind and Book available');
check(document.getElementById('covers-search').value==='','logout clears the cover search');
check(hideNsfwBooks()&&seasonalEventsEnabled(),'guest reverts to hidden NSFW covers and enabled seasonal sprites');
setToken('one');setUsername('Player');
check(browseState()==='Oldest/Books/true','signing in restores account cover filters');
catalog.remove();
document.body.dataset.test=JSON.stringify({hiddenNotCollected:true,mouseDiscovery:true,reformationDiscovery:true,privateAccounts:true,rollingClaims:true,animatedCollection:true,cleanup:true,noHints:true,newBadges:true,occurrenceQuantities:true,adminSingleCounts:true,regularSingleCountsHidden:true,forumCursor:true,items:${Object.keys(items).length},width:innerWidth});
</script>`;
const server=http.createServer(async(req,res)=>{
 try{
  if(req.url==='/')return res.end(html);
  const xp=req.url.match(/^\/xp\/(200|600)$/);
  if(xp&&req.method==='POST'){progression.grant(1,Number(xp[1]));return res.end('{}');}
  if(req.url==='/job'&&req.method==='POST'){
   db.transaction(()=>{for(let i=0;i<1000;i++)progression.recordJobEvent(1,'idle_heartbeat');})();
   return res.end('{}');
  }
  const advance=req.url.match(/^\/advance\/(2027|2028)$/);
  if(advance){timestamp=Date.parse(advance[1]+'-10-31T12:00:00Z');return res.end('{}');}
  if(req.url==='/seed'){let order=0;for(const [id,season]of Object.entries(items)){db.prepare('UPDATE users SET ui_prefs=? WHERE id=1').run(JSON.stringify({seasonPreview:season}));store.discover(1,id);db.prepare('UPDATE user_collectibles SET seen_at=? WHERE user_id=1 AND item_id=?').run(Date.parse('2026-10-31T14:30:42Z')+(++order)*1000,id);}return res.end('{}');}
  if(req.url==='/api/profile')return send(res,200,rubyInfoForUser(db,1));
  if(req.url==='/api/prefs'){
   const prefs=JSON.parse(db.prepare('SELECT ui_prefs FROM users WHERE id=1').pluck().get());
   if(req.method==='PATCH'){
    let body='';for await(const chunk of req)body+=chunk;
    Object.assign(prefs,JSON.parse(body));
    db.prepare('UPDATE users SET ui_prefs=? WHERE id=1').run(JSON.stringify(prefs));
   }
   return send(res,200,prefs);
  }
  const url=new URL(req.url,'http://localhost');
  const match=url.pathname.match(/^\/api\/collectibles\/([a-z-]+)\/(seen|claim|equip|upgrade|upgrade-digging)$/);
  if(url.pathname==='/api/collectibles'||match)return await route.exports.handleCollectibles(req,res,match?.[1],match?.[2]);
  const file=path.join(project,'public',req.url.split('?')[0]);
  if(!file.startsWith(path.join(project,'public')+path.sep))return send(res,404,{});
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));
 }catch(error){send(res,500,{error:error.message});}
});
(async()=>{try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const memory={};
 const interact=measureMemory?async send=>{
  for(const name of ['closed-warm','open-last-cycle','closed-after-12-cycles']){
   const deadline=Date.now()+15000;
   while(true){
    const {result}=await send('Runtime.evaluate',{expression:'({name:document.body?.dataset.memoryCheckpoint,error:document.body?.dataset.failure})',returnByValue:true});
    if(result.value?.name===name)break;
    if(result.value?.error||Date.now()>deadline)throw Error(result.value?.error??'Memory checkpoint timed out');
    await new Promise(resolve=>setTimeout(resolve,50));
   }
   await send('HeapProfiler.collectGarbage');
   memory[name]={...await send('Runtime.getHeapUsage'),...await send('Memory.getDOMCounters')};
   await send('Runtime.evaluate',{expression:'document.body.dataset.memoryAck='+JSON.stringify(name)});
  }
 }:undefined;
 const report=await checkBrowser({url:'http://127.0.0.1:'+server.address().port,profile:path.join(root,'profile'),root,width:Number(process.env.BROWSER_WIDTH)||1100,chromium:process.env.CHROMIUM,timeoutMs:20000,screenshotPath:process.env.BROWSER_SCREENSHOT,interact});
 console.log(JSON.stringify({...report,privatePushes:pushes,...(measureMemory?{memory}:{})}));
}finally{await new Promise(r=>server.close(r));db.close();fs.rmSync(root,{recursive:true,force:true});}})().catch(error=>{console.error(error);process.exitCode=1;});
