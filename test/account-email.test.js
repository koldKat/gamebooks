'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Database = require('better-sqlite3');
const identity = require('../server/db/email-identity');
const coverPrefs = require('../server/db/cover-language-preference');

function fixture(t) {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT UNIQUE,
    password_hash TEXT, salt TEXT, email TEXT, join_template_id INTEGER,
    ui_prefs TEXT, active_country TEXT, last_country TEXT,
    is_protected INTEGER DEFAULT 0, failed_login_attempts INTEGER DEFAULT 0, locked_until INTEGER);
    CREATE TABLE admin_settings(key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE join_templates(id INTEGER PRIMARY KEY, active INTEGER);
    INSERT INTO join_templates VALUES(1,1);`);
  identity.initializeEmailIdentity(db);
  const context = vm.createContext({module: {exports: {}}, Buffer, process,
    require(name) {
      if (name === './connection') return {db};
      if (name === '../tester-accounts') return require('../server/tester-accounts');
      if (name === './bookkeeping') return {};
      if (name === './email-identity') return identity;
      if (name === './cover-language-preference') return coverPrefs;
      return require(name);
    }});
  vm.runInContext(fs.readFileSync(require.resolve('../server/db/auth'), 'utf8'), context);
  return {db, auth: context.module.exports};
}

test('protected and ordinary accounts both lock after five failed logins and can be unlocked', async t => {
  const {db, auth} = fixture(t);
  for (const protectedAccount of [0, 1]) {
    const username = `LockTest${protectedAccount}`;
    const user = await auth.createUser(username, 'correct password', null);
    db.prepare('UPDATE users SET is_protected = ? WHERE id = ?').run(protectedAccount, user.id);
    for (let i = 0; i < 4; i++) assert.equal(await auth.verifyUser(username, 'wrong password'), null);
    assert.equal((await auth.verifyUser(username, 'wrong password')).justLocked, true);
    assert.equal((await auth.verifyUser(username, 'correct password')).locked, true);
    db.prepare('UPDATE users SET locked_until = NULL, failed_login_attempts = 0 WHERE id = ?').run(user.id);
    assert.equal((await auth.verifyUser(username, 'correct password')).id, user.id);
    db.prepare('UPDATE users SET locked_until = ?, failed_login_attempts = 5 WHERE id = ?').run(Math.floor(Date.now()/1000)-1, user.id);
    assert.equal(await auth.verifyUser(username, 'wrong password'), null);
    assert.equal(db.prepare('SELECT failed_login_attempts FROM users WHERE id = ?').get(user.id).failed_login_attempts, 1);
  }
});

test('registration normalizes emails and rejects duplicates without creating an account', async t => {
  const {db,auth} = fixture(t);
  await auth.createUser('First', 'test password', '  Reader@Example.com  ');
  assert.equal(auth.getUserEmail(1), 'reader@example.com');
  await assert.rejects(auth.createUser('Second', 'test password', 'READER@example.com'), /email address is already in use/);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n, 1);
  await assert.rejects(auth.createUser('First', 'test password', 'another@example.com'), /Username already taken/);
  await auth.createUser('Different', 'test password', 'different@example.com');
});

test('database constraint protects concurrent registrations and direct email updates', async t => {
  const {db,auth} = fixture(t);
  const results = await Promise.allSettled([
    auth.createUser('RacerOne', 'test password', 'race@example.com'),
    auth.createUser('RacerTwo', 'test password', ' RACE@example.com '),
  ]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.match(results.find(r => r.status === 'rejected').reason.message, /email address is already in use/);
  assert.throws(() => db.prepare('INSERT INTO users(username,email) VALUES(?,?)')
    .run('Direct', ' RACE@EXAMPLE.COM '), identity.isDuplicateEmail);
  await auth.createUser('Other', 'test password', 'other@example.com');
  assert.throws(() => db.prepare("UPDATE users SET email='race@example.com' WHERE username='Other'" )
    .run(), identity.isDuplicateEmail);
});

test('email changes retain ownership, reject other owners and allow clearing', async t => {
  const {db,auth} = fixture(t);
  await auth.createUser('Owner', 'test password', 'owner@example.com');
  await auth.createUser('Other', 'test password', 'other@example.com');
  assert.equal(auth.setUserEmail(1, ' OWNER@example.com ').ok, true);
  assert.equal(auth.setUserEmail(2, 'Owner@example.com').error, 'email_taken');
  assert.equal(auth.getUserEmail(2), 'other@example.com');
  assert.equal(auth.setUserEmail(1, null).ok, true);
  assert.equal(auth.setUserEmail(2, 'owner@example.com').ok, true);
  db.prepare("UPDATE users SET email=' Legacy@Example.com ' WHERE id=1").run();
  assert.equal(auth.setUserEmail(2, 'legacy@example.com').error, 'email_taken');
});

test('multiple accounts without email remain supported', async t => {
  const {db,auth} = fixture(t);
  for (const [i,email] of [null, '', '   ', undefined].entries()) await auth.createUser('NoEmail'+i, 'test password', email);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users WHERE email IS NULL').get().n, 4);
});

test('index migration is idempotent and preserves account records', t => {
  const {db} = fixture(t);
  db.prepare('INSERT INTO users(username,email) VALUES(?,?)').run('Legacy', ' Legacy@Example.com ');
  const before = db.prepare('SELECT * FROM users').all();
  identity.initializeEmailIdentity(db);
  assert.deepEqual(db.prepare('SELECT * FROM users').all(), before);
});

test('cover languages default from the account country and preserve explicit choices', async t => {
  const { db, auth } = fixture(t);
  const foreign = await auth.createUser('Visitor', 'test password', null, { country: 'DE' });
  const local = await auth.createUser('Local', 'test password', null, { country: 'bg' });
  const unknown = await auth.createUser('Unknown', 'test password', null);
  const languages = user => Array.from(auth.getUserPrefs(user.id).coverDisplayLanguages);
  assert.deepEqual(languages(foreign), ['en', 'de']);
  assert.deepEqual(languages(local), ['en', 'bg']);
  assert.deepEqual(languages(unknown), ['en']);
  db.prepare('UPDATE users SET active_country = ? WHERE id = ?').run('IE', unknown.id);
  assert.deepEqual(languages(unknown), ['en', 'ga']);
  db.prepare('UPDATE users SET active_country = ? WHERE id = ?').run('FI', unknown.id);
  assert.deepEqual(languages(unknown), ['en', 'fi']);
  db.prepare('UPDATE users SET active_country = ? WHERE id = ?').run('KR', unknown.id);
  assert.deepEqual(languages(unknown), ['en', 'ko']);
  auth.setUserPrefs(unknown.id, { coverDisplayLanguages: ['ja', 'ko'] });
  assert.deepEqual(languages(unknown), ['ja', 'ko']);
  auth.setUserPrefs(unknown.id, { coverDisplayLanguages: ['fi'] });
  assert.deepEqual(languages(unknown), ['fi']);
  auth.setUserPrefs(unknown.id, { coverDisplayLanguages: ['ga'] });
  assert.deepEqual(languages(unknown), ['ga']);
  assert.equal(auth.getUserPrefs(unknown.id).companionView, 'grid');
  auth.setUserPrefs(unknown.id, { companionView: 'details' });
  assert.equal(auth.getUserPrefs(unknown.id).companionView, 'details');
  auth.setUserPrefs(foreign.id, { hideCyrillicCovers: '0', feedFilters: { news: false } });
  assert.equal(auth.getUserPrefs(foreign.id, { withDefaults: false }).coverDisplayLanguages, undefined);
  assert.equal(auth.getUserPrefs(foreign.id).hideCyrillicCovers, undefined);
  assert.equal(auth.getUserPrefs(foreign.id).feedFilters.news, false);
  db.prepare('UPDATE users SET active_country = ?, last_country = ? WHERE id = ?')
    .run('ZZ', 'PH', foreign.id);
  assert.deepEqual(languages(foreign), ['en', 'fil']);
  auth.setUserPrefs(foreign.id, { coverDisplayLanguages: ['fr', 'fr', 'invalid'] });
  assert.deepEqual(languages(foreign), ['fr']);
  assert.deepEqual(Array.from(auth.getUserPrefs(foreign.id).coverDisplayLanguageDefaults), ['en', 'fil']);
  assert.equal(auth.getUserPrefs(foreign.id, { withDefaults: false }).coverDisplayLanguageDefaults, undefined);
  auth.setUserPrefs(foreign.id, { coverDisplayLanguages: [] });
  assert.deepEqual(languages(foreign), []);
  coverPrefs.backfillCoverLanguages(db);
  assert.deepEqual(languages(foreign), [], 'an explicit empty selection is retained');
  assert.deepEqual(Array.from(auth.getUserPrefs(local.id, { withDefaults: false }).coverDisplayLanguages), ['bg', 'en']);
  auth.setUserPrefs(local.id, { coverDisplayLanguages: ['fr'], feedFilters: { news: false } });
  coverPrefs.backfillCoverLanguages(db);
  assert.equal(auth.getUserPrefs(local.id).feedFilters.news, false);
  assert.deepEqual(languages(local), ['fr']);
});
