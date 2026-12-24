import { readRosterDocument } from '../../helpers/roster-db.cjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCombat, selectOpponent } from '../../../public/js/battlesim/engines/arena-three/combat.js';
import { createState } from '../../../public/js/battlesim/engines/arena-three/state.js';

const seed = readRosterDocument(716);
const rules = Object.fromEntries(seed.enemies.map(row => [row.stats.entry.enemyName, row.stats.entry]));

const battle = version => ({
  player: { sila: 0, barzina: 0, lovkost: 0, reflekt: 0, bm: 1, izdr: 30, izdrMax: 36 },
  enemy: { name: 'Enemy', ataka: 20, zashtita: 100, bm: 4, izdr: 10, izdrMax: 10, nonlethal: true },
  roundsThisBattle: 0, log: [], history: [], ...(version ? { combatRulesVersion: version } : {}),
});
function run(data) {
  const effects = {
    _data: () => data,
    _appendLog: (d, value) => d.log.push(value),
    _recordOutcome: (d, outcome) => d.history.push(outcome),
    _enemyNameSafe: () => 'Enemy',
    _roll: () => 1,
    t: key => key,
    saveState: () => {},
    _renderAll: () => {},
    SVG_TROPHY: '',
    SVG_SKULL: '',
  };
  const combat = createCombat(() => ({ ...combat, ...effects }));
  combat._runRound();
}
test('new first-blood fights stop after ten lost points and restore half of this fight loss', () => {
  const data = battle(2);
  run(data);
  assert.equal(data.player.izdr, 25);
  assert.equal(data.battleOutcome, 'loss');
  assert.deepEqual(data.history, ['loss']);
  assert.equal(data.log.filter(key => key.endsWith('enemy_hit')).length, 1);
  const saved = structuredClone(data);
  run(data);
  assert.deepEqual(data, saved);
});
test('winning a new first-blood fight does not heal pre-existing wounds', () => {
  const data = battle(2);
  data.enemy.zashtita = 0;
  data.enemy.izdr = 1;
  run(data);
  assert.equal(data.player.izdr, 30);
  assert.equal(data.battleOutcome, 'win');
});
test('existing saved fights retain legacy first-blood behavior', () => {
  const data = battle();
  run(data);
  assert.equal(data.player.izdr, 18);
  assert.equal(data.combatRulesVersion, undefined);
  assert.equal(data.battleOutcome, undefined);
});
test('new lethal fights do not use a ten-point loss limit or recover damage', () => {
  const data = battle(2);
  data.enemy.nonlethal = false;
  data.enemy.izdr = 20;
  run(data);
  assert.equal(data.player.izdr, 0);
  assert.equal(data.battleOutcome, 'loss');
});
test('reading old state does not upgrade saved combat rules', () => {
  let saved = { sim716: battle() };
  const old = structuredClone(saved);
  const original = createState(() => ({ currentPlaythrough: () => saved }), 'sim716');
  assert.equal(original._data(), saved.sim716);
  assert.deepEqual(saved, old);

  const translated = createState(() => ({ currentPlaythrough: () => saved }), 'simTranslated');
  assert.equal(translated._data().combatRulesVersion, 2);
  assert.deepEqual(saved.sim716, old.sim716);
  assert.notEqual(saved.simTranslated, saved.sim716);

  saved = {};
  assert.equal(original._data().combatRulesVersion, 2);
  assert.equal(saved.simTranslated, undefined);
});
test('future selections adjust the printed conditional stats for Barzaka', () => {
  const data = battle();
  data.player.barzina = 8;
  data.player.reflekt = 4;
  const player = structuredClone(data.player);
  selectOpponent(data, { name: 'Бързака', attack: 18, defense: 12, pb: 4, hp: 10 }, rules['Бързака']);
  assert.equal(data.enemy.ataka, 10);
  assert.equal(data.enemy.zashtita, 8);
  assert.equal(data.combatRulesVersion, 2);
  assert.deepEqual(data.player, player);
});


test('conditional opponent adjustments follow installed metadata and floor at zero without changing the player', () => {
  for (const speed of [0,8,30]) for (const reflex of [0,4,30]) {
    const data=battle();data.player.barzina=speed;data.player.reflekt=reflex;
    const before=structuredClone(data.player);
    selectOpponent(data, { name: 'Бързака', attack: 18, defense: 12, pb: 4, hp: 10 }, rules['Бързака']);
    assert.equal(data.enemy.ataka,Math.max(0,18-speed));assert.equal(data.enemy.zashtita,Math.max(0,12-reflex));
    assert.deepEqual(data.player,before);
  }
  const data=battle();data.player.sila=6;
  selectOpponent(data, { name: 'Custom', attack: 18, defense: 12, pb: 4, hp: 10 }, { subtractPlayerStats: { ataka: 'sila' } });
  assert.equal(data.enemy.ataka,12);assert.equal(data.enemy.zashtita,12);
});
