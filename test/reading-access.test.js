'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { createReadingAccess } = require('../server/db/reading-access');
const { readingAvailability, visibleReadingBook } = require('../server/reading-availability');

function fixture({ tester = false } = {}) {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, xp INTEGER, bonus_coins INTEGER, coins_spent INTEGER, bonus_gc_mint_purchased INTEGER NOT NULL DEFAULT 0, is_admin INTEGER NOT NULL DEFAULT 0, is_moderator INTEGER NOT NULL DEFAULT 0, is_author INTEGER NOT NULL DEFAULT 0, is_contributor INTEGER NOT NULL DEFAULT 0, is_squire INTEGER NOT NULL DEFAULT 0, username TEXT);
    CREATE TABLE admin_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE books (id INTEGER PRIMARY KEY, name TEXT, total_sections INTEGER, has_live_reading INTEGER, is_public INTEGER DEFAULT 1, created_by INTEGER, cover_path TEXT, description TEXT, authors TEXT, parent_book_id INTEGER, is_container INTEGER DEFAULT 0);
    CREATE TABLE book_sources (book_id INTEGER PRIMARY KEY, url TEXT, kind TEXT);
    CREATE TABLE book_anthology_memberships (book_id INTEGER, anthology_id INTEGER);
    CREATE TABLE user_books (user_id INTEGER, book_id INTEGER, state_data TEXT);
    CREATE TABLE book_frontmatter (book_id INTEGER PRIMARY KEY, intro_text TEXT, rules_text TEXT);
    CREATE TABLE book_sections (book_id INTEGER REFERENCES books(id), section_id TEXT, PRIMARY KEY (book_id, section_id));
    INSERT INTO users (id, xp, bonus_coins, coins_spent) VALUES (1, 5000, 0, 0), (2, 0, 0, 0);
    UPDATE users SET is_admin = 1 WHERE id = 1;
    INSERT INTO books (id, name, total_sections, has_live_reading) VALUES
      (263, 'Trial', 400, 1), (202, 'Other', 400, 1), (999, 'Free', 99, 1);
    INSERT INTO book_frontmatter VALUES (263, 'Intro <script>', 'Rules');
    INSERT INTO user_books VALUES (1, 202, '{"playthroughs":[{"path":[1,2]}]}'),
      (2, 202, 'broken json');`);
  const access = createReadingAccess(db);
  if (tester) db.prepare('INSERT INTO reading_paid_testers (user_id) VALUES (2)').run();
  return { db, access };
}

test('adaptations are priced against their playable reader, with the original catalog count intact', () => {
  const { db, access } = fixture({ tester: true });
  try {
    db.exec(`INSERT INTO book_reader_adaptations (book_id) VALUES (263);
      INSERT INTO book_sections (book_id, section_id) VALUES (263, '1'), (263, '2');`);
    assert.equal(access.getAccess(2, 263).cost, 0);
    assert.equal(access.getAccess(2, 263).locked, false);
    assert.equal(access.getAccess(2, 202).cost, 4);
    assert.equal(db.prepare('SELECT total_sections FROM books WHERE id = 263').pluck().get(), 400);
  } finally { db.close(); }
});

test('restricted books require an explicit reader even with an existing unlock', () => {
  const { db, access } = fixture();
  try {
    db.exec(`INSERT INTO book_reading_restrictions VALUES (263);
      INSERT INTO restricted_book_readers VALUES (2);
      INSERT INTO reading_unlocks (user_id,book_id,cost_gc) VALUES (1,263,0);`);
    assert.equal(access.getAccess(1, 263), null);
    assert.equal(access.getReadingMatter(1, 263), null);
    assert.equal(access.unlock(1, 263, 4).error, 'not_found');
    assert.deepEqual([...access.deniedBookIds(null)], [263]);
    assert.deepEqual([...access.deniedBookIds(2)], []);
    const book = { id: 263, hasLiveReading: true };
    const anthology = { id: 100, isContainer: true, hasLiveReading: true, children: [book] };
    for (const viewer of [null, 1]) {
      const visible = visibleReadingBook(anthology, access.deniedBookIds(viewer), access.badgeBookIds(viewer));
      assert.equal(visible.hasLiveReading, false);
      assert.equal(visible.children[0].hasLiveReading, false);
      assert.equal(Object.hasOwn(visible.children[0], 'restrictedReadingBadge'), false);
    }
    const visible = visibleReadingBook(anthology, access.deniedBookIds(2), access.badgeBookIds(2));
    assert.equal(visible.hasLiveReading, true);
    assert.equal(visible.restrictedReadingBadge, true);
    assert.equal(visible.children[0].restrictedReadingBadge, true);
    const mixed = visibleReadingBook({ ...anthology, children: [book, { id: 999, hasLiveReading: true }] },
      access.deniedBookIds(2), access.badgeBookIds(2));
    assert.equal(mixed.restrictedReadingBadge, undefined);
    assert.equal(mixed.children[0].restrictedReadingBadge, true);
    assert.equal(access.getAccess(2, 263).bookId, 263);
    assert.equal(access.getReadingMatter(2, 263).rulesText, 'Rules');
    assert.equal(access.getAccess(1, 999).bookId, 999);
    assert.equal(db.prepare('SELECT count(*) FROM reading_unlocks WHERE user_id=1 AND book_id=263').pluck().get(), 1);
  } finally {
    db.close();
  }
});

test('a source-only exception keeps the play link for a privileged reader without exposing the import', () => {
  const { db, access } = fixture();
  try {
    db.exec('INSERT INTO restricted_book_readers VALUES (1), (2)');
    const url = 'https://gamebook.bg/gamebooks/adventure';
    for (const id of [202, 263]) access.setMode(id, { mode: 'external', url });
    db.exec('INSERT INTO book_source_only_readers VALUES (263, 1)');
    assert.equal(access.getAccess(1, 263).externalOnly, true);
    assert.equal(access.getAccess(1, 263).sourceLink, url);
    assert.equal(access.view(1).badges.get(263), 'external');
    const visible = (user, id) => {
      const { denied, badges } = access.view(user);
      return visibleReadingBook({ id, hasLiveReading: true }, denied, badges);
    };
    assert.equal(visible(1, 263).externalOnly, true);
    assert.equal(visible(2, 263).externalOnly, undefined);
    assert.equal(visible(2, 263).restrictedReadingBadge, 'external');
    assert.equal(visible(1, 202).externalOnly, undefined);
    assert.equal(access.canRead(1, 263), false);
    assert.equal(access.getReadingMatter(1, 263), null);
    assert.equal(access.canRead(2, 263), true);
    assert.equal(access.getAccess(2, 263).externalOnly, undefined);
    assert.equal(access.canRead(1, 202), true);
  } finally { db.close(); }
});

test('a reader denial hides one book for one account and preserves its unlock and runs', () => {
  const { db, access } = fixture();
  try {
    db.exec(`INSERT INTO book_reader_denials VALUES (1, 202);
      INSERT INTO restricted_book_readers VALUES (1);
      INSERT INTO book_reading_modes (book_id, mode) VALUES (202, 'regular');
      INSERT OR REPLACE INTO reading_unlocks (user_id,book_id,cost_gc) VALUES (1,202,4);`);
    assert.equal(access.getAccess(1, 202), null);
    assert.equal(access.getReadingMatter(1, 202), null);
    assert.equal(access.canRead(1, 202), false);
    assert.equal(access.unlock(1, 202, 4).error, 'not_found');
    assert.equal(access.deniedBookIds(1).has(202), true);
    assert.equal(access.deniedBookIds(2).has(202), false);
    assert.equal(access.deniedBookIds(null).has(202), false);
    assert.equal(access.getAccess(2, 202).bookId, 202);
    assert.equal(access.getAccess(1, 263).bookId, 263);
    assert.equal(db.prepare('SELECT cost_gc FROM reading_unlocks WHERE user_id = 1 AND book_id = 202').pluck().get(), 4);
    assert.deepEqual(JSON.parse(db.prepare('SELECT state_data FROM user_books WHERE user_id = 1 AND book_id = 202').pluck().get()).playthroughs, [{path: [1, 2]}]);
  } finally { db.close(); }
});

test('only verified online editions get the external reader and admin overrides take precedence', () => {
  const { db, access } = fixture();
  try {
    db.exec(`INSERT INTO restricted_book_readers VALUES (2);
      INSERT INTO books (id, name, total_sections, has_live_reading, authors) VALUES
        (1001, 'Future import', 99, 0, 'Another Author, ЕЛЕНА   ПАВЛОВА'),
        (1002, 'English edition', 99, 1, 'Allen Sharp'),
        (1003, 'Different author', 99, 1, 'Luke Sharp'),
        (1004, 'Older spelling', 99, 1, 'Алан Шарп'),
        (1005, 'Restricted coauthor', 99, 1, 'Another Author; Георги Караджов'),
        (1006, 'Restricted transliteration', 99, 1, 'Georgi Karadzhov');
      INSERT INTO books (id, name, total_sections, has_live_reading, authors, is_container) VALUES
        (1007, 'Алфа и Омега (1-ви брой)', 0, 0, NULL, 1),
        (1008, 'Magazine chapter', 99, 1, 'Елена Павлова', 0),
        (1009, 'Unavailable', 99, 1, 'Вилиан Стефанов', 0);
      INSERT INTO book_anthology_memberships VALUES (1008, 1007);
      INSERT INTO book_sources VALUES
        (1001, 'https://gamebook.bg/gamebooks/verified-book', 'play'),
        (1008, 'https://gamebook.bg/gamebooks/magazine-chapter', 'play'),
        (1009, 'https://gamebook.bg/gamebooks/unavailable', 'play');
      INSERT INTO reading_unlocks (user_id, book_id, cost_gc) VALUES (1, 1001, 0);`);
    assert.equal(access.deniedBookIds(null).has(1001), false);
    db.exec('UPDATE books SET has_live_reading = 1 WHERE id = 1001');

    const expected = [1008, 1009];
    assert.equal(access.getAccess(1, 1001).sourceLanguage, 'bg');
    assert.equal(access.getAccess(1, 1001).sourceLink, 'https://gamebook.bg/gamebooks/verified-book');
    assert.equal(access.getAccess(1, 1001).cost, 0);
    assert.equal(access.getReadingMatter(1, 1001), null);
    assert.equal(access.canRead(1, 1001), false);
    assert.equal(access.getAccess(2, 1001).externalOnly, undefined);
    assert.equal(access.getAccess(2, 1001).sourceLink, 'https://gamebook.bg/gamebooks/verified-book');
    assert.equal(access.getAccess(2, 1001).locked, false);
    for (const viewer of [null, 1]) {
      assert.deepEqual([...access.deniedBookIds(viewer)], expected);
      assert.equal(access.badgeBookIds(viewer).get(1001), 'external');
    }
    for (const id of expected) {
      assert.equal(access.canRead(null, id), false);
      assert.equal(access.getAccess(1, id), null);
      assert.equal(access.getReadingMatter(1, id), null);
      assert.equal(access.unlock(1, id, 0).error, 'not_found');
      assert.equal(access.getAccess(2, id).bookId, id);
    }
    assert.equal(access.deniedBookIds(2).size, 0);
    assert.deepEqual([...access.badgeBookIds(2).keys()], [...expected, 1001]);
    assert.equal(access.getAccess(1, 1003).bookId, 1003);
    assert.equal(access.getAccess(1, 1005).bookId, 1005);
    const external = { url: 'https://example.com/play/book', language: 'fr', message: 'Jouez à ce livre.' };
    assert.equal(access.setMode(1001, { mode: 'external', url: 'javascript:alert(1)' }).error, 'invalid_play_url');
    assert.equal(access.setMode(1001, { mode: 'external', ...external }).mode, 'external');
    assert.equal(access.getAccess(1, 1001).sourceLanguage, 'fr');
    assert.equal(access.getAccess(1, 1001).externalNotice, external.message);
    assert.equal(access.setMode(1001, { mode: 'disabled' }).mode, 'disabled');
    assert.equal(access.getAccess(2, 1001).bookId, 1001);
    assert.equal(access.canRead(2, 1001), true);
    assert.equal(access.getAccess(1, 1001), null);
    assert.equal(access.view(2).denied.has(1001), false);
    const disabledBook = { id: 1001, hasLiveReading: true };
    const privilegedView = visibleReadingBook(disabledBook, access.deniedBookIds(2), access.badgeBookIds(2));
    assert.equal(privilegedView.hasLiveReading, true);
    assert.equal(privilegedView.restrictedReadingBadge, true);
    assert.deepEqual(readingAvailability([1001], access.deniedBookIds(2), access.badgeBookIds(2)),
      { hasLiveReading: true, restrictedReadingBadge: true });
    assert.deepEqual(readingAvailability([1001, 999], access.deniedBookIds(2), access.badgeBookIds(2)),
      { hasLiveReading: true, restrictedReadingBadge: false });
    const ordinaryView = visibleReadingBook(disabledBook, access.deniedBookIds(1), access.badgeBookIds(1));
    assert.equal(ordinaryView.hasLiveReading, false);
    assert.equal(ordinaryView.restrictedReadingBadge, undefined);
    assert.equal(access.setMode(1001, { mode: 'regular' }).mode, 'regular');
    assert.equal(access.getAccess(1, 1001).externalOnly, undefined);
  } finally {
    db.close();
  }
});

test('admin pays real coins before 482 users, while ordinary players and short books stay free', () => {
  const { db, access } = fixture();
  assert.equal(access.threshold(),482);
  assert.equal(access.getAccess(1,202).purchased,true,'existing admin run is grandfathered');
  assert.equal(access.getAccess(1,263).cost,4);
  assert.equal(access.getAccess(1,263).locked,true);
  assert.equal(access.getAccess(2,263).locked,false);
  assert.equal(access.getAccess(2,263).cost,0);
  assert.equal(access.unlock(2,263,0).error,'purchasing_disabled');
  assert.equal(access.getAccess(1,999).locked,false);
  assert.equal(access.unlock(1,263,4).newBalance,1);
  assert.equal(access.unlock(1,263,4).alreadyUnlocked,true);
  assert.equal(db.prepare('SELECT coins_spent FROM users WHERE id=1').get().coins_spent,4);
  assert.equal(db.prepare('SELECT received FROM admin_reading_gold').get().received,4);
  assert.equal(createReadingAccess(db).getAccess(1,263).locked,false);
  assert.equal(db.prepare('SELECT received FROM admin_reading_gold').get().received,4);
  db.close();
});

test('privileged red and white readers use normal purchase rules', () => {
  const { db, access } = fixture();
  try {
    db.exec('INSERT INTO restricted_book_readers VALUES (1)');
    access.setMode(263, { mode: 'disabled' });
    access.setMode(202, { mode: 'external', url: 'https://example.com/play/book' });
    assert.equal(access.getAccess(1, 263).cost, 4);
    assert.equal(access.getAccess(1, 263).locked, true);
    assert.equal(access.getAccess(1, 202).cost, 4);
    assert.equal(access.getAccess(1, 202).purchased, true);
    db.exec('DELETE FROM reading_unlocks WHERE user_id = 1 AND book_id = 202');
    assert.equal(access.getAccess(1, 202).locked, true);
    assert.equal(access.getAccess(2, 263), null);
    assert.equal(access.getAccess(2, 202).externalOnly, true);
    const { denied, badges } = access.view(2);
    assert.equal(visibleReadingBook({ id: 202, hasLiveReading: true }, denied, badges).externalOnly, true);
    db.exec('UPDATE books SET has_live_reading = 0 WHERE id = 202');
    const privileged = access.view(1);
    assert.equal(visibleReadingBook({ id: 202, hasLiveReading: false }, privileged.denied, privileged.badges).externalOnly, true);
    assert.equal(access.getAccess(2, 202).cost, 0);
    assert.equal(access.unlock(1, 263, 4).cost, 4);
    assert.equal(access.getAccess(1, 263).locked, false);
  } finally { db.close(); }
});

test('activation occurs exactly at threshold and freezes historical run ownership once', () => {
  const { db, access } = fixture();
  db.prepare('INSERT INTO user_books VALUES (2,263,?)').run(JSON.stringify({playthroughs:[{path:[1]}]}));
  db.exec("INSERT INTO books (id,name,total_sections,has_live_reading,is_public) VALUES (1000,'New book',199,1,1)");
  access.setThreshold(3);
  assert.equal(access.getAccess(2,1000).locked,false);
  db.prepare('INSERT INTO user_books VALUES (1,1000,?)').run(JSON.stringify({playthroughs:[{path:[1]}]}));
  db.exec('INSERT INTO users (id,xp,bonus_coins,coins_spent) VALUES (3,0,0,0)');
  access.syncActivation();
  assert.equal(access.getAccess(2,263).purchased,true);
  assert.equal(access.getAccess(2,1000).locked,true);
  assert.equal(access.getAccess(1,1000).purchased,false,'admin runs created after early charging are not grandfathered again');
  db.prepare('INSERT INTO user_books VALUES (3,1000,?)').run(JSON.stringify({playthroughs:[{path:[1]}]}));
  assert.equal(createReadingAccess(db).getAccess(3,1000).purchased,false,'new runs never bypass payment');
  assert.equal(access.unlock(3,1000,1).error,'insufficient_coins');
  assert.equal(access.getAccess(3,1000).purchased,false);
  db.exec('UPDATE users SET bonus_coins=2 WHERE id=3');
  assert.equal(access.unlock(3,1000,2).error,'cost_changed');
  assert.equal(access.unlock(3,1000,1).newBalance,1);
  db.exec('DELETE FROM user_books WHERE user_id=3');
  assert.equal(access.getAccess(3,1000).purchased,true,'deleting a book/run retains permanent reading ownership');
  for(const bad of [-1,1.5,NaN,Infinity])assert.throws(()=>access.setThreshold(bad));
  db.close();
});

test('the default policy starts charging at registered user 482, not 481',()=>{
  const {db,access}=fixture();
  const insert=db.prepare('INSERT INTO users (id,xp,bonus_coins,coins_spent) VALUES (?,0,0,0)');
  db.transaction(()=>{for(let id=3;id<=481;id++)insert.run(id);})();
  db.prepare('INSERT INTO user_books VALUES (2,263,?)').run(JSON.stringify({preSeriesRuns:[{path:[1,2]}]}));
  assert.equal(access.getAccess(2,999).locked,false);
  assert.equal(access.getAccess(481,263).locked,false);
  insert.run(482);access.syncActivation();
  assert.equal(access.getAccess(482,263).locked,true);
  assert.equal(access.getAccess(2,263).purchased,true,'pre-series reading runs are also grandfathered');
  assert.equal(access.getAccess(2,999).locked,false);
  db.close();
});

test('floor pricing handles 99, 100, 199 and 200 sections without zero-cost prompts',()=>{
  const {db,access}=fixture();access.setThreshold(0);
  for(const [sections,cost]of [[99,0],[100,1],[199,1],[200,2]]){
    db.prepare('UPDATE books SET total_sections=? WHERE id=263').run(sections);
    const result=access.getAccess(2,263);
    assert.equal(result.cost,cost);assert.equal(result.locked,cost>0);
    assert.equal(result.purchasingEnabled,cost>0);
  }
  db.close();
});

test('private and unavailable books cannot be previewed or unlocked by another player', () => {
  const { db, access } = fixture();
  db.exec('UPDATE books SET is_public = 0, created_by = 1 WHERE id = 263');
  assert.equal(access.getAccess(2, 263), null);
  assert.equal(access.unlock(2, 263).error, 'not_found');
  assert.ok(access.getAccess(1, 263));
  db.exec('INSERT INTO user_books VALUES (2, 263, NULL)');
  assert.ok(access.getAccess(2, 263));
  db.exec('UPDATE books SET has_live_reading = 0 WHERE id = 263');
  assert.equal(access.getAccess(1, 263), null);
  assert.equal(access.getAccess(1, 123456), null);
  db.close();
});

test('failed coin update rolls back unlock; initial-node historical runs are retained', () => {
  const { db } = fixture();
  db.exec(`INSERT INTO user_books VALUES (1, 263, '{"playthroughs":[{"path":[1]}]}');
    DELETE FROM reading_access_migrations;`);
  const access = createReadingAccess(db);
  assert.equal(access.getAccess(1, 263).purchased, true);
  db.exec(`DELETE FROM reading_unlocks WHERE book_id = 263;
    CREATE TRIGGER reject_charge BEFORE UPDATE OF coins_spent ON users BEGIN SELECT RAISE(ABORT, 'failed'); END;`);
  const paid = createReadingAccess(db);
  assert.throws(() => paid.unlock(1, 263, 4), /failed/);
  assert.equal(paid.getAccess(1, 263).purchased, false);
  assert.equal(db.prepare('SELECT received FROM admin_reading_gold').get().received,0);
  db.close();
});

test('past paid unlocks credit the pool once and survive book deletion', () => {
  const { db, access } = fixture();
  access.unlock(1,263,4);
  db.exec('DROP TRIGGER reading_purchase_admin_gold; DROP TABLE admin_reading_gold');
  createReadingAccess(db);
  assert.equal(db.prepare('SELECT received FROM admin_reading_gold').get().received,4);
  createReadingAccess(db);
  assert.equal(db.prepare('SELECT received FROM admin_reading_gold').get().received,4);
  db.exec('DELETE FROM book_frontmatter WHERE book_id=263; DELETE FROM books WHERE id=263');
  assert.equal(db.prepare('SELECT count(*) n FROM reading_unlocks WHERE book_id=263').get().n,0);
  assert.equal(db.prepare('SELECT received FROM admin_reading_gold').get().received,4);
  assert.equal(db.prepare('SELECT coins_spent FROM users WHERE id=1').get().coins_spent,4);
  db.close();
});

test('book-defined reading entries default to one and never modify saved runs', () => {
  const { db, access } = fixture();
  const before = db.prepare('SELECT * FROM user_books').all();
  assert.equal(access.getAccess(1, 202).startSection, 1);
  db.prepare('INSERT INTO book_reading_entries (book_id, section_id, counts_as_section) VALUES (?, ?, 0)').run(202, 'prologue');
  assert.equal(access.getAccess(1, 202).startSection, 'prologue');
  assert.equal(access.getAccess(1, 202, false).startSection, 'prologue');
  assert.equal(createReadingAccess(db).getAccess(1, 202).startSection, 'prologue');
  assert.deepEqual(db.prepare('SELECT * FROM user_books').all(), before);
  for (const invalid of ['', ' ', '0', '-1']) {
    assert.throws(() => db.prepare('INSERT INTO book_reading_entries (book_id, section_id) VALUES (?, ?)').run(999, invalid), /CHECK/);
  }
  db.exec('DELETE FROM user_books WHERE book_id = 202; DELETE FROM reading_unlocks WHERE book_id = 202; DELETE FROM books WHERE id = 202');
  assert.equal(db.prepare('SELECT count(*) n FROM book_reading_entries').get().n, 0);
  db.close();
});

test('an uncounted auxiliary section can keep an independent normal reading start', () => {
  const { db, access } = fixture();
  const before = db.prepare('SELECT * FROM user_books').all();
  db.prepare(`INSERT INTO book_reading_entries (book_id, section_id, counts_as_section, start_section_id)
    VALUES (?, ?, 0, ?)`).run(202, '680', '1');
  for (const service of [access, createReadingAccess(db)]) {
    assert.equal(service.getAccess(1, 202).startSection, 1);
    assert.equal(service.getAccess(1, 202, false).startSection, 1);
  }
  assert.deepEqual(db.prepare('SELECT section_id, counts_as_section FROM book_reading_entries WHERE book_id=202').get(),
    { section_id: '680', counts_as_section: 0 });
  assert.deepEqual(db.prepare('SELECT * FROM user_books').all(), before);
  for (const invalid of ['', ' ', '0', '-1']) {
    assert.throws(() => db.prepare('UPDATE book_reading_entries SET start_section_id=? WHERE book_id=202').run(invalid), /CHECK/);
  }
  db.close();
});

test('legacy entry migration retains its start, count policy and saved state', () => {
  const { db } = fixture();
  db.exec(`DROP TABLE book_reading_entries;
    CREATE TABLE book_reading_entries (book_id INTEGER PRIMARY KEY, section_id TEXT NOT NULL, counts_as_section INTEGER NOT NULL DEFAULT 1);
    INSERT INTO book_reading_entries VALUES (202, 'prologue', 0);`);
  const before = db.prepare('SELECT * FROM user_books').all();
  const access = createReadingAccess(db);
  assert.equal(access.getAccess(1, 202).startSection, 'prologue');
  assert.deepEqual(db.prepare('SELECT * FROM book_reading_entries').all(),
    [{ book_id: 202, section_id: 'prologue', counts_as_section: 0, start_section_id: null }]);
  assert.deepEqual(db.prepare('SELECT * FROM user_books').all(), before);
  db.close();
});

test('reading testers pay before threshold and retain permanent unlocks',()=>{
  const {db,access}=fixture({tester:true});
  assert.equal(access.getAccess(2,263).locked,true);
  assert.equal(access.getAccess(2,263).cost,4);
  db.exec('UPDATE users SET bonus_coins=10 WHERE id=2');
  assert.equal(access.unlock(2,263,4).newBalance,6);
  assert.equal(access.unlock(2,263,4).alreadyUnlocked,true);
  assert.equal(db.prepare('SELECT coins_spent FROM users WHERE id=2').get().coins_spent,4);
  assert.equal(access.getAccess(2,999).locked,false);
  db.close();
});

test('paid reader testing follows authorized account IDs after a rename', () => {
  const { db } = fixture();
  try {
    db.exec(`INSERT INTO users (id, username, xp, bonus_coins, coins_spent)
      VALUES (17,'renamed-first',0,0,0),(174,'renamed-second',0,0,0),(999,'sashii',0,0,0);`);
    const access = createReadingAccess(db);
    for (const id of [17,174]) {
      assert.equal(access.getAccess(id,263).cost,4);
      assert.equal(access.getAccess(id,263).locked,true);
    }
    assert.equal(access.getAccess(999,263).locked,false);
  } finally { db.close(); }
});

test('Lorekeepers use real coin purchases before threshold and keep permanent unlocks',()=>{
  const {db,access}=fixture();
  db.exec('UPDATE users SET is_moderator=1, bonus_coins=10 WHERE id=2');
  assert.equal(access.getAccess(2,263).locked,true);
  assert.equal(access.getAccess(2,263).cost,4);
  assert.equal(access.getAccess(2,999).locked,false);
  db.prepare('INSERT INTO user_books VALUES (2,263,?)').run(JSON.stringify({playthroughs:[{path:[1]}]}));
  assert.equal(access.getAccess(2,263).purchased,false,'new runs cannot bypass payment');
  assert.equal(access.unlock(2,263,4).newBalance,6);
  assert.equal(access.unlock(2,263,4).alreadyUnlocked,true);
  assert.equal(db.prepare('SELECT coins_spent FROM users WHERE id=2').get().coins_spent,4);
  db.exec('DELETE FROM user_books WHERE user_id=2; UPDATE users SET is_moderator=0 WHERE id=2');
  assert.equal(access.getAccess(2,263).purchased,true);
  assert.equal(access.getAccess(2,202).locked,false,'test eligibility follows the current role');
  db.close();
});

test('upgrading an existing database revokes legacy free role unlocks once',()=>{
  const {db,access}=fixture();
  db.prepare('INSERT INTO user_books VALUES (2,202,?)').run(JSON.stringify({playthroughs:[{path:[1]}]}));
  assert.equal(access.getAccess(2,202).purchased,true);
  db.exec(`DROP TRIGGER reading_revoke_free_unlocks_on_role_assignment;
    DELETE FROM reading_access_migrations WHERE name = 'paid-roles-revoke-free-unlocks-v1';`);
  for(const suffix of ['insert','update']){
    const sql=db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?").get('reading_free_run_'+suffix).sql;
    db.exec('DROP TRIGGER reading_free_run_'+suffix);
    db.exec(sql.replace(/ AND NOT \(u\.is_author[^)]+\)/, ''));
  }
  db.exec(`UPDATE users SET is_moderator=1 WHERE id=2;
    INSERT INTO reading_unlocks (user_id, book_id, cost_gc) VALUES (2, 999, 4);`);
  const updated=createReadingAccess(db);
  assert.equal(updated.getAccess(2,202).purchased,false);
  assert.equal(updated.getAccess(2,999).purchased,true);
  assert.equal(updated.getAccess(1,202).purchased,true);
  db.prepare('INSERT INTO user_books VALUES (2,263,?)').run(JSON.stringify({playthroughs:[{path:[]}]}));
  db.prepare('UPDATE user_books SET state_data=? WHERE user_id=2 AND book_id=263').run(JSON.stringify({playthroughs:[{path:[1]}]}));
  assert.equal(updated.getAccess(2,263).purchased,false,'old trigger definitions were upgraded');
  assert.equal(updated.getAccess(2,263).locked,true);
  db.close();
});

for (const role of ['author', 'contributor', 'moderator', 'squire']) {
test(`assigning the ${role} role revokes free unlocks and enables paid reading immediately`, () => {
  const { db, access } = fixture();
  try {
    const savedProgress = JSON.stringify({ playthroughs: [{ path: [1, 2] }] });
    const saveProgress = db.prepare('UPDATE user_books SET state_data = ? WHERE user_id = 2 AND book_id = 202');
    saveProgress.run(savedProgress);
    db.exec('INSERT INTO reading_unlocks (user_id, book_id, cost_gc) VALUES (2, 263, 4)');
    assert.equal(access.getAccess(2, 202).purchased, true);

    db.exec(`UPDATE users SET is_${role} = 1 WHERE id = 2`);

    const gated = access.getAccess(2, 202);
    assert.equal(gated.locked, true);
    assert.equal(gated.cost, 4);
    assert.equal(access.getAccess(2, 263).purchased, true);
    assert.equal(access.getAccess(2, 999).locked, false);
    assert.equal(access.getAccess(1, 202).purchased, true);
    assert.equal(db.prepare('SELECT state_data FROM user_books WHERE user_id = 2 AND book_id = 202').pluck().get(), savedProgress);

    saveProgress.run(JSON.stringify({ playthroughs: [{ path: [1, 2, 3] }] }));
    access.setThreshold(0);
    assert.equal(access.getAccess(2, 202).purchased, false);
  } finally { db.close(); }
});
}

test('a run started during free reading retains its permanent unlock after the run is removed',()=>{
  const {db,access}=fixture();
  const before=db.prepare('SELECT coins_spent FROM users WHERE id=2').get();
  db.prepare('INSERT INTO user_books VALUES (2,263,?)').run(JSON.stringify({playthroughs:[{path:[]}]}));
  assert.equal(access.getAccess(2,263).purchased,false);
  db.prepare('UPDATE user_books SET state_data=? WHERE user_id=2 AND book_id=263').run(JSON.stringify({playthroughs:[{path:[1]}]}));
  assert.equal(access.getAccess(2,263).purchased,true);
  db.exec('DELETE FROM user_books WHERE user_id=2 AND book_id=263');
  access.setThreshold(2);
  assert.equal(access.getAccess(2,263).locked,false);
  assert.deepEqual(db.prepare('SELECT coins_spent FROM users WHERE id=2').get(),before);
  db.close();
});
