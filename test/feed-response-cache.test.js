'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Database = require('better-sqlite3');
const { createFeedResponseCache } = require('../server/feed-response');
const { initializeAnnouncementUpdates } = require('../server/db/announcement-updates');

function fixture() {
  let time = 1_800_000_000_000, revision = 'feed-1', external = 1, builds = 0;
  let data = { entries: [{ type: 'book_created', completedAt: time }], pinned: { body: 'Pinned' } };
  const cache = createFeedResponseCache({
    now: () => time, version: () => revision, externalVersion: () => external,
    build: () => { builds++; return structuredClone(data); },
  });
  return { cache, builds: () => builds, advance: ms => { time += ms; },
    revision: v => { revision = v; }, external: () => { external++; },
    data: value => { data = value; }, time: () => time };
}

test('unchanged feed is shared across requests without changing its payload', () => {
  const f = fixture(), first = f.cache.get();
  for (let i = 0; i < 100; i++) assert.strictEqual(f.cache.get(), first);
  assert.equal(f.builds(), 1);
  assert.deepEqual(first.pinned, { body: 'Pinned' });
  f.revision('feed-2');
  assert.notStrictEqual(f.cache.get(), first);
  assert.equal(f.builds(), 2);
});

test('privacy/deletion invalidation and external database writes cannot reuse old entries', () => {
  const f = fixture();
  f.cache.get();
  f.data({ entries: [], pinned: null });
  f.cache.invalidate();
  assert.deepEqual(f.cache.get(), { entries: [], pinned: null });
  f.data({ entries: [{ type: 'announcement', body: 'Edited' }], pinned: null });
  f.external();
  assert.equal(f.cache.get().entries[0].body, 'Edited');
  assert.equal(f.builds(), 3);
});

test('publishing a staged book changes the feed polling version', t => {
  const books = new Database(':memory:');
  t.after(() => books.close());
  books.exec('CREATE TABLE books (is_public INTEGER, published_at INTEGER); INSERT INTO books VALUES (0, NULL)');
  const source = fs.readFileSync(require.resolve('../server/db/feed'), 'utf8');
  const getVersion = vm.runInNewContext(`
    let _squireRevision = 0;
    ${source.slice(source.indexOf('function getFeedVersion()'), source.indexOf('function setPublicProfile('))}
    getFeedVersion;
  `, {
    db: { prepare: sql => sql.includes('FROM books WHERE') ? books.prepare(sql) : { get: () => ({}) } },
  });
  const before = getVersion();
  books.exec('UPDATE books SET is_public = 1, published_at = 1800000000');
  assert.notEqual(getVersion(), before);
});

test('a version-only announcement correction invalidates the polling version', t => {
  const announcements = new Database(':memory:');
  t.after(() => announcements.close());
  announcements.exec(`CREATE TABLE announcements (id INTEGER PRIMARY KEY, title TEXT, body TEXT,
    is_draft INTEGER, pinned INTEGER, published_at INTEGER, updated_at INTEGER);
    INSERT INTO announcements VALUES (1, 'v. 1.5.19.2 released', 'Release notes', 0, 0, 1234, 2345000)`);
  initializeAnnouncementUpdates(announcements);
  const source = fs.readFileSync(require.resolve('../server/db/feed'), 'utf8');
  const getVersion = vm.runInNewContext(`
    let _squireRevision = 0;
    ${source.slice(source.indexOf('function getFeedVersion()'), source.indexOf('function setPublicProfile('))}
    getFeedVersion;
  `, {
    db: { prepare: sql => sql.includes('FROM announcements') ? announcements.prepare(sql) : { get: () => ({}) } },
  });
  const before = getVersion();
  announcements.prepare('UPDATE announcements SET title=? WHERE id=1').run('v. 1.5.20.2 released');
  assert.notEqual(getVersion(), before);
  assert.deepEqual(announcements.prepare('SELECT published_at,updated_at FROM announcements').get(),
    { published_at: 1234, updated_at: 2345000 });
});

test('time alone expires the cache and rolling-window entries', () => {
  const f = fixture();
  f.cache.get();
  f.advance(29_999); f.cache.get(); assert.equal(f.builds(), 1);
  f.advance(1); f.cache.get(); assert.equal(f.builds(), 2);
  f.data({ entries: [{ completedAt: f.time() - 30 * 86400_000 + 1000 }], pinned: null });
  f.cache.invalidate(); f.cache.get();
  f.advance(2000); f.cache.get(); assert.equal(f.builds(), 4);
});

test('a failed rebuild is retried rather than serving a stale success', () => {
  let fail = true;
  const cache = createFeedResponseCache({ version: () => 1, externalVersion: () => 1,
    build: () => { if (fail) throw new Error('database unavailable'); return { entries: [] }; } });
  assert.throws(() => cache.get(), /database unavailable/);
  fail = false;
  assert.deepEqual(cache.get(), { entries: [] });
});

test('feed and catalog SSE invalidate even with no connected clients', () => {
  let invalidated = 0;
  const context = { module: { exports: {} }, require(name) {
    if (name === './db') return { setXpFeedHook() {}, setAppXpHook() {} };
    if (name === './sse-transport') return { writeEvent() {} };
    if (name === './feed-response') return { invalidateFeedResponse() { invalidated++; } };
    throw new Error('Unexpected module: ' + name);
  } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../server/sse'), 'utf8'), context);
  context.module.exports.feedPush();
  context.module.exports.publicCatalogPush({ type: 'public_catalog_changed' });
  assert.equal(invalidated, 2);
});

test('unsharing a completed run invalidates the feed, ordinary navigation does not', async () => {
  const source = fs.readFileSync(require.resolve('../server/routes/books'), 'utf8');
  const start = source.indexOf('async function handleSaveState(');
  const end = source.indexOf('\nasync function ', start + 1);
  const old = { graph: { 1: { choices: [] } }, playthroughs: [
    { startedAt: 1000, completed: true, isPublic: true, path: [1] },
  ] };
  let next = structuredClone(old), pushes = 0;
  const save = vm.runInNewContext(source.slice(start, end) + '\nhandleSaveState', {
    reconcileRunEndings: require('../server/db/run-endings').reconcileRunEndings,
    authenticate: async () => 1, isRequestImpersonating: () => false,
    readBody: async () => next, send() {}, bookStreamPush() {},
    feedPush() { pushes++; }, db: {
      getBookState: () => old, saveBookState: () => true,
      getPartyForBook: () => null, getBookContainerFields: () => ({}), processStateXp() {},
    },
  });
  next.playthroughs[0].isPublic = false;
  await save({ headers: {} }, {}, 10);
  assert.equal(pushes, 1, 'privacy changes must discard the shared response immediately');
  next = structuredClone(old);
  next.playthroughs[0].path.push(2);
  await save({ headers: {} }, {}, 10);
  assert.equal(pushes, 1, 'ordinary node visits must not discard everyone\'s cached feed');
});
