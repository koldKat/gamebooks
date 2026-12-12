import { loadFixtureRoster } from './roster-fixtures.mjs';
await loadFixtureRoster(533);
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from './simulator-source.mjs';
import { runInNewContext } from 'node:vm';
const {default: translations} = await import('../../../public/js/i18n/en/battlesim/battlesim533.js');
import { LEGION_ENCOUNTERS, LEGION_DREAMS, LEGION_EQUIPMENT }
  from '../../../public/js/battlesim/engines/grailquest/legion-of-the-dead-roster.js';

const read=path=>readFileSync(new URL('../../../'+path,import.meta.url),'utf8');
test('Legion of the Dead is registered once in both lazy loaders and exclusive overlays',()=>{
  for(const path of ['public/js/battlesim/loader.js','public/mobile/js/battlesim-dispatch.js']){
    const table=read(path).match(/SUPPORTED_BATTLE_SIM_BOOKS = new Set\(\[([\s\S]*?)\]\)/)[1];
    assert.equal([...table.matchAll(/\d+/g)].filter(match=>Number(match[0])===533).length,1);
  }
  const util=read('public/js/core/util.js');
  for (const id of [533, 4283]) {
    assert.equal([...util.matchAll(new RegExp(`'sim${id}-overlay'`,'g'))].length,1);
  }
});
test('Actual backend XP handler awards completed wins and losses once, not avoidance',()=>{
  const source=read('server/db/xp.js');
  const keyDefinitions=source.slice(source.indexOf('const SIM_HISTORY_KEYS ='),source.indexOf('function processStateXp('));
  const keys=runInNewContext(keyDefinitions+'\nSIM_HISTORY_KEYS;', { require: () => ({}) });
  assert.equal(keys.filter(key=>key==='sim533').length,1);
  assert.equal(keys.filter(key=>key==='sim4283').length,1);
  const awards=[],refs=new Set();
  const context={db:{prepare:sql=>({get:()=>sql.includes('FROM books')?{}:{n:100}})},
    awardXp(_user,event,ref){if(refs.has(event+':'+ref))return false;refs.add(event+':'+ref);awards.push({event,ref});return true;},
    awardCoins(){},getXpAmount:()=>50,isCleanRun:()=>false,
    _discoveredSet:()=>new Set(),_visitedSet:()=>new Set(),_mappedSet:()=>new Set(),
    uncountedReadingSections:()=>new Set(),isImpersonatingContext:()=>false,
    _checkGroupWonAll(){},SIM_HISTORY_KEYS:keys,_xpRefSeq:0};
  runInNewContext(source.slice(source.indexOf('function processStateXp('),source.indexOf('function migrateXpForUser(')),context);
  const state=history=>({playthroughs:[{startedAt:1,path:[],sim533:{history}}]});
  const history=[{outcome:'win',ts:100},{outcome:'loss',ts:101},{outcome:'avoided',ts:102}];
  context.processStateXp(1,533,state([]),state(history),0);
  context.processStateXp(1,533,state(history),state(history),0);
  const localized=history=>({playthroughs:[{startedAt:1,path:[],sim4283:{history}}]});
  context.processStateXp(1,4283,localized([]),localized(history),0);
  context.processStateXp(1,4283,localized(history),localized(history),0);
  assert.deepEqual(awards.filter(row=>row.event.startsWith('battlesim_')),
    [{event:'battlesim_win',ref:'sim533:100'},{event:'battlesim_loss',ref:'sim533:101'},
      {event:'battlesim_win',ref:'sim4283:100'},{event:'battlesim_loss',ref:'sim4283:101'}]);
});
test('Own lazy translations cover encounters, equipment, literal UI strings and engine events',()=>{
  assert.ok(Object.entries(translations).every(([key,value])=>key.startsWith('battlesim533.')&&typeof value==='string'));
  for(const spec of [...LEGION_ENCOUNTERS,...LEGION_DREAMS])assert.ok(translations['battlesim533.enemy_names.'+spec.id]);
  for(const id of LEGION_EQUIPMENT)assert.ok(translations['battlesim533.gear.'+id]);
  const ui=read('public/js/battlesim/battlesim533.js');
  for(const match of ui.matchAll(/tk\('([a-zA-Z0-9_]+)'/g)){
    if(!match[1].endsWith('_'))assert.ok(translations['battlesim533.'+match[1]],match[1]);
  }
  const engine=read('public/js/battlesim/engines/grailquest/legion-of-the-dead.js');
  for(const match of engine.matchAll(/kind:\s*'([^']+)'/g))assert.ok(translations['battlesim533.'+match[1]],match[1]);
});
