'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Database = require('better-sqlite3');
const {
  nonEarningGold, nonEarningGoldByUser, marketSpend, marketSpendByUser,
  initializeGoldShopSpending, recordGoldShopPurchase, recordGoldShopRefund, goldShopSpent,
} = require('../server/db/coin-statistics');

test('market round trips leave earnings and shop spending unchanged', t => {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, coins_spent INTEGER);
    CREATE TABLE admin_settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE coin_events (user_id INTEGER, event TEXT, amount INTEGER);
    CREATE TABLE diamond_exchanges (user_id INTEGER, direction TEXT, gold_coins INTEGER);
    CREATE TABLE ruby_exchanges (user_id INTEGER, direction TEXT, gold_coins INTEGER);
    CREATE TABLE companion_listings (buyer_id INTEGER, status TEXT, price INTEGER);
    CREATE TABLE reading_unlocks (user_id INTEGER, cost_gc INTEGER);
    CREATE TABLE user_companion_progress (user_id INTEGER, upgrades INTEGER, dig_upgrades INTEGER DEFAULT 0);
    INSERT INTO users VALUES (1, 185), (2, 0);
    INSERT INTO diamond_exchanges VALUES (1,'buy',100), (1,'sell',110);
    INSERT INTO ruby_exchanges VALUES (1,'buy',22), (1,'sell',30);
    INSERT INTO companion_listings VALUES (1,'sold',10), (1,'cancelled',11);
    INSERT INTO reading_unlocks VALUES (1,4);
    INSERT INTO user_companion_progress (user_id,upgrades) VALUES (1,3);
    INSERT INTO coin_events VALUES (1,'diamond_exchange',110), (1,'ruby_exchange',30),
      (1,'gem_sale_adjustment',-5), (1,'shop_refund',5), (1,'bonus_gc_claim',12),
      (2,'companion_sale',10);
  `);
  initializeGoldShopSpending(db);
  assert.equal(goldShopSpent(db, 1), 43);
  assert.equal(goldShopSpent(db, 2), 0);
  assert.equal(marketSpend(db), 132);
  assert.deepEqual([...marketSpendByUser(db)], [[1, 132]]);
  assert.equal(nonEarningGold(db, 1), 140);
  assert.equal(nonEarningGold(db), 150);
  assert.deepEqual([...nonEarningGoldByUser(db)], [[1, 140], [2, 10]]);

  db.exec(`
    UPDATE users SET coins_spent=coins_spent+1000 WHERE id=1;
    INSERT INTO diamond_exchanges VALUES (1,'buy',1000), (1,'sell',1000);
    INSERT INTO coin_events VALUES (1,'diamond_exchange',1000);
  `);
  assert.equal(marketSpend(db), 1132);
  assert.equal(nonEarningGold(db, 1), 1140);
  assert.equal(goldShopSpent(db, 1), 43);
  recordGoldShopPurchase(db, 1, 7);
  recordGoldShopPurchase(db, 2, 4);
  recordGoldShopRefund(db, 1, 2);
  initializeGoldShopSpending(db);
  assert.equal(goldShopSpent(db, 1), 48);
  assert.equal(goldShopSpent(db), 52);
});
