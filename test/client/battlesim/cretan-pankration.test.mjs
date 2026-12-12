import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { PANKRATION_AREAS, resolvePankrationStrike } from '../../../public/js/battlesim/engines/cretan-pankration.js';

const headRoll = { attack: 'head', defend: 'body' };
const groinRoll = { attack: 'groin', defend: 'groin' };
const bodyRoll = { attack: 'body', defend: 'head' };
const rules = {
  rolls: [headRoll, groinRoll, groinRoll, bodyRoll, bodyRoll, bodyRoll],
  damage: { head: 3, groin: 2, body: 1 },
  knockout: 97,
  death: 485,
};
const initial = { heroEndurance: 30, enemyEndurance: 50, heroAttacking: true };

test('a successful punch keeps initiative and a block hands it to the opponent', () => {
  const hit = resolvePankrationStrike(initial, rules, 'head', 1);
  assert.deepEqual(hit.fight, { ...initial, enemyEndurance: 47 });
  const block = resolvePankrationStrike(hit.fight, rules, 'head', 4);
  assert.equal(block.damage, 0);
  assert.deepEqual(block.fight, { ...hit.fight, heroAttacking: false });

  const blow = resolvePankrationStrike(block.fight, rules, 'body', 3);
  assert.equal(blow.damage, 2);
  assert.deepEqual(blow.fight, { ...block.fight, heroEndurance: 28 });
  const parry = resolvePankrationStrike(blow.fight, rules, 'body', 6);
  assert.deepEqual(parry.fight, { ...blow.fight, heroAttacking: true });
});

test('exactly zero is a knockout, below zero is a kill, and Altheus cannot recover', () => {
  const knockout = resolvePankrationStrike({ ...initial, enemyEndurance: 3 }, rules, 'head', 1);
  assert.equal(knockout.section, 97);
  assert.equal(knockout.outcome, 'win');
  assert.equal(knockout.fight.enemyEndurance, 0);
  const death = resolvePankrationStrike({ ...initial, enemyEndurance: 2 }, rules, 'head', 1);
  assert.equal(death.section, 485);
  assert.equal(death.outcome, 'win');
  assert.equal(death.fight.enemyEndurance, -1);
  const defeat = resolvePankrationStrike({ ...initial, heroAttacking: false, heroEndurance: 1 }, rules, 'head', 6);
  assert.equal(defeat.section, null);
  assert.equal(defeat.outcome, 'loss');
  assert.equal(defeat.fight.heroEndurance, 0);
  assert.equal(resolvePankrationStrike(defeat.fight, rules, 'body', 1), null);
});

test('the Cretan panel saves each exchange, records one knockout, and resets Endurance', () => {
  const saved = {};
  let saveCount = 0;
  const fixedDice = Object.create(Math);
  fixedDice.random = () => 0;
  const source = readFileSync(new URL('../../../public/js/battlesim/engines/cretan.js', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '').replace(/^export /gm, '')
    .replace('return { init, render, setVisible };',
      '_renderAll = () => {}; return { data: _data, select: _applyEnemy, strike: _pankrationStrike, reset: _resetBattle };');
  const scope = vm.createContext({
    Math: fixedDice, resolvePankrationStrike, PANKRATION_AREAS,
    currentPlaythrough: () => saved,
    saveState: () => { saveCount++; },
    t: key => key, escapeHtml: text => text,
    rules,
  });
  vm.runInContext(source, scope);
  const sim = vm.runInContext(`createCretanSim({
    bookId: 4272, idPrefix: 'sim4272', stateKey: 'sim4272', i18nPrefix: 'battlesim4272',
    defaultHonour: 7, printedEncounters: true, supportsPankration: true
  })`, scope);
  const current = sim.data();
  sim.select(current, { name: 'Кремтон', attack: null, defense: null, stats: {
    combat: { boxing: { ...rules, enemyEndurance: 50 } },
  } });
  assert.equal(current.enemy.boxing.heroEndurance, 30);
  assert.equal(current.enemy.boxing.enemyEndurance, 50);
  current.enemy.boxing.enemyEndurance = 3;
  sim.strike('head');
  assert.equal(current.encounterResult.section, 97);
  assert.equal(current.history.length, 1);
  assert.equal(current.history[0].outcome, 'win');
  sim.strike('head');
  assert.equal(saveCount, 1);
  sim.reset();
  assert.equal(current.enemy.boxing.enemyEndurance, 50);
  assert.equal(current.enemy.boxing.heroAttacking, true);
  assert.equal(current.encounterResult, undefined);
  assert.equal(current.history.length, 1);
});
