'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { initializeAdminCrystalGold } = require('../server/db/admin-crystal-gold');
const { initializeEmeralds } = require('../server/db/emeralds');
const { initializeImportMining } = require('../server/db/import-mining');

function fixture(t) {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY, xp INTEGER DEFAULT 0);
    CREATE TABLE books(id INTEGER PRIMARY KEY, is_container INTEGER DEFAULT 0,
      has_live_reading INTEGER DEFAULT 0, language TEXT, pdf_path TEXT);
    CREATE TABLE book_sections(book_id INTEGER, section_id TEXT, PRIMARY KEY(book_id,section_id));
    CREATE TABLE user_diamonds(user_id INTEGER PRIMARY KEY, diamonds_earned INTEGER DEFAULT 0);
    CREATE TABLE user_rubies(user_id INTEGER PRIMARY KEY, rubies_earned INTEGER DEFAULT 0);
    CREATE TABLE diamond_market(id INTEGER PRIMARY KEY, diamonds INTEGER, diamonds_mined INTEGER, dig_events INTEGER);
    CREATE TABLE ruby_market(id INTEGER PRIMARY KEY, rubies INTEGER, rubies_generated INTEGER, completions INTEGER);
    INSERT INTO diamond_market VALUES(1,9,0,0);
    INSERT INTO ruby_market VALUES(1,8,0,0);
    ALTER TABLE user_diamonds ADD COLUMN lucky_coins_claimed INTEGER DEFAULT 0;
    ALTER TABLE user_diamonds ADD COLUMN qualifying_events INTEGER DEFAULT 0;
    CREATE TABLE user_companion_progress(user_id INTEGER,item_id TEXT,xp REAL);
    CREATE TABLE user_level_policy(id INTEGER PRIMARY KEY,app_xp INTEGER,player_count INTEGER);
    CREATE TABLE player_xp_gem_rewards(user_id INTEGER,milestone INTEGER);
    CREATE TABLE companion_xp_gem_rewards(user_id INTEGER,item_id TEXT,milestone INTEGER);
    CREATE TABLE vote_gem_totals(user_id INTEGER PRIMARY KEY,votes INTEGER);
    CREATE TABLE completed_run_gem_totals(user_id INTEGER PRIMARY KEY,runs INTEGER);
    CREATE TABLE shared_run_gem_totals(user_id INTEGER PRIMARY KEY,runs INTEGER);
    CREATE TABLE sim_battle_gem_totals(user_id INTEGER PRIMARY KEY,battles INTEGER);
    CREATE TABLE notifications(user_id INTEGER,type TEXT,payload TEXT);
    INSERT INTO users VALUES (1,0);
  `);
  initializeAdminCrystalGold(db);
  initializeEmeralds(db);
  return db;
}

function totals(db) {
  return db.prepare(`SELECT (SELECT COUNT(*) FROM book_import_mining) AS imports,
    emeralds, diamonds AS rubies, rubies AS diamonds, generated AS goldFromCrystals
    FROM emerald_market CROSS JOIN diamond_market CROSS JOIN ruby_market CROSS JOIN admin_crystal_gold`).get();
}

function importTo(db, target) {
  const book = db.prepare("INSERT INTO books(id,language) VALUES (?,?)");
  const section = db.prepare("INSERT INTO book_sections VALUES (?,'1')");
  const ready = db.prepare("UPDATE books SET has_live_reading=1 WHERE id=?");
  const start = db.prepare('SELECT COALESCE(MAX(id),0) FROM books').pluck().get();
  for (let id = start + 1; id <= target; id++) {
    book.run(id, id % 2 ? 'en' : 'bg');
    if (id % 2) ready.run(id);
    section.run(id);
    if (!(id % 2)) ready.run(id);
  }
}

test('existing and new editions share a repeating, exclusive import milestone sequence', t => {
  const db = fixture(t);
  importTo(db, 24);
  initializeImportMining(db);
  for (const [imports, green, red, blue] of [
    [24,0,0,0], [25,1,0,0], [49,1,0,0], [50,1,1,0], [75,2,1,0], [100,2,1,1], [125,3,1,1],
  ]) {
    importTo(db, imports);
    assert.deepEqual(totals(db), { imports, emeralds: green, rubies: red+9, diamonds: blue+8, goldFromCrystals: green+red+blue });
  }
  assert.equal(db.prepare('SELECT COUNT(*) FROM user_emeralds').pluck().get(), 0);
  assert.equal(db.prepare('SELECT COUNT(*) FROM user_rubies').pluck().get(), 0);
  assert.equal(db.prepare('SELECT COUNT(*) FROM user_diamonds').pluck().get(), 0);
  assert.equal(db.prepare('SELECT xp FROM users WHERE id=1').pluck().get(), 0);
});

test('digging and import emeralds stack in either order and credit one GC each', t => {
  for (const importsFirst of [true, false]) {
    const db = fixture(t);
    initializeImportMining(db);
    if (importsFirst) importTo(db, 25);
    db.exec('UPDATE diamond_market SET dig_events=4999');
    assert.equal(totals(db).emeralds, Number(importsFirst));
    db.exec('UPDATE diamond_market SET dig_events=dig_events+1');
    if (!importsFirst) importTo(db, 25);
    assert.deepEqual(totals(db), { imports:25, emeralds:2, rubies:9, diamonds:8, goldFromCrystals:2 });
    db.exec('UPDATE diamond_market SET dig_events=15000');
    initializeEmeralds(db);
    assert.equal(totals(db).emeralds, 4);
    assert.equal(totals(db).goldFromCrystals, 4);
  }
});

test('legacy combined awards backfill only missed digging milestones, even after spending and restarts', t => {
  for (const alreadyDug of [0, 1]) {
    const db = fixture(t);
    initializeImportMining(db);
    db.exec(`DROP TRIGGER mine_market_emeralds;
      ALTER TABLE emerald_market DROP COLUMN dig_emeralds_mined;
      CREATE TRIGGER mine_market_emeralds AFTER UPDATE OF dig_events ON diamond_market
        WHEN NEW.dig_events/5000>(SELECT emeralds_mined FROM emerald_market WHERE id=1) BEGIN
          UPDATE emerald_market SET emeralds=emeralds+NEW.dig_events/5000-emeralds_mined,
            emeralds_mined=NEW.dig_events/5000 WHERE id=1;
        END;`);
    if (alreadyDug) db.exec('UPDATE diamond_market SET dig_events=5000');
    importTo(db, 25);
    db.exec('UPDATE diamond_market SET dig_events=5000; UPDATE emerald_market SET emeralds=emeralds-1');
    assert.equal(totals(db).emeralds, alreadyDug);
    initializeEmeralds(db);
    initializeImportMining(db);
    initializeEmeralds(db);
    assert.equal(totals(db).emeralds, 1);
    assert.equal(totals(db).goldFromCrystals, 2);
    db.exec('UPDATE diamond_market SET dig_events=10000');
    assert.equal(totals(db).emeralds, 2);
    assert.equal(totals(db).goldFromCrystals, 3);
    assert.equal(db.prepare('SELECT emeralds_mined FROM emerald_market').pluck().get(), 3);
  }
});

test('retry, withdrawal, reimport and restart preserve receipts, spent inventory and transaction boundaries', t => {
  const db = fixture(t);
  importTo(db, 100);
  initializeImportMining(db);
  db.exec(`UPDATE emerald_market SET emeralds=emeralds-1;
    UPDATE books SET has_live_reading=0 WHERE id=1;
    DELETE FROM book_sections WHERE book_id=1;
    INSERT INTO book_sections VALUES (1,'1'),(1,'2');
    UPDATE books SET has_live_reading=1 WHERE id=1;
    INSERT OR REPLACE INTO book_sections VALUES(1,'1');
    INSERT INTO books(id,pdf_path) VALUES (101,'attachment.pdf');
    INSERT INTO books(id,is_container,has_live_reading) VALUES (102,1,1);
    INSERT INTO books(id,has_live_reading) VALUES(103,1);
    INSERT INTO book_sections VALUES(102,'1');`);
  initializeImportMining(db);
  const prior = totals(db);
  assert.deepEqual(prior, { imports:100, emeralds:1, rubies:10, diamonds:9, goldFromCrystals:4 });
  db.exec("BEGIN; INSERT INTO book_sections VALUES(103,'1');");
  assert.equal(totals(db).imports,101);
  db.exec('ROLLBACK');
  assert.deepEqual(totals(db),prior);
  db.exec("INSERT INTO book_sections VALUES(103,'1'); UPDATE books SET has_live_reading=1 WHERE id=103;");
  assert.equal(totals(db).imports,101);
});
