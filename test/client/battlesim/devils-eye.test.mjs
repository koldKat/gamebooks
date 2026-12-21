import test from 'node:test';
import assert from 'node:assert/strict';
import { createCombat } from '../../../public/js/battlesim/engines/devils-eye/combat.js';
import roster from '../../helpers/roster-db.cjs';

test('The Devil’s Eye uses the printed Magic Dozen and difference-based damage', () => {
  const table = roster.getRosterRows(4471).find(row => row.stats?.magicDozen).stats.magicDozen;
  assert.equal(table.length, 72);
  assert.equal(Math.min(...table), 2);
  assert.equal(Math.max(...table), 12);
  const d = { life: 32, lifeInitial: 32, strength: 12, enemy: {name: 'Opponent', strength: 7, life: 9, lifeMax: 9}, roundsThisBattle: 0 };
  const context = { _data: () => d, _chanceTable: () => table, _appendLog() {}, _enemyNameSafe: () => d.enemy.name, _checkBattleEnd() {}, _renderAll() {}, saveState() {}, t: key => key };
  const combat = createCombat(() => context);
  context._pick = combat._pick;
  const random = Math.random;
  try {
    const values = [0, 5 / table.length];
    Math.random = () => values.shift();
    combat._runRound();
    assert.equal(d.magicDozenVersion, 2);
    assert.equal(d.enemy.life, 6);
    assert.equal(d.roundsThisBattle, 1);
    d.magicDozenVersion = undefined;
    Math.random = () => 0;
    assert.equal(combat._pick(), 1, 'Existing legacy fights retain their original resolution');
  } finally { Math.random = random; }
});
