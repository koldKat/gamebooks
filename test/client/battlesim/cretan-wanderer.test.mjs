import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const engine = readFileSync(new URL('../../../public/js/battlesim/engines/cretan.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '').replace(/^export /gm, '')
  .replace('return { init, render, setVisible };',
    '_renderAll = () => {}; return { data: _data, select: _applyEnemy, round: _runRound, reset: _resetBattle, cartRoll: resolveCartRoll };');

function simulator(dice) {
  const saved = {};
  const fixedDice = Object.create(Math);
  fixedDice.random = () => {
    assert.ok(dice.length, 'the round rolled an unexpected extra die');
    return (dice.shift() - 0.5) / 6;
  };
  const scope = vm.createContext({
    Math: fixedDice,
    currentPlaythrough: () => saved,
    saveState: () => {},
    t: (key, params = {}) => [key, params.dice].filter(Boolean).join(' '),
    escapeHtml: text => text,
  });
  vm.runInContext(engine, scope);
  const sim = vm.runInContext(`createCretanSim({
    bookId: 402, idPrefix: 'sim402', stateKey: 'sim402', i18nPrefix: 'battlesim402',
    defaultHonour: 7, initialNaturalMight: 5, initialNaturalProtection: 11,
    printedEncounters: true
  })`, scope);
  return sim;
}

test('Cerberus takes three strikes in a round and a Protection boost covers one', () => {
  const dice = [1, 1, 4, 4, 4, 4, 4, 4];
  const sim = simulator(dice);
  const fight = sim.data();
  sim.select(fight, { name: 'Cerberus', attack: 4, defense: 10, stats: { combat: { enemyStrikes: 3 } } });
  fight.player.honourToProtection = 2;
  sim.round();
  assert.equal(dice.length, 0);
  assert.equal(fight.enemy.stage, 0);
  assert.equal(fight.player.stage, 2);
  assert.equal(fight.player.honour, 5);
  assert.equal(fight.log.filter(line => line.includes('spent_prot')).length, 1);
});

test('a heat-weakened Altheus only rolls one die against the leopard', () => {
  const dice = [6, 1];
  const sim = simulator(dice);
  const fight = sim.data();
  sim.select(fight, { name: 'Leopard', attack: 5, defense: 10, stats: { combat: { heroDice: 1, enemyStart: 1 } } });
  sim.round();
  assert.equal(dice.length, 0);
  assert.equal(fight.enemy.stage, 2);
  assert.equal(fight.player.stage, 0);
});

test('the fire ants fight individually until the fourth one is disabled', () => {
  const dice = [6, 6, 2, 3, 6, 6, 2, 3, 6, 6, 2, 3, 6, 6];
  const sim = simulator(dice);
  const fight = sim.data();
  sim.select(fight, { name: 'Fire ants', attack: 8, defense: 10, stats: {
    combat: { group: 4, noGroupBonus: true, enemyLimit: 1, win: 83 },
  } });
  fight.player.armourProtection = 3;
  for (let round = 0; round < 3; round++) {
    sim.round();
    assert.equal(fight.encounterResult, undefined);
  }
  sim.round();
  assert.equal(dice.length, 0);
  assert.equal(fight.player.stage, 0);
  assert.equal(fight.encounterResult.section, 83);
  assert.equal(fight.history.length, 1);
});

test('cart roll distinguishes a striker falling from a target falling or losing consciousness', () => {
  const { cartRoll } = simulator([]);
  for (const [crew, total, result] of [
    ['hero', 2, 'heroFalls'], ['enemy', 2, 'enemyFalls'],
    ['hero', 9, 'enemyFalls'], ['enemy', 10, 'heroFalls'],
    ['hero', 11, 'enemyKnockedOut'], ['enemy', 12, 'heroKnockedOut'],
    ['enemy', 3, null], ['hero', 8, null],
  ]) {
    assert.equal(cartRoll(crew, total), result);
  }
});

test('five unresolved cart rounds point to the printed passage without changing wounds', () => {
  const dice = new Array(20).fill(3);
  const sim = simulator(dice);
  const fight = sim.data();
  sim.select(fight, { name: 'Farmer', attack: 0, defense: 0, stats: {
    combat: { heroStart: 1, cart: { heroFalls: 517, enemyFalls: 199, heroKnockedOut: 378, enemyKnockedOut: 199, draw: 79, roundLimit: 5 } },
  } });
  for (let round = 0; round < 4; round++) {
    sim.round();
    assert.equal(fight.encounterResult, undefined);
  }
  sim.round();
  assert.equal(dice.length, 0);
  assert.equal(fight.encounterResult.section, 79);
  assert.equal(fight.player.stage, 1);
  assert.equal(fight.history.length, 0);
  sim.reset();
  assert.equal(fight.roundsThisBattle, 0);
  assert.equal(fight.player.stage, 1);
});
