import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  arenaBoutOutcome, arenaOpeningTactic, arenaOpponentTactic, resolveArmedExchange,
} from '../../../public/js/battlesim/engines/arena-armed/combat.js';

const player = {
  strength: 10, speed: 8, agility: 7, mastery: 6,
  weapon: { code: 4, weight: 3, length: 3, damage: 16, durability: 12 },
};
const opponent = {
  strength: 8, speed: 7, agility: 6, mastery: 5,
  weapon: { code: 3, weight: 1, length: 1, damage: 12, durability: 8 },
};
const exchange = changes => resolveArmedExchange({
  player, opponent, tactic: 'direct', strike: 'chop', defence: 'block',
  opponentTactic: 'direct', reserve: 2, aggression: 3, ...changes,
});

test('opening uses the printed Prestige and mastery comparisons, including the undefined equality', () => {
  assert.equal(arenaOpeningTactic(14, 6, 5), 'direct');
  assert.equal(arenaOpeningTactic(15, 6, 5), null);
  assert.equal(arenaOpeningTactic(16, 6, 7), 'cautious');
  assert.equal(arenaOpeningTactic(16, 6, 6), 'waiting');
  assert.deepEqual([3, 4, 5].map(arenaOpponentTactic), ['direct', 'cautious', 'waiting']);
});

test('a direct chop applies compatible damage and weight and keeps each reserve in the right calculation', () => {
  assert.deepEqual(exchange(), {
    attack: 46, defence: 13, opponentAttack: 31, opponentDefence: 19,
    playerLoss: 18, opponentLoss: 27, feintScore: null,
    code: 'clearAdvantage', aggression: 5, reserve: 8,
  });
  assert.equal(exchange({ strike: 'thrust' }).attack, 27);
});

test('caution uses length and a hard block adds durability only when strictly greater than damage', () => {
  const result = exchange({ tactic: 'cautious', strike: 'cut', opponentTactic: 'cautious' });
  assert.equal(result.attack, 28);
  assert.equal(result.defence, 26);
  assert.equal(result.opponentAttack, 30);
  const strongerWeapon = { ...opponent, weapon: { ...opponent.weapon, damage: 11 } };
  assert.equal(exchange({ tactic: 'cautious', opponent: strongerWeapon }).defence, 38);
});

test('defensive deflection adds durability and reach while the waiting opponent does not attack', () => {
  const result = exchange({ tactic: 'defence', defence: 'deflect', opponentTactic: 'waiting' });
  assert.equal(result.attack, 0);
  assert.equal(result.defence, 38);
  assert.equal(result.opponentAttack, 0);
  assert.equal(result.opponentDefence, 24);
  const cautious = exchange({ tactic: 'cautious', defence: 'deflect', opponentTactic: 'waiting' });
  assert.equal(cautious.defence, 23);
  assert.equal(cautious.opponentAttack, 17);
});

test('a feint compares scores without applying endurance damage', () => {
  const result = exchange({ tactic: 'feint', opponentTactic: 'waiting' });
  assert.equal(result.feintScore, 16);
  assert.equal(result.opponentAttack, 0);
  assert.equal(result.code, 'slightAdvantage');
  assert.equal(result.aggression, 5);
  assert.equal(result.reserve, 5);
  assert.equal(result.playerLoss + result.opponentLoss, 0);
  assert.equal(exchange({ tactic: 'feint' }).code, 'slightLoss');
});

test('advantages of exactly five or six have computed damage but no invented combat code', () => {
  for (const [durability, difference] of [[11, 6], [12, 5]]) {
    const adjusted = { ...opponent, weapon: { ...opponent.weapon, durability } };
    const result = exchange({ opponent: adjusted });
    assert.equal(result.opponentLoss - result.playerLoss, difference);
    assert.equal(result.code, null);
    assert.equal(result.aggression, 3);
    assert.equal(result.reserve, 1);
  }
});

test('First Blood supports both printed limits and death bouts use remaining endurance', () => {
  assert.equal(arenaBoutOutcome(0, 10, 40, 30, 10), 'win');
  assert.equal(arenaBoutOutcome(0, 10, 40, 30, 11), null);
  assert.equal(arenaBoutOutcome(11, 10, 29, 30, 11), 'loss');
  assert.equal(arenaBoutOutcome(10, 10, 30, 30, 10), 'unresolved');
  assert.equal(arenaBoutOutcome(12, 20, 1, 0, 'death'), 'win');
  assert.equal(arenaBoutOutcome(12, 20, 0, 0, 'death'), 'loss');
});
