import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCombat } from '../../public/js/battlesim/books/83/combat.js';
import { createState } from '../../public/js/battlesim/books/83/state.js';

function fight(changes = {}) {
  const data = { strength: 5, weapon: 3, endurance: 10, enduranceInitial: 10,
    enemy: { name: 'Bear', attack: 8, defense: 8, endurance: 10, enduranceMax: 10 },
    log: [], history: [], roundsThisBattle: 0, ...changes };
  const context = { WOUND_DMG: 2, _data: () => data, _pick: () => 7,
    _appendLog: (d, line) => d.log.push(line), t: key => key,
    escapeHtml: text => text, saveState() {}, _renderAll() {},
    SVG_SKULL: '', SVG_TROPHY: '', _recordOutcome: (d, outcome) => d.history.push(outcome) };
  Object.assign(context, createCombat(() => context));
  context._pick = () => 7;
  return { data, combat: context };
}

test('Pontiac appendix rolls two six-sided dice, with all 36 printed dice outcomes', () => {
  const combat = createCombat(() => ({}));
  const random = Math.random;
  const counts = Array(13).fill(0);
  try {
    for (let first = 0; first < 6; first++) for (let second = 0; second < 6; second++) {
      const values = [(first + .5) / 6, (second + .5) / 6];
      Math.random = () => { assert.ok(values.length); return values.shift(); };
      const total = combat._pick();
      assert.equal(total, first + second + 2);
      assert.equal(values.length, 0);
      counts[total]++;
    }
  } finally { Math.random = random; }
  assert.deepEqual(counts.slice(2), [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
});

test('appendix B/C keeps the weapon bonus and awards equal totals to the player on either turn', () => {
  for (const turn of ['_playerStrike', '_enemyStrike']) {
    const { data, combat } = fight();
    combat[turn]();
    assert.equal(data.endurance, 10);
    assert.equal(data.enemy.endurance, 8);
  }
  const { data, combat } = fight();
  data.enemy.attack = 9;
  combat._enemyStrike();
  assert.equal(data.endurance, 8);
  assert.equal(data.enemy.endurance, 10);
});

test('a defeated opponent cannot retaliate or add a second outcome', () => {
  const { data, combat } = fight();
  data.enemy.endurance = 2;
  combat._runRound();
  assert.equal(data.endurance, 10);
  assert.equal(data.enemy.endurance, 0);
  assert.deepEqual(data.history, ['win']);
  combat._runRound();
  assert.deepEqual(data.history, ['win']);
});

test('English edition initializes its own save without touching the source fight', () => {
  const source = { strength: 17, endurance: 31, history: [{ outcome: 'win' }] };
  const playthrough = { sim83: structuredClone(source) };
  const english = createState(() => ({ currentPlaythrough: () => playthrough }), 'sim4432')._data();
  assert.equal(english.strength, 5);
  assert.equal(english.endurance, 50);
  english.history.push({ outcome: 'loss' });
  assert.deepEqual(playthrough.sim83, source);
  assert.notEqual(playthrough.sim4432, playthrough.sim83);
});
