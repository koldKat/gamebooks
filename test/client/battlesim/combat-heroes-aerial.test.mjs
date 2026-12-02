import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowedAerialMove, canAerialFire, currentAerialSkill, damageByAttitude, decideAerialSeparation,
  firingResult, resolveAerialRound, startAerialDuel,
} from '../../../public/js/battlesim/engines/combat-heroes/aerial.js';

function rules(cell = 'M', critical = {}) {
  const areas = ['front', 'side', 'rear'];
  return {
    boxes: { front: 11, side: 12, rear: 8 },
    firingGrid: Array.from({ length: 19 }, () => Array(11).fill(cell)),
    criticalCharts: Object.fromEntries(areas.map(area => [area, Array.from({ length: 9 }, () => ({
      name: area, ...critical,
    }))])),
  };
}
const setup = { player: { skill: 16, endurance: 30 }, opponent: { skill: 16, endurance: 30 } };
const idle = () => ({ player: { move: 'B' }, opponent: { move: 'B' } });
const attack = (attitude, extra = {}) => ({ move: 'B', fire: true, onTarget: true, range: 'medium',
  attitude, criticalCall: 1, criticalAnswer: 1, ...extra });

test('firing grid uses both callouts and clamps combined range and Endurance modifiers', () => {
  const book = { firingGrid: Array.from({ length: 19 }, (_, row) => Array.from({ length: 11 }, (_, column) => [row + 2, column])) };
  assert.deepEqual(firingResult(book, { skill: 16, endurance: 19 }, 'close', 8, 10), [18, 4]);
  assert.deepEqual(firingResult(book, { skill: 16, endurance: 9 }, 'medium', 1, 1), [2, 1]);
  assert.deepEqual(firingResult(book, { skill: 5, endurance: 9 }, 'long', 1, 1), [2, 0]);
  assert.deepEqual(firingResult(book, { skill: 41, endurance: 20 }, 'close', 10, 10), [20, 10]);
  assert.throws(() => firingResult(book, { skill: 16, endurance: 30 }, 'medium', 0, 10), /aerial_callout/);
});

test('each pilot fires from their own grid and rear damage does not lower Endurance', () => {
  const emerald = rules(3), scarlet = rules(4);
  const first = startAerialDuel(emerald, scarlet, setup);
  const next = resolveAerialRound(emerald, scarlet, first, {
    player: attack('frontRight'), opponent: attack('rear'), playerCall: 1, opponentCall: 4,
  });
  assert.deepEqual(damageByAttitude('rearLeft', 3), { side: 2, rear: 1 });
  assert.deepEqual(next.opponent.boxes, { front: 10, side: 10, rear: 8 });
  assert.equal(next.opponent.endurance, 25);
  assert.equal(next.player.boxes.rear, 4);
  assert.equal(next.player.endurance, 30);
  assert.deepEqual(first.player.boxes, emerald.boxes);
  assert.throws(() => resolveAerialRound(emerald, scarlet, first,
    { player: attack('front', { onTarget: false }), opponent: { move: 'B' }, playerCall: 1, opponentCall: 4 }), /aerial_cannot_fire/);
});

test('critical charts use the shooter’s book and restrictions start after the shot', () => {
  const emerald = rules('★', { limits: { fixedSpeed: 3, firing: 3 }, skill: 5, skillRounds: 5 });
  const scarlet = rules('★', { rear: 5 });
  const state = startAerialDuel(emerald, scarlet, setup);
  const next = resolveAerialRound(emerald, scarlet, state,
    { player: attack('frontLeft', { criticalArea: 'side' }), opponent: attack('rear'), playerCall: 2, opponentCall: 1 });
  assert.equal(next.log[0].area, 'side');
  assert.equal(next.player.boxes.rear, 3);
  assert.equal(currentAerialSkill(next.opponent), 11);
  assert.equal(canAerialFire(next.opponent, 'medium', 4), false);
  assert.equal(canAerialFire(next.opponent, 'medium', 5), true);
  assert.equal(allowedAerialMove(next.opponent, 'F', 4), false);
  assert.equal(allowedAerialMove(next.opponent, 'F', 5), true);
  const expired = Array.from({ length: 5 }).reduce(fight => resolveAerialRound(emerald, scarlet, fight, idle()), next);
  assert.equal(currentAerialSkill(expired.opponent), 16);
  assert.throws(() => resolveAerialRound(emerald, scarlet, state, {
    player: attack('frontLeft', { criticalArea: 'rear' }), opponent: { move: 'B' }, playerCall: 3, opponentCall: 2,
  }), /aerial_critical_area/);
});

test('fires, simultaneous destruction, and out-of-sight decisions end a fight by the printed rules', () => {
  const emerald = rules('★', { wingFire: 3, hullFire: 10 });
  const scarlet = rules('★', { fatal: true });
  const state = startAerialDuel(emerald, scarlet, setup);
  const next = resolveAerialRound(emerald, scarlet, state,
    { player: attack('left'), opponent: { move: 'J' }, playerCall: 2, opponentCall: 1 });
  assert.equal(next.opponent.wingFire, 3);
  assert.equal(next.opponent.hullDeadline, 11);
  assert.equal(next.result, null);
  const extinguished = Array.from({ length: 3 }).reduce(fight => resolveAerialRound(emerald, scarlet, fight, idle()), next);
  assert.equal(extinguished.opponent.wingFire, 0);
  assert.equal(resolveAerialRound(emerald, scarlet, next, { ...idle(), opponent: { move: 'J' } }).result, 'win');
  const separated = resolveAerialRound(emerald, scarlet, extinguished, { ...idle(), separation: 'mid' });
  assert.equal(separated.separated, true);
  assert.equal(decideAerialSeparation(separated, { player: false, opponent: true }).result, 'win');
  assert.equal(decideAerialSeparation(separated, { player: true, opponent: true }).result, 'draw');
  assert.equal(decideAerialSeparation(separated, { player: false, opponent: false }).opponent.hullDeadline, 11);

  const equal = startAerialDuel(scarlet, scarlet, setup);
  const both = resolveAerialRound(scarlet, scarlet, equal,
    { player: attack('front'), opponent: attack('front'), playerCall: 5, opponentCall: 5 });
  assert.equal(both.result, 'draw');
  assert.equal(both.log.length, 2);
});
