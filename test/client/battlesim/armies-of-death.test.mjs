import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../../../public/js/battlesim/books/232/state.js';
import { createEffects } from '../../../public/js/battlesim/books/232/effects.js';
import { resolveSkirmishRound } from '../../../public/js/battlesim/books/232/skirmish.js';

function fixture(saved, stateKey = 'sim232', pt = {}) {
  if (saved) pt[stateKey] = structuredClone(saved);
  const context = () => ({
    stateKey, currentPlaythrough: () => pt, saveState: () => {},
    MAX_PROVISIONS: 10, PROVISIONS_HEAL: 4, _renderAll() {}, ...state,
  });
  const state = createState(context);
  return { ...state, ...createEffects(context), d: state._data() };
}

test('new characters start without potions or provisions', () => {
  const f = fixture();
  assert.equal(f.d.player.potionUsesLeft, 0);
  assert.equal(f.d.player.provisionsLeft, 0);
  f._data();
  assert.equal(f.d.player.potionUsesLeft, 0);
  assert.equal(f.d.player.provisionsLeft, 0);
});

test('existing supplies, stats and saved fights remain unchanged', () => {
  const saved = JSON.parse(JSON.stringify(fixture().d));
  Object.assign(saved.player, { skill: 9, stamina: 12, luck: 7, potionUsesLeft: 1, provisionsLeft: 7 });
  Object.assign(saved.enemy, { name: 'Tree Man', skill: 8, stamina: 5, staminaMax: 8 });
  saved.rolled = true;
  saved.pendingLuckQueue = [{ kind: 'enemy-hit' }];
  saved.history = [{ enemy: 'Goblin', outcome: 'win', ts: 123 }];
  saved.log = ['Existing round'];
  assert.deepEqual(JSON.parse(JSON.stringify(fixture(saved).d)), saved);
});

test('older characters with missing supply fields keep legacy defaults', () => {
  const saved = JSON.parse(JSON.stringify(fixture().d));
  delete saved.player.potionUsesLeft;
  delete saved.player.provisionsLeft;
  const f = fixture(saved);
  assert.equal(f.d.player.potionUsesLeft, 1);
  assert.equal(f.d.player.provisionsLeft, 10);
});

test('new characters cannot consume absent supplies', () => {
  const f = fixture();
  Object.assign(f.d.player, { skill: 6, skillInitial: 9, stamina: 8, staminaInitial: 20, luck: 6 });
  f.d.rolled = true;
  const before = JSON.stringify(f.d);
  f._usePotion();
  f._eatProvisions();
  assert.equal(JSON.stringify(f.d), before);
});

test('the two editions keep independent fight state', () => {
  const pt = {};
  const original = fixture(undefined, 'sim232', pt);
  original.d.history.push({ enemy: 'Shapechanger', outcome: 'win' });
  const translated = fixture(undefined, 'sim4210', pt);
  assert.deepEqual(translated.d.history, []);
  assert.equal(pt.sim232, original.d);
  assert.equal(pt.sim4210, translated.d);
  assert.equal(original.d.history.length, 1);
});

test('a skirmish recalculates its odds after casualties and ends at zero', () => {
  const printedTable = [[5, 10, 15], [-5, 5, 10], [-5, 5, 5], [-5, -5, 5], [-10, -5, -5], [-15, -10, -5]];
  const first = resolveSkirmishRound(15, 10, 1, printedTable);
  assert.deepEqual(first, { allies: 10, enemies: 10, alliedLosses: 5, enemyLosses: 0, outcome: null });
  const second = resolveSkirmishRound(first.allies, first.enemies, 2, printedTable);
  assert.equal(second.allies, 5);
  assert.equal(second.enemies, 10);
  const loss = resolveSkirmishRound(second.allies, second.enemies, 1, printedTable);
  assert.deepEqual(loss, { allies: 0, enemies: 10, alliedLosses: 5, enemyLosses: 0, outcome: 'loss' });
  assert.deepEqual(resolveSkirmishRound(25, 10, 6, printedTable),
    { allies: 25, enemies: 0, alliedLosses: 0, enemyLosses: 10, outcome: 'win' });
  assert.equal(resolveSkirmishRound(0, 10, 1, printedTable), null);
});
