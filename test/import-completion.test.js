const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const checks = ['paragraph_implosion_ck', 'paragraph_explosion_ck', 'section_glue_ck',
  'links_conservative_ck', 'graph_connectivity_ck', 'frontmatter_done',
  'enemy_roster_reported', 'prose_full_read', 'paragraph_structure_verified'];

function fixture() {
  let row = { created_by: 7, is_public: 1, has_live_reading: 1, has_sections: 1, is_container: 0, unimportable: 0,
    sim_applicable: 0, sim_registered: 0, has_battle_sim: 0, has_matter_record: 1,
    ...Object.fromEntries(checks.map(key => [key, 1])) };
  let queries = 0;
  let credits = 0;
  const events = [], libraryEvents = [], feedEvents = [], replies = [];
  const context = { module: { exports: {} }, require: name => {
    if (name === '../db/connection') return { db: { prepare: sql => {
      assert.match(sql, /^SELECT/); queries++;
      return { get: () => row };
    } } };
    if (name === '../request-helpers') return {
      requireLocalhost: req => req.local,
      send: (res, status, body) => replies.push({ status, body }),
    };
    if (name === '../sse') return {
      feedPush: event => feedEvents.push(JSON.parse(JSON.stringify(event))),
      publicCatalogPush: event => events.push(JSON.parse(JSON.stringify(event))),
      userBadgePush: (id, event) => libraryEvents.push([id, event.type]),
    };
    if (name === '../impersonation-context') return { isImpersonatingContext: () => false };
    if (name === '../db/book-contribution-xp') return {
      creditPublishedBook: () => ({ granted: credits++ ? [] : ['add_book'], unavailable: [], xpDelta: 0, jobXpDelta: 1 }),
    };
    throw Error(name);
  } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../server/routes/import-completion'), 'utf8'), context);
  return { call: (local = true) => context.module.exports.handleImportComplete({ local }, {}, 1073),
    credit: (local = true) => context.module.exports.handleBookContributionCredit({ local }, {}, 1073),
    matter: (local = true) => context.module.exports.handleReadingMatterUpdated({ local }, {}, 1073),
    set: value => { row = value; }, current: () => row, events, libraryEvents, feedEvents, replies, queries: () => queries };
}

test('staff contribution credit refreshes the creator rewards when events were added', () => {
  const f = fixture();
  f.credit(false);
  assert.equal(f.queries(), 0);
  f.credit();
  f.credit();
  assert.deepEqual(f.libraryEvents, [[7, 'badge_state_changed']]);
  assert.deepEqual(Array.from(f.replies[0].body.granted), ['add_book']);
  assert.deepEqual(Array.from(f.replies[1].body.granted), []);
});

test('import completion automatically records contribution credit for the public owner edition', () => {
  const f = fixture();
  f.set({ ...f.current(), contribution_owner: 1, published_at: 1700000000 });
  f.call();
  assert.equal(f.replies[0].status, 200);
  assert.deepEqual(Array.from(f.replies[0].body.credit.granted), ['add_book']);
  assert.deepEqual(f.libraryEvents, [[7, 'badge_state_changed'], [7, 'library_changed']]);
});

test('completed public imports notify the creator’s library, public catalog and activity feed', () => {
  const f = fixture(); f.call();
  assert.equal(f.replies[0].status, 200);
  assert.deepEqual(f.events, [{ type: 'public_catalog_changed', entity: 'book', id: 1073, action: 'import_complete' }]);
  assert.deepEqual(f.libraryEvents, [[7, 'library_changed']]);
  assert.deepEqual(f.feedEvents, [{ type: 'feed_changed', entity: 'book', id: 1073, action: 'import_complete' }]);
  assert.equal(f.queries(), 1);
});

test('completed private imports refresh the creator’s library without notifying the activity feed', () => {
  const f = fixture();
  f.set({ ...f.current(), is_public: 0 });
  f.call();
  assert.equal(f.replies[0].status, 200);
  assert.deepEqual(f.libraryEvents, [[7, 'library_changed']]);
  assert.deepEqual(f.feedEvents, []);
});

test('unfinished imports and simulator registration never trigger a refresh', () => {
  for (const field of [...checks, 'has_live_reading', 'has_sections']) {
    const f = fixture(); f.set({ ...f.current(), [field]: 0 }); f.call();
    assert.equal(f.replies[0].status, 409, field); assert.equal(f.events.length, 0);
    assert.deepEqual(f.libraryEvents, []);
    assert.deepEqual(f.feedEvents, []);
  }
  for (const changes of [{ unimportable: 1 }, { is_container: 1 }, { sim_applicable: null }, { sim_applicable: 1 }]) {
    const f = fixture(); f.set({ ...f.current(), ...changes }); f.call();
    assert.equal(f.replies[0].status, 409); assert.equal(f.events.length, 0);
  }
  const f = fixture(); f.set({ ...f.current(), sim_applicable: 1, sim_registered: 1, has_battle_sim: 1 }); f.call();
  assert.equal(f.replies[0].status, 200); assert.equal(f.events.length, 1);
});

test('missing books and nonlocal requests never broadcast', () => {
  const f = fixture(); f.call(false); assert.equal(f.queries(), 0); assert.equal(f.events.length, 0);
  f.set(null); f.call(); assert.equal(f.replies[0].status, 404); assert.equal(f.events.length, 0);
});

test('completion notifier refuses unfinished audits before contacting the server', async () => {
  const { notifyImportComplete } = require('../server/notify-import-complete');
  await assert.rejects(notifyImportComplete(1074, 'book-1074.md'), /completed _fixed/);
  await assert.rejects(notifyImportComplete(0, 'book-0_fixed.md'), /book ID/);
});

test('matter corrections notify readers without completing legacy story checks', () => {
  const f = fixture();
  f.set({ ...f.current(), enemy_roster_reported: 0, prose_full_read: 0, intro_text: '<p>Restored preface</p>' });
  f.matter();
  assert.equal(f.replies[0].status, 200);
  assert.deepEqual(f.events, [{ type: 'public_catalog_changed', entity: 'book', id: 1073, action: 'matter_updated' }]);
  assert.equal(f.current().enemy_roster_reported, 0);
  assert.equal(f.current().prose_full_read, 0);
  f.call();
  assert.equal(f.replies[1].status, 409);
  assert.equal(f.queries(), 2);
});

test('matter notifications require a local request and an existing prepared reader', () => {
  const f = fixture(); f.matter(false);
  assert.equal(f.queries(), 0);
  f.set(null); f.matter();
  assert.equal(f.replies[0].status, 404);
  for (const changes of [{ has_live_reading: 0 }, { has_sections: 0 }, { is_container: 1 },
    { frontmatter_done: 0 }]) {
    const g = fixture(); g.set({ ...g.current(), intro_text: '<p>Preface</p>', ...changes }); g.matter();
    assert.equal(g.replies[0].status, 409);
    assert.equal(g.events.length, 0);
  }
});

test('reviewed readers can notify removal of redundant matter or absence of separate matter', () => {
  for (const blank of ['',null]) for (const has_matter_record of [0,1]) {
    const f=fixture();f.set({...f.current(),intro_text:blank,rules_text:blank,has_matter_record});f.matter();
    assert.equal(f.replies[0].status,200);
    assert.deepEqual(f.events,[{type:'public_catalog_changed',entity:'book',id:1073,action:'matter_updated'}]);
    assert.equal(f.queries(),1);
  }
});
