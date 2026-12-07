import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createState } from '../../../public/js/battlesim/books/237/state.js';
import { definition as english } from '../../../public/js/battlesim/books/237/definition.js';
import { definition as bulgarian } from '../../../public/js/battlesim/books/4215/definition.js';

const source = ['state', 'combat'].map(module =>
  readFileSync(new URL(`../../../public/js/battlesim/books/237/${module}.js`, import.meta.url), 'utf8')
    .split('// BEGIN EXTRACTED RULES\n')[1].split('// END EXTRACTED RULES')[0]
    .replace(/^  const \{ [^\n]+ \} = getContext\(\);\n/gm, '')
).join('\n');

function fixture(saved) {
  const pt = saved ? { sim237: structuredClone(saved) } : {};
  const context = vm.createContext({ stateKey: 'sim237', SVG_SKULL: '', SVG_TROPHY: '', _renderAll() {}, currentPlaythrough: () => pt, saveState: () => {}, t: k => k, escapeHtml: s => s });
  vm.runInContext(source + '\n_roll2d6 = () => 7;', context);
  const run = s => vm.runInContext(s, context);
  const d = run('_data()');
  if (!saved) {
    Object.assign(d.player, { skill: 8, stamina: 20, staminaInitial: 20, luck: 8 });
    Object.assign(d.enemy, { name: 'First', skill: 8, stamina: 10, staminaMax: 10 });
    Object.assign(d.secondEnemy, { active: true, name: 'Second', skill: 8, stamina: 10, staminaMax: 10 });
    d.rolled = true;
  }
  return { run, d };
}

test('English and Bulgarian editions keep independent saved fighters and Luck queues', () => {
  const run = {};
  const context = () => ({ currentPlaythrough: () => run });
  const source = createState(context, english.stateKey)._data();
  const translated = createState(context, bulgarian.stateKey)._data();
  source.player.skill = 12;
  source.pendingLuckQueue.push({ kind: 'player-hit', on: 'enemy' });
  assert.equal(translated.player.skill, 0);
  assert.deepEqual(translated.pendingLuckQueue, []);
  assert.equal(run.sim237, source);
  assert.equal(run.sim4215, translated);
});

function encounter(rules, attack = 8, hp = 10) {
  const { d, run } = fixture();
  run(`_useEncounter(_data(), ${JSON.stringify({
    name: 'Preset', attack, hp, stats: { masterOfChaos: { section: 12, rules } },
  })})`);
  return { d, run };
}

test('sequential opponents fight individually and retain the second opponent after the first falls', () => {
  const { d, run } = encounter({ mode: 'sequential', pair: { name: 'Second', skill: 14, stamina: 4 } }, 6, 2);
  run('_runRound()');
  assert.deepEqual([d.player.stamina, d.enemy.stamina, d.secondEnemy.stamina], [20, 0, 4]);
  assert.equal(d.history.length, 0);
  run('_runRound()');
  assert.equal(d.player.stamina, 18);
});

test('a spell result and a Stamina threshold end the encounter without counting as wins', () => {
  const { d, run } = encounter({ stop: { enemy: 2, section: 342 } }, 6, 4);
  run('_runRound()');
  assert.equal(d.encounter.destination, undefined);
  run('_skipLuck()');
  assert.equal(d.encounter.destination, 342);
  assert.equal(d.history.length, 0);
  run('_runRound()');
  assert.equal(d.roundsThisBattle, 1);
  const spell = encounter({ firstEnemyWinSection: 63 }, 10);
  spell.run('_runRound()');
  assert.equal(spell.d.encounter.destination, 63);
  assert.equal(spell.d.player.stamina, 20);
});

test('opening blows and bonus damage use the preset rules instead of standard damage', () => {
  const first = encounter({ openingHits: { count: 3, damage: 4 } }, 9);
  first.run('for (let i=0; i<4; i++) { _runRound(); _skipLuck(); }');
  assert.equal(first.d.player.stamina, 6);
  const venom = encounter({ enemyRoll: { max: 2, damage: 4 } }, 9);
  venom.run('_roll1d6 = () => 2; _runRound()');
  assert.equal(venom.d.player.stamina, 16);
  assert.equal(venom.d.encounter.hits, 1);
});

test('the Fire Demon can burn on a tied round and pauses at the first successful strike', () => {
  const { d, run } = encounter({ firstPlayerHit: 137, roundRoll: { max: 4, damage: 2 } });
  run('_roll1d6 = () => 4; _runRound()');
  assert.equal(d.player.stamina, 18);
  assert.equal(d.enemy.stamina, 10);
  d.player.skill = 9;
  run('_runRound()');
  assert.equal(d.player.stamina, 16);
  assert.equal(d.enemy.stamina, 8);
  assert.equal(d.encounter.destination, 137);
  assert.equal(d.pendingLuckQueue.length, 0);
});

test('the runaway mule requires two consecutive wins', () => {
  const { d, run } = encounter({ subdueConsecutive: 2, attackModifier: -2 }, 7, null);
  d.player.skill = 10;
  run('_runRound()');
  assert.equal(d.encounter.consecutive, 1);
  assert.equal(d.enemy.stamina, 1);
  d.player.skill = 9;
  run('_runRound()');
  assert.equal(d.encounter.consecutive, 0);
  d.player.skill = 10;
  run('_runRound(); _runRound()');
  assert.equal(d.encounter.finished, true);
  assert.equal(d.history.length, 1);
});

test('highest ties cause no damage or Luck prompt, including enemy-only ties', () => {
  for (const skills of [[8, 8, 8], [8, 8, 7], [8, 7, 8], [7, 8, 8]]) {
    const { d, run } = fixture();
    [d.player.skill, d.enemy.skill, d.secondEnemy.skill] = skills;
    run('_runRound()');
    assert.deepEqual([d.player.stamina, d.enemy.stamina, d.secondEnemy.stamina], [20, 10, 10]);
    assert.equal(d.pendingLuckQueue.length, 0);
    assert.equal(d.roundsThisBattle, 1);
  }
});

test('unique highest fighter alone lands a hit; lower ties do not cancel it', () => {
  for (const winner of ['player', 'enemy', 'secondEnemy']) {
    const { d, run } = fixture();
    d[winner].skill = 9;
    run('_runRound()');
    assert.deepEqual([d.player.stamina, d.enemy.stamina, d.secondEnemy.stamina], winner === 'player' ? [20, 8, 10] : [18, 10, 10]);
    assert.equal(d.pendingLuckQueue.length, 1);
  }
});

test('chosen second target receives the hit and two extra Lucky damage', () => {
  const { d, run } = fixture();
  d.player.skill = 9;
  d.secondEnemy.target = 'second';
  run('_runRound(); _testLuck()');
  assert.equal(d.enemy.stamina, 10);
  assert.equal(d.secondEnemy.stamina, 6);
  assert.equal(d.player.luck, 7);
});

test('all four Luck outcomes preserve the source adjustments', () => {
  for (const kind of ['player-hit', 'enemy-hit']) {
    for (const lucky of [true, false]) {
      const { d, run } = fixture();
      d.enemy.stamina = 8;
      d.player.stamina = 18;
      d.player.luck = lucky ? 8 : 1;
      d.pendingLuckQueue.push({ kind, on: 'enemy' });
      run('_testLuck()');
      assert.equal(d.enemy.stamina, kind === 'player-hit' ? (lucky ? 6 : 9) : 8);
      assert.equal(d.player.stamina, kind === 'enemy-hit' ? (lucky ? 19 : 17) : 18);
    }
  }
});

test('legacy fights load unchanged and retain old ties and Lucky damage', () => {
  const saved = JSON.parse(JSON.stringify(fixture().d));
  delete saved.correctedCombatRules;
  const { d, run } = fixture(saved);
  assert.deepEqual(JSON.parse(JSON.stringify(d)), saved);
  run('_runRound(); _testLuck()');
  assert.equal(d.enemy.stamina, 7);
  run('_resetBattle()');
  assert.equal(d.correctedCombatRules, undefined);
});

test('new encounter opts in without migrating character stats; reload preserves it', () => {
  const saved = JSON.parse(JSON.stringify(fixture().d));
  delete saved.correctedCombatRules;
  const { d, run } = fixture(saved);
  const player = JSON.parse(JSON.stringify(d.player));
  run('_resetEncounterKnobs(_data())');
  assert.equal(d.correctedCombatRules, true);
  assert.deepEqual(JSON.parse(JSON.stringify(d.player)), player);
  const reloaded = fixture(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(JSON.parse(JSON.stringify(reloaded.d)), JSON.parse(JSON.stringify(d)));
});

test('single-opponent ties still miss and a fallen paired enemy becomes a single fight', () => {
  const { d, run } = fixture();
  d.enemy.stamina = 0;
  run('_runRound()');
  assert.equal(d.player.stamina, 20);
  assert.equal(d.secondEnemy.stamina, 10);
  d.player.skill = 9;
  run('_runRound(); _testLuck()');
  assert.equal(d.secondEnemy.stamina, 6);
});

for(const legacy of [false,true])for(const paired of [false,true]){
  test(`fatal incoming Luck records one defeat (${legacy?'legacy':'current'}, ${paired?'paired':'single'})`,()=>{
    const saved=JSON.parse(JSON.stringify(fixture().d));if(legacy)delete saved.correctedCombatRules;
    saved.player.stamina=1;saved.player.luck=1;saved.secondEnemy.active=paired;
    saved.roundsThisBattle=5;saved.pendingLuckQueue=[{kind:'enemy-hit',extension:true}];saved.extension={kept:true};
    const {d,run}=fixture(saved);run('_testLuck()');
    assert.equal(d.player.stamina,0);assert.equal(d.player.luck,0);assert.equal(d.history.length,1);
    assert.equal(d.history[0].outcome,'loss');assert.equal(d.log.filter(line=>line==='battlesim237.log.fallen').length,1);
    assert.equal(d.pendingLuckQueue.length,0);assert.equal(d.roundsThisBattle,5);assert.equal(d.extension.kept,true);
    assert.equal(d.correctedCombatRules,legacy?undefined:true);
    const lost=JSON.stringify(d);run('_testLuck(); _runRound()');assert.equal(JSON.stringify(d),lost);
  });
}
