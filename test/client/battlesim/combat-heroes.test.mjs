import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closeCombatSkill, resolveBowShot, resolveCloseAttack } from '../../../public/js/battlesim/engines/combat-heroes/combat.js';
import { newDuel, resolveExchange, selectWeapon } from '../../../public/js/battlesim/engines/combat-heroes/duel.js';

const rules = {
  closeGrid: [[2, '*', 0]],
  bowGrid: [[0, 1, '*', 4]],
  fireSkillBands: [0, 6, 11, 15],
  closeSkillAdjustment: { dagger: -4, unaware: -4, ambushed: -4, perQuarterOfEnduranceLost: -2 },
  bowColumnAdjustment: { rangeTwo: -1, rangeThree: -2, obstruction: -1, stayedStill: 1, unaware: -1 },
  criticalHitRows: { close: [['Ribs', 'Lose 4 Endurance']], bow: [['Arm', 'Lose 2 Endurance']] },
  criticalHitEffects: { close: [{ damage: 4, limits: { attack: 1 } }], bow: [{ damage: 2 }] },
};

test('close combat distinguishes a regular attack, a first attack and a capture', () => {
  const attack = { attackerCall: 1, defenderCall: 1 };
  assert.equal(resolveCloseAttack(rules, attack).damage, 2);
  assert.equal(resolveCloseAttack(rules, { ...attack, firstAction: true }).damage, 4);
  assert.equal(resolveCloseAttack(rules, { ...attack, firstAction: true, simultaneous: true }).damage, 2);
  assert.equal(resolveCloseAttack(rules, { ...attack, firstAction: true, ambush: true, capture: true }).damage, 6);
  assert.throws(() => resolveCloseAttack(rules, { ...attack, capture: true }), /ambush/);
  assert.equal(resolveCloseAttack(rules, { ...attack, defenderCall: 2 }).type, 'critical');
  assert.equal(resolveCloseAttack(rules, { ...attack, defenderCall: 2, criticalCallouts: [1, 1] }).injury, 'Ribs');
  assert.equal(resolveCloseAttack(rules, { ...attack, defenderCall: 3 }).type, 'miss');
});

test('close combat skill applies weapon, surprise and lost endurance adjustments', () => {
  assert.equal(closeCombatSkill(rules, {
    skill: 16, weapon: 'dagger', endurance: 15, startingEndurance: 30, unaware: true, ambushed: false,
  }), 4);
});

test('bow fire checks eligibility, shifts printed columns and uses one arrow per shot', () => {
  const shot = { shooterCall: 1, opponentCall: 1, combatSkill: 16, range: 1, loaded: true, arrows: 6 };
  assert.deepEqual(resolveBowShot(rules, shot), { type: 'hit', damage: 4, loaded: false, arrows: 5 });
  assert.equal(resolveBowShot(rules, { ...shot, range: 2, criticalCallouts: [1, 1] }).injury, 'Arm');
  assert.equal(resolveBowShot(rules, { ...shot, range: 3, obstruction: true, unaware: true }).type, 'miss');
  assert.equal(resolveBowShot(rules, { ...shot, arrows: 0 }).type, 'unavailable');
  assert.equal(resolveBowShot(rules, { ...shot, inCloseCombat: true }).type, 'unavailable');
  assert.throws(() => resolveBowShot(rules, { ...shot, shooterCall: 0 }), /1 to 10/);
});

const fighter = (name, weapon = 'sword') => ({ name, weapon, skill: 16, endurance: 20, startingEndurance: 20, arrows: 6 });
const attack = { attack: true, call: 1, answer: 1, critical1: 1, critical2: 1, range: 1 };
const close = { phase: 'close', entry: 'both', player: attack, opponent: attack };

test('equal skill applies simultaneous blows and preserves the prior encounter snapshot', () => {
  const before = newDuel(fighter('Player'), fighter('Opponent'));
  const after = resolveExchange(rules, before, close);
  assert.equal(after.player.endurance, 18);
  assert.equal(after.opponent.endurance, 18);
  assert.equal(after.closeStarted, true);
  assert.equal(after.round, 2);
  assert.equal(before.player.endurance, 20);
});

test('paired books use the attacker’s grid and the wounded fighter’s critical chart', () => {
  const companionRules = {
    ...rules,
    closeGrid: [['*', 0]],
    criticalHitRows: { ...rules.criticalHitRows, close: [['Shoulder', 'Lose 6 Endurance']] },
    criticalHitEffects: { ...rules.criticalHitEffects, close: [{ damage: 6 }] },
  };
  const before = newDuel(fighter('Player'), fighter('Opponent'));
  const after = resolveExchange(rules, before, {
    ...close, player: { ...attack, answer: 2 },
  }, companionRules);
  assert.equal(after.player.endurance, 16);
  assert.equal(after.opponent.endurance, 14);
  assert.deepEqual(after.log.map(hit => [hit.side, hit.injury]), [
    ['player', 'Shoulder'], ['opponent', 'Ribs'],
  ]);
});

test('a first attacker can stun the defender before retaliation and the restriction expires', () => {
  const before = newDuel(fighter('Player'), fighter('Opponent'));
  const after = resolveExchange(rules, before, { ...close, entry: 'player', player: { ...attack, answer: 2 } });
  assert.equal(after.player.endurance, 20);
  assert.equal(after.opponent.endurance, 16);
  assert.equal(after.log.length, 1);
  assert.throws(() => resolveExchange(rules, after, close), /cannot_attack/);
  const next = resolveExchange(rules, after, { ...close, player: {}, opponent: {} });
  assert.doesNotThrow(() => resolveExchange(rules, next, close));
});

test('weapon changes and loading take separate rounds', () => {
  const before = newDuel(fighter('Player'), fighter('Opponent'));
  selectWeapon(before, 'player', 'bow');
  assert.equal(before.player.weapon, 'unarmed');
  const wait = { phase: 'bow', entry: 'both', player: {}, opponent: {} };
  const changed = resolveExchange(rules, before, wait);
  assert.equal(changed.player.weapon, 'bow');
  assert.equal(changed.player.loaded, false);
  const loaded = resolveExchange(rules, changed, { ...wait, player: { load: true } });
  const fired = resolveExchange(rules, loaded, { ...wait, player: attack });
  assert.equal(fired.player.arrows, 5);
  assert.equal(fired.player.loaded, false);
  assert.equal(fired.opponent.endurance, 16);
});
