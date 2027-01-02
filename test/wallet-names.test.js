'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { alignWalletNames } = require('../server/db/wallet-names');
const { initializeGemNotifications } = require('../server/db/gem-notifications');
const { initializeAdminCrystalGold } = require('../server/db/admin-crystal-gold');

test('legacy wallets keep independent balances, transfers and triggers over two startups', t => {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE user_diamonds(user_id INTEGER PRIMARY KEY, qualifying_events, diamonds_earned,
    diamonds_bought, diamonds_spent, lucky_diamonds_earned);
    CREATE TABLE user_rubies(user_id INTEGER PRIMARY KEY, rubies_earned, rubies_bought,
      rubies_spent, rubies_collectibles, rubies_lucky_coins, CHECK(rubies_earned+rubies_bought>=rubies_spent));
    INSERT INTO user_diamonds VALUES(1,5566,232,1159,1192,22);
    INSERT INTO user_rubies VALUES(1,132,540,672,23,21);
    CREATE TABLE diamond_market(diamonds_mined);
    CREATE TABLE ruby_market(rubies_generated);
    CREATE TABLE notifications(user_id,type,payload);
    CREATE TABLE actions(user_id);
    CREATE TRIGGER award AFTER INSERT ON actions BEGIN
      UPDATE user_rubies SET rubies_earned=rubies_earned+1 WHERE user_id=NEW.user_id;
    END;
    CREATE TRIGGER notify_ruby_earned_update AFTER UPDATE OF rubies_earned ON user_rubies BEGIN
      INSERT INTO notifications VALUES(NEW.user_id,'ruby_gain',json_object('balance',NEW.rubies_earned+NEW.rubies_bought-NEW.rubies_spent));
    END;`);
  for (let i=0; i<2; ++i) {
    alignWalletNames(db);
    initializeGemNotifications(db);
    assert.equal(initializeAdminCrystalGold(db),364);
    assert.deepEqual(db.prepare('SELECT * FROM user_diamonds').raw().get(), [1,132,540,672,23,21]);
    assert.deepEqual(db.prepare('SELECT * FROM user_rubies').raw().get(), [1,5566,232,1159,1192,22]);
  }
  assert.throws(() => db.exec('UPDATE user_diamonds SET diamonds_spent=673'), /CHECK/);
  db.exec('INSERT INTO actions VALUES(1); UPDATE user_rubies SET rubies_earned=rubies_earned+3');
  assert.equal(db.prepare('SELECT generated FROM admin_crystal_gold').pluck().get(),368);
  assert.deepEqual(db.prepare("SELECT type,json_extract(payload,'$.balance') FROM notifications").raw().all(),
    [['ruby_gain',1],['diamond_gain',202]]);
});

test('fresh install, digging-only upgrade, and ambiguous schema', t => {
  const db = new Database(':memory:');
  t.after(() => db.close());
  alignWalletNames(db);
  db.exec('CREATE TABLE user_diamonds(user_id INTEGER PRIMARY KEY, qualifying_events INTEGER)');
  alignWalletNames(db);
  alignWalletNames(db);
  assert.equal(db.pragma('table_info(user_rubies)')[1].name,'qualifying_events');
  db.exec('CREATE TABLE user_diamonds(qualifying_events INTEGER)');
  assert.throws(() => alignWalletNames(db), /Cannot identify/);
});

test('failed column rename rolls back both table renames', t => {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec('CREATE TABLE user_diamonds(qualifying_events, diamonds_earned, rubies_earned); CREATE TABLE user_rubies(rubies_earned)');
  assert.throws(() => alignWalletNames(db), /duplicate column/i);
  assert.equal(db.pragma('table_info(user_diamonds)')[0].name,'qualifying_events');
  assert.equal(db.pragma('table_info(user_rubies)').length,1);
});
