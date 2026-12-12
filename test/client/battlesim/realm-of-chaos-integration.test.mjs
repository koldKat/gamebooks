import { loadFixtureRoster } from './roster-fixtures.mjs';
await loadFixtureRoster(531);
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from './simulator-source.mjs';
import { runInNewContext } from 'node:vm';
const {default: translations} = await import('../../../public/js/i18n/en/battlesim/battlesim531.js');
import { REALM_ENCOUNTERS, REALM_DREAMS, REALM_EQUIPMENT }
  from '../../../public/js/battlesim/engines/grailquest/realm-of-chaos-roster.js';

const read=path=>readFileSync(new URL('../../../'+path,import.meta.url),'utf8');
test('Realm of Chaos is registered once in both lazy loaders and exclusive overlays',()=>{
  for(const path of ['public/js/battlesim/loader.js','public/mobile/js/battlesim-dispatch.js']){
    const table=read(path).match(/SUPPORTED_BATTLE_SIM_BOOKS = new Set\(\[([\s\S]*?)\]\)/)[1];
    for (const id of [531, 4281]) {
      assert.equal([...table.matchAll(/\d+/g)].filter(match=>Number(match[0])===id).length,1);
    }
  }
  const util=read('public/js/core/util.js');
  const overlays=runInNewContext([
    'const '+util.match(/ALL_PANEL_OVERLAY_IDS = \[[^;]+\];/)[0],
    ...util.match(/^ALL_PANEL_OVERLAY_IDS\.push\([^\n]+/gm),
    'ALL_PANEL_OVERLAY_IDS',
  ].join('\n'));
  for (const key of ['sim531', 'sim4281']) {
    assert.equal(overlays.filter(id=>id===key+'-overlay').length,1);
  }
});
test('Actual backend XP handler awards completed wins and losses once, not avoidance',()=>{
  const source=read('server/db/xp.js');
  const keys=runInNewContext([
    source.match(/^const SIM_HISTORY_KEYS = [\s\S]+?;/m)[0],
    ...source.match(/^SIM_HISTORY_KEYS\.push\([^\n]+/gm),
    'SIM_HISTORY_KEYS',
  ].join('\n'));
  for (const key of ['sim531', 'sim4281']) {
    assert.equal(keys.filter(candidate=>candidate===key).length,1);
  }
  const awards=[],refs=new Set();
  const context={db:{prepare:sql=>({get:()=>sql.includes('FROM books')?{}:{n:100}})},
    awardXp(_user,event,ref){if(refs.has(event+':'+ref))return false;refs.add(event+':'+ref);awards.push({event,ref});return true;},
    awardCoins(){},getXpAmount:()=>50,isCleanRun:()=>false,
    _discoveredSet:()=>new Set(),_visitedSet:()=>new Set(),_mappedSet:()=>new Set(),
    _checkGroupWonAll(){},uncountedReadingSections:()=>new Set(),isImpersonatingContext:()=>false,
    SIM_HISTORY_KEYS:keys,_xpRefSeq:0};
  runInNewContext(source.slice(source.indexOf('function processStateXp('),source.indexOf('function migrateXpForUser(')),context);
  const state=(key,history)=>({playthroughs:[{startedAt:1,path:[],[key]:{history}}]});
  const history=[{outcome:'win',ts:100},{outcome:'loss',ts:101},{outcome:'avoided',ts:102}];
  for (const id of [531, 4281]) {
    const key='sim'+id;
    context.processStateXp(1,id,state(key,[]),state(key,history),0);
    context.processStateXp(1,id,state(key,history),state(key,history),0);
  }
  assert.deepEqual(awards.filter(row=>row.event.startsWith('battlesim_')), ['sim531','sim4281'].flatMap(key=>
    [{event:'battlesim_win',ref:key+':100'},{event:'battlesim_loss',ref:key+':101'}]));
});
test('Own lazy translations cover encounters, equipment, literal UI strings and engine events',()=>{
  assert.ok(Object.entries(translations).every(([key,value])=>key.startsWith('battlesim531.')&&typeof value==='string'));
  for(const spec of [...REALM_ENCOUNTERS,...REALM_DREAMS])assert.ok(translations['battlesim531.enemy_names.'+spec.id]);
  for(const id of REALM_EQUIPMENT)assert.ok(translations['battlesim531.'+id]);
  const ui=read('public/js/battlesim/books/531/shared-panel.js');
  for(const match of ui.matchAll(/tk\('([a-zA-Z0-9_]+)'/g)){
    if(!match[1].endsWith('_'))assert.ok(translations['battlesim531.'+match[1]],match[1]);
  }
  const engine=read('public/js/battlesim/engines/grailquest/realm-of-chaos.js');
  for(const match of engine.matchAll(/kind:\s*'([^']+)'/g))assert.ok(translations['battlesim531.event_'+match[1]],match[1]);
});
