import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {rewardFloaterTypeEnabled} from '../../../public/js/progression/floater-policy.js';

test('only a successful companion diamond claim queues feedback in the shared personal lane', async () => {
 const noop=()=>{}, chips=[], replies=[true,false];
 let refreshes=0;
 const context=vm.createContext({
  getToken:()=> 'token', isTrackerSimplified:()=>false,
  document:{addEventListener:noop,querySelectorAll:()=>[]}, window:{addEventListener:noop},
  cursorDesigns:{}, RUBY_SVG:'diamond',
  apiFetch:async path=>({ok:true,json:async()=>path.endsWith('/claim') ? {awarded:replies.shift()} : {rubiesBalance:1}}),
  enqueueRewardFloater:(...args)=>chips.push(args),
  updateRubiesDisplay:balance=>{assert.equal(balance,1);refreshes++;},
 });
 const source=fs.readFileSync('public/js/seasonal-events/collectibles.js','utf8');
 vm.runInContext(source.replace(/^import .*;\n/gm,'').replace(/^export /gm,''),context);
 await context.claim('pumpkin','token');
 await context.claim('pumpkin','token');
 assert.equal(refreshes,1);
 assert.equal(chips.length,1);
 assert.deepEqual(chips[0],['personal','rubies','diamond<span>+1</span>']);
});

test('survival floaties isolate heartbeat XP from simultaneous awards and stop outside Friday the 13th',()=>{
 const chips=[],timers=[];let theme='survival';
 const noop=()=>{};
 const context=vm.createContext({rewardFloaterTypeEnabled,Math:Object.assign(Object.create(Math),{random:()=>0}),window:{addEventListener:noop},floatiesEnabled:()=>true,
  activeSeasonalEvents:()=>theme?[{heartbeatFloater:theme}]:[],waitForCameraIdle:()=>false,getUsername:()=> 'player',
  updateShopSnapshot:noop,updateCoinsDisplay:noop,updateHeartbeatCoinsDisplay:noop,renderBooksXpSummary:noop,
  saveRewardCache:noop,_broadcastLiveEvent:noop,_scheduleLiveUiRefresh:noop,
  enqueueRewardFloater:(...args)=>chips.push(args),setTimeout:fn=>{timers.push(fn);return timers.length;},
  clearTimeout:noop});
 vm.runInContext(fs.readFileSync('public/js/progression/rewards.js','utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,''),context);
 const base={xp:100,coinsBalance:1,level:1,heartbeatXpEarned:20};
 context._processRewardSnapshot(base);
 context._processRewardSnapshot({...base,xp:155,heartbeatXpEarned:25});timers.shift()();
 assert.deepEqual(chips.map(c=>[c[1],c[2]]),[['xp','<span>+50 XP</span>'],['survival','<span>+5 XP for surviving</span>']]);
 context._processRewardSnapshot({...base,xp:155,heartbeatXpEarned:25});assert.equal(timers.length,0,'duplicate snapshot');
 theme=null;
 context._processRewardSnapshot({...base,xp:160,heartbeatXpEarned:30});timers.shift()();
 assert.equal(chips.at(-1)[1],'xp');
 theme='survival-green';
 context._processRewardSnapshot({...base,xp:165,heartbeatXpEarned:35});timers.shift()();
 assert.equal(chips.at(-1)[1],'survival-green','Halloween uses its own heartbeat color');
});

test('companion XP is split from regular and seasonal XP, and level-ups include names and static icons',()=>{
 const chips=[],timers=[],art=[];
 const noop=()=>{};
 const design=(id,label)=>({id,label,create:options=>art.push(options)});
 const context=vm.createContext({
  rewardFloaterTypeEnabled,window:{addEventListener:noop},floatiesEnabled:()=>true,
  activeSeasonalEvents:()=>[{heartbeatFloater:'survival'}],waitForCameraIdle:()=>false,
  getUsername:()=> 'player',updateShopSnapshot:noop,updateCoinsDisplay:noop,
  updateHeartbeatCoinsDisplay:noop,renderBooksXpSummary:noop,saveRewardCache:noop,
  _broadcastLiveEvent:noop,_scheduleLiveUiRefresh:noop,escapeHtml:text=>text,
  cursorDesigns:{halloween:[design('pumpkin','Pumpkin'),design('mummy','Mummy')]},
  document:{createElement:()=>({setAttribute:noop})},
  RUBY_SVG:'ruby',
  DIAMOND_SVG:'diamond',
  t:(_, {name,level})=>`${name} reached lvl ${level}!`,
  enqueueRewardFloater:(...args)=>chips.push(args),setTimeout:fn=>{timers.push(fn);return timers.length;},
  clearTimeout:noop,
 });
 vm.runInContext(fs.readFileSync('public/js/progression/rewards.js','utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,''),context);
 const base={xp:100,coinsBalance:1,level:1,heartbeatXpEarned:20,rubiesEarned:0,diamondsEarned:0};
 context._processRewardSnapshot(base);
 const preexisting={pumpkin:{xp:5,level:1,heartbeat:true}};
 context._processRewardSnapshot({...base,companionRewards:preexisting});
 assert.equal(timers.length,0,'an older cached snapshot does not replay preexisting companion levels');
 const latest={...base,xp:115,heartbeatXpEarned:26,companionRewards:{
  pumpkin:{xp:6,level:1,heartbeat:true}, mummy:{xp:0,level:1,heartbeat:false},
 }};
 context._processRewardSnapshot(latest);timers.shift()();
 assert.deepEqual(chips.map(chip=>chip[1]),['xp','survival','companion-xp','companion-level']);
 assert.equal(chips[0][2],'<span>+9 XP</span>');
 assert.match(chips[1][2],/\+5 XP/);
 assert.equal(chips[2][2],'<span>+1 XP</span>');
 assert.equal(chips[3][2],'<span>Mummy reached lvl 1!</span>');
 assert.equal(art.length,0,'queued floaties do not create sprites before display');
 for(const chip of chips.slice(2))chip[3]({prepend:noop});
 assert.equal(art.length,2);
 assert.ok(art.every(options=>options.staticIcon));
 context._processRewardSnapshot(latest);
 assert.equal(timers.length,0,'duplicate snapshots do not repeat companion rewards');
 const mined={...latest,rubiesEarned:1,diamondsEarned:3,companionRewards:{...latest.companionRewards,
  pumpkin:{...latest.companionRewards.pumpkin,rubies:2,diamonds:1}}};
 context._processRewardSnapshot(mined);
 assert.deepEqual(chips.slice(4).map(chip=>[chip[1],chip[2]]),[
  ['rubies','ruby<span>+1</span>'],['diamonds','diamond<span>+2</span>'],['diamonds','diamond<span>+1</span>'],
 ]);
 chips[4][3]({prepend:noop});
 chips[5][3]({prepend:noop});
 assert.equal(art.length,4);
 assert.equal(art.at(-1).staticIcon,true);
 context._processRewardSnapshot(mined);
 assert.equal(chips.length,7,'a repeated snapshot does not replay companion crystals');
});

test('disabled personal floaties skip preparation and geometry while reward balances keep updating',()=>{
 let coins=0,summary=0;
 const forbidden=()=>{throw Error('Disabled floatie preparation ran');};
 const noop=()=>{};
 const context=vm.createContext({rewardFloaterTypeEnabled,window:{addEventListener:noop},floatiesEnabled:()=>false,activeSeasonalEvents:forbidden,
  document:{getElementById:forbidden},waitForCameraIdle:()=>false,getUsername:()=> 'player',
  updateShopSnapshot:noop,updateCoinsDisplay:value=>{coins=value;},updateHeartbeatCoinsDisplay:noop,renderBooksXpSummary:()=>summary++,
  saveRewardCache:noop,_broadcastLiveEvent:noop,_scheduleLiveUiRefresh:noop});
 vm.runInContext(fs.readFileSync('public/js/progression/rewards.js','utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,''),context);
 context._spawnRewardFloater=forbidden;context._queueRewardFloater=forbidden;
 context._positionRewardLayer();
 context._processRewardSnapshot({xp:100,coinsBalance:1,level:1,rubiesEarned:0,diamondsEarned:0});
 const delta=context._processRewardSnapshot({xp:200,coinsBalance:2,level:100000,rubiesEarned:5,diamondsEarned:5,
  heartbeatXpEarned:50,title:{toString:forbidden}});
 assert.equal(delta.xpDelta,100);assert.equal(coins,2);assert.equal(summary,2);
});

test('personal currency and level rewards show feedback after the initial baseline',()=>{
 const noop=()=>{},floaters=[],gains=[];
 const context=vm.createContext({rewardFloaterTypeEnabled,window:{addEventListener:noop},waitForCameraIdle:()=>false,floatiesEnabled:()=>true,getUsername:()=> 'player',getToken:()=> 'token',
  updateShopSnapshot:noop,updateCoinsDisplay:noop,updateHeartbeatCoinsDisplay:noop,renderBooksXpSummary:noop,saveRewardCache:noop,
  _broadcastLiveEvent:noop,_scheduleLiveUiRefresh:noop,RUBY_SVG:'ruby',DIAMOND_SVG:'diamond',escapeHtml:s=>s,
  clearRewardCache:noop,closeBlackMarket:noop,updateRubiesDisplay:noop,updateDiamondsDisplay:noop,updateEmeraldsDisplay:noop,
  setTimeout(){throw Error('Currency-only reward scheduled a floatie timer');}});
 vm.runInContext(fs.readFileSync('public/js/progression/rewards.js','utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,''),context);
 context._spawnRewardFloater=(kind,html)=>floaters.push({kind,html});
 context._queueRewardFloater=(xp,coins)=>gains.push({xp,coins});
 const base={xp:100,coinsBalance:10,level:1,rubiesEarned:2,rubiesCollectibleEarned:0,diamondsEarned:0};
 context._processRewardSnapshot(base);
 assert.equal(floaters.length,0);
 const next={...base,coinsBalance:11,rubiesEarned:3,diamondsEarned:1,level:2,title:'Adventurer'};
 context._processRewardSnapshot(next);
 assert.deepEqual(floaters.map(f=>f.kind),['rubies','diamonds','level']);
 assert.match(floaters[2].html,/Lvl 2/);
 assert.deepEqual(gains,[{xp:0,coins:1}]);
 context._processRewardSnapshot(next);
 assert.equal(floaters.length,3,'duplicate snapshots do not replay rewards');
 context.clearRewardFloaters=()=>{};
 context._resetRewardSnapshotState();
 context._processRewardSnapshot({...base,rubiesEarned:1,rubiesCollectibleEarned:1});
 assert.equal(floaters.length,3,'new baseline does not replay history');
});

test('mint gains show coin feedback even when the balance decreases after a purchase',()=>{
 const noop=()=>{},gains=[];
 const context=vm.createContext({rewardFloaterTypeEnabled,window:{addEventListener:noop},waitForCameraIdle:()=>false,floatiesEnabled:()=>true,getUsername:()=> 'player',getToken:()=> 'token',
  updateShopSnapshot:noop,updateCoinsDisplay:noop,updateHeartbeatCoinsDisplay:noop,renderBooksXpSummary:noop,saveRewardCache:noop,
  _broadcastLiveEvent:noop,_scheduleLiveUiRefresh:noop,RUBY_SVG:'diamond',DIAMOND_SVG:'ruby'});
 vm.runInContext(fs.readFileSync('public/js/progression/rewards.js','utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,''),context);
 context._queueRewardFloater=(xp,coins)=>gains.push({xp,coins});
 const base={xp:100000,coinsBalance:100,coinsEarned:150,level:10};
 context._processRewardSnapshot(base);
 context._processRewardSnapshot({...base,coinsBalance:91,coinsEarned:151});
 assert.deepEqual(gains,[{xp:0,coins:1}]);
 context._processRewardSnapshot({...base,coinsBalance:81,coinsEarned:151});
 assert.equal(gains.length,1);
 context._processRewardSnapshot({...base,coinsBalance:82,coinsEarned:152,heartbeatGoldEarned:1});
 assert.equal(gains.length,1,'passive heartbeat gold remains excluded from coin feedback');
});
