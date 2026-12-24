import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveArenaRound, scoreArenaMove } from '../../../public/js/battlesim/engines/arena-tournament/combat.js';

const player = {
  strength: 8, agility: 7, speed: 9, martialArts: 10, endurance: 20,
  mainStyle: 'savate', knownStyles: ['kickboxing', 'taekwondo'],
};
const opponent = { strength: 10, agility: 6, speed: 8 };
const record = { rounds: 0, wins: 0, losses: 0 };

function round(moveId, tacticNumber, overrides = {}) {
  return resolveArenaRound({ player, opponent, record, moveId, tacticNumber, ...overrides });
}

test('all nine printed techniques use their own attributes and style bonuses', () => {
  const expected = {
    power: 17, reach: 20, counter: 18, block: 18, evade: 21, slip: 17,
    probe: 16, lure: 19, disguise: 17,
  };
  for (const [move, score] of Object.entries(expected)) {
    assert.equal(scoreArenaMove(player, move), score, move);
  }
});

test('an opponent’s bonus applies only to its printed style, scores and attributes', () => {
  const hammer = { scoreModifier: { tactic: 'all', style: 'kickboxing', main: 3, known: 1 } };
  const yamo = { scoreModifier: { tactic: 'defence', style: 'kyokushin', main: 3, known: 1 } };
  const eloise = { strengthStyle: 'savate', strengthBonus: 3 };
  assert.equal(scoreArenaMove(player, 'probe', hammer), 17);
  assert.equal(scoreArenaMove({ ...player, mainStyle: 'kickboxing' }, 'probe', hammer), 19);
  const kyokushin = { ...player, mainStyle: 'kyokushin' };
  assert.equal(scoreArenaMove(kyokushin, 'block', yamo), 23);
  assert.equal(scoreArenaMove(kyokushin, 'power', yamo), 19);
  assert.equal(scoreArenaMove(player, 'power', eloise), 23);
  assert.equal(scoreArenaMove(player, 'probe', eloise), 16);
});

test('the attack and hard-block penalties differ, and a pact halves only endurance loss', () => {
  const exchange = round('power', 1, { pact: true });
  assert.equal(exchange.player.endurance, 18.5);
  assert.equal(exchange.player.strength, 6);
  assert.equal(exchange.player.speed, 7);
  const block = round('block', 2);
  assert.equal(block.player.endurance, 10);
  assert.equal(block.player.agility, 4);
  const finalBlock = round('block', 2, { record: { rounds: 2, wins: 0, losses: 2 } });
  assert.equal(finalBlock.player.endurance, 10);
  assert.equal(finalBlock.player.agility, 7);
  assert.equal(finalBlock.bout, 'loss');
});

test('other printed outcomes compare the right scores and mark the right tactic', () => {
  assert.equal(round('block', 3).outcome, 'draw');
  assert.equal(round('block', 6).outcome, 'loss');
  assert.equal(round('block', 6).player.endurance, 20);
  assert.equal(round('probe', 2).outcome, 'draw');
  assert.equal(round('probe', 2).nextTactic, 3);
  assert.equal(round('probe', 4).nextTactic, 1);
  assert.equal(round('probe', 5).outcome, 'draw');
  assert.equal(round('probe', 5).nextTactic, 1);
  assert.equal(round('power', 6).nextTactic, 4);
  assert.equal(round('power', 4).nextTactic, 2);
  assert.equal(round('reach', 4).nextTactic, 5);
});

test('an exact tie with no printed result leaves that round to the reader', () => {
  const tie = round('reach', 1);
  assert.equal(tie.outcome, 'unspecified');
  assert.equal(tie.player, player);
  assert.equal(tie.record, record);
  assert.equal(tie.nextTactic, null);
  const feints = round('probe', 6, { opponent: { ...opponent, agility: 8 } });
  assert.equal(feints.outcome, 'draw');
  assert.equal(feints.nextTactic, null);
});

test('three wins conclude the bout and the sixth round cannot change the result', () => {
  const win = round('reach', 4, { record: { rounds: 4, wins: 2, losses: 2 } });
  assert.deepEqual(win.record, { rounds: 5, wins: 3, losses: 2 });
  assert.equal(win.bout, 'win');
  const unscored = round('power', 1, { record: { rounds: 5, wins: 2, losses: 2 } });
  assert.equal(unscored.outcome, 'unscored');
  assert.equal(unscored.bout, 'draw');
  assert.equal(unscored.player, player);
  assert.throws(() => round('power', 1, { record: unscored.record }));
});
