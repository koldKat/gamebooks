'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Database = require('better-sqlite3');
const { luckyCoinClaimXp, backfillLuckyCoinXp } = require('../server/db/lucky-coin-xp');

function setup() {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, pending_bonus_gc INTEGER DEFAULT 0,
    bonus_gc_generated INTEGER DEFAULT 0, bonus_coins INTEGER DEFAULT 0);
    INSERT INTO users(id) VALUES (1);
    CREATE TABLE user_diamonds (user_id INTEGER PRIMARY KEY, lucky_coins_claimed INTEGER NOT NULL);`);
  let random = 0;
  const xpAwards = [];
  const math = Object.create(Math); math.random = () => random;
  const context = vm.createContext({ db, Math: math, _appXpHook: null, isImpersonatingContext: () => false,
    luckyCoinClaimXp, awardXp: (...args) => xpAwards.push(args),
    awardCoins: (id, event, ref, amount) => {
      assert.equal(event, 'bonus_gc_claim');
      db.prepare('UPDATE users SET bonus_coins = bonus_coins + ? WHERE id = ?').run(amount, id);
      db.prepare(`INSERT INTO user_diamonds (user_id, lucky_coins_claimed) VALUES (?, ?)
        ON CONFLICT(user_id) DO UPDATE SET lucky_coins_claimed = lucky_coins_claimed + excluded.lucky_coins_claimed`).run(id, amount);
      return true;
    },
  });
  const source = fs.readFileSync(require.resolve('../server/db/xp'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('function computeLevel('), source.indexOf('function _liveUserCount(')), context);
  vm.runInContext(source.slice(source.indexOf('function _rollBonusGc('), source.indexOf('const _awardXpTx')), context);
  return { db, context, xpAwards, random: value => { random = value; }, row: () => db.prepare('SELECT * FROM users WHERE id = 1').get() };
}

test('lucky-coin claims accumulate tenths and award the new whole XP once', t => {
  const h = setup(); t.after(() => h.db.close());
  for (let n = 1; n <= 10; n++) {
    h.db.exec('UPDATE users SET pending_bonus_gc = 1 WHERE id = 1');
    assert.equal(h.context.claimBonusGc(1).ok, true);
    assert.equal(h.context.claimBonusGc(1).error, 'nothing_to_claim');
  }
  assert.deepEqual(h.xpAwards.map(([, event, ref, xp]) => [event, ref, xp]),
    [0, 0, 0, 1, 0, 1, 0, 1, 1, 1].map((xp, index) => ['lucky_coin_claim', index + 1, xp]));
});

test('lucky-coin backfill uses past claimed gold once and leaves future claims to the live path', t => {
  const h = setup(); t.after(() => h.db.close());
  h.db.exec(`INSERT INTO users (id) VALUES (2);
    INSERT INTO user_diamonds VALUES (1, 1479), (2, 3), (3, 9000)`);
  const award = (...args) => h.xpAwards.push(args);
  backfillLuckyCoinXp(h.db, award);
  h.db.exec('UPDATE user_diamonds SET lucky_coins_claimed = 1480 WHERE user_id = 1');
  backfillLuckyCoinXp(h.db, award);
  assert.deepEqual(h.xpAwards, [[1, 'lucky_coin_xp_backfill', 'v1', 109446]]);
  assert.equal(luckyCoinClaimXp(1480), 148);
});

test('lucky coins generate, wait for a claim, and can generate again after claiming', t => {
  const h = setup(); t.after(() => h.db.close());
  h.context._rollBonusGc(1, 465000, 0, 0); // Level 30, forced successful roll.
  assert.equal(h.row().pending_bonus_gc, 1); assert.equal(h.row().bonus_gc_generated, 1);
  h.context._rollBonusGc(1, 465000, h.row().pending_bonus_gc, 0);
  assert.equal(h.row().bonus_gc_generated, 1, 'only one coin can wait at a time');
  assert.equal(h.context.claimBonusGc(1).ok, true);
  assert.equal(h.row().pending_bonus_gc, 0); assert.equal(h.row().bonus_coins, 1);
  assert.equal(h.context.claimBonusGc(1).error, 'nothing_to_claim');
  assert.equal(h.row().bonus_coins, 1, 'repeated claim cannot award another coin');
  h.context._rollBonusGc(1, 465000, h.row().pending_bonus_gc, 0);
  assert.equal(h.row().pending_bonus_gc, 1); assert.equal(h.row().bonus_gc_generated, 2);
});

test('lucky coin rolls use level and purchased chance, capped at the level', t => {
  const h = setup(); t.after(() => h.db.close());
  h.random(0.004);
  h.context._rollBonusGc(1, 465000, 0, 0);
  assert.equal(h.row().pending_bonus_gc, 0, '0.4% roll misses a level-30 base chance of 0.3%');
  h.context._rollBonusGc(1, 465000, 0, 30);
  assert.equal(h.row().pending_bonus_gc, 1, 'purchased chance raises the chance to 0.6%');
  h.db.prepare('UPDATE users SET pending_bonus_gc = 0 WHERE id = 1').run();
  h.random(0.007);
  h.context._rollBonusGc(1, 465000, 0, 1000);
  assert.equal(h.row().pending_bonus_gc, 0, 'excess purchases cannot raise chance beyond the cap');
});

test('generating and claiming a lucky coin affect only the account receiving that roll', t => {
  const h = setup(); t.after(() => h.db.close());
  h.db.exec('INSERT INTO users(id) VALUES(2); INSERT INTO users(id,pending_bonus_gc,bonus_gc_generated) VALUES(3,1,1)');
  const row = id => h.db.prepare('SELECT * FROM users WHERE id=?').get(id);
  const second = row(2), third = row(3);
  h.context._rollBonusGc(1, 465000, 0, 0);
  assert.equal(row(1).pending_bonus_gc, 1);
  assert.deepEqual(row(2), second);
  assert.deepEqual(row(3), third);
  assert.equal(h.context.claimBonusGc(1).ok, true);
  assert.equal(row(1).bonus_coins, 1);
  assert.deepEqual(row(2), second);
  assert.deepEqual(row(3), third);
  assert.equal(h.context.claimBonusGc(2).error, 'nothing_to_claim');
  const first = row(1);
  h.random(0.5);
  h.context._rollBonusGc(2, 465000, 0, 0);
  assert.deepEqual(row(2), second);
  h.random(0);
  h.context._rollBonusGc(2, 465000, 0, 0);
  assert.equal(row(2).pending_bonus_gc, 1);
  assert.equal(h.context.claimBonusGc(2).ok, true);
  assert.equal(row(2).bonus_coins, 1);
  assert.deepEqual(row(1), first);
  assert.deepEqual(row(3), third);
});
