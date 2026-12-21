'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Database = require('better-sqlite3');

for (const kind of ['book', 'series']) {
  test(`${kind} library removal sends party membership SSE only for committed removals`, async () => {
    const events = [], responses = [];
    let cascade, options, userId = 1;
    const db = {
      getBookIdentifiers: () => ({ is_public: 1 }),
      getSeriesById: () => ({ created_by: 2 }),
      deleteBook: (_userId, _id, requestedCascade, suppliedOptions) => {
        cascade = requestedCascade; options = suppliedOptions;
        options.onPartyChanged(7); return true;
      },
      removeSeriesFromLibrary: (_userId, _id, suppliedOptions) => {
        cascade = true; options = suppliedOptions; options.onPartyChanged(7);
      },
      removeSeriesEntryOnly: () => { cascade = false; },
    };
    const context = vm.createContext({ module: { exports: {} }, URL, require: name => {
      if (name === '../db') return db;
      if (name === '../request-helpers') return {
        authenticate: async () => userId,
        send: (_res, status) => responses.push(status),
      };
      if (name === '../sse') return {
        ssePush: (id, excluded, payload) => events.push([id, excluded, payload.type]),
        publicCatalogPush() {}, feedPush() {},
      };
      return {};
    } });
    vm.runInContext(fs.readFileSync(require.resolve('../server/routes/books'), 'utf8'), context);
    const handler = context.module.exports[kind === 'book' ? 'handleDeleteBook' : 'handleDeleteSeries'];
    await handler({ url: '/api/' + kind + '/11' }, {}, 11);
    assert.equal(cascade, true);
    assert.deepEqual(events, [[7, 1, 'party_changed']]);
    assert.deepEqual(responses, [200]);
    if (kind === 'series') {
      await handler({ url: '/api/series/11?cascade=0' }, {}, 11);
      assert.equal(cascade, false);
      assert.equal(events.length, 1, 'keeping books does not alter party membership');
    }
    userId = null;
    await handler({ url: '/api/' + kind + '/11' }, {}, 11);
    assert.equal(events.length, 1, 'unauthenticated requests cannot alter parties');
  });
}

test('a player who removes a shared book can be invited back to the same party', () => {
  const db = new Database(':memory:');
  try {
    db.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY);
      CREATE TABLE books (id INTEGER PRIMARY KEY, name TEXT, total_sections INTEGER, parent_book_id INTEGER, series_id INTEGER, created_by INTEGER);
      CREATE TABLE book_parties (id INTEGER PRIMARY KEY, book_id INTEGER NOT NULL);
      CREATE TABLE user_books (id INTEGER PRIMARY KEY, user_id INTEGER, book_id INTEGER, party_id INTEGER, state_data TEXT, UNIQUE(user_id, book_id));
      CREATE TABLE party_invites (id INTEGER PRIMARY KEY, party_id INTEGER, inviter_id INTEGER, invitee_id INTEGER,
        status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')), responded_at INTEGER,
        UNIQUE(party_id, invitee_id));
      INSERT INTO users VALUES (1), (2), (3);
      INSERT INTO books VALUES (11, 'Test book', 50, NULL, NULL, 1);
      INSERT INTO book_parties VALUES (7, 11);
      INSERT INTO user_books (user_id, book_id, party_id, state_data) VALUES
        (1, 11, 7, '{"graph":{"1":{}}}'), (2, 11, 7, '{"graph":{"1":{}}}');
    `);
    const context = vm.createContext({ module: { exports: {} }, require: name => {
      if (name === './connection') return { db };
      if (name === './xp') return { awardXp() {}, processStateXp() {} };
      throw new Error(name);
    } });
    vm.runInContext(fs.readFileSync(require.resolve('../server/db/parties'), 'utf8'), context);
    const { inviteToParty, acceptPartyInvite, leaveParty, declinePartyInvite } = context.module.exports;
    const first = inviteToParty(7, 1, 3);
    assert.equal(first.ok, true);
    assert.equal(acceptPartyInvite(first.inviteId, 3, { skipXp: true }).ok, true);
    assert.equal(inviteToParty(7, 2, 3).error, 'already_member');

    assert.equal(leaveParty(3, 11).ok, true);
    db.prepare('DELETE FROM user_books WHERE user_id = ? AND book_id = ?').run(3, 11);
    db.prepare('UPDATE party_invites SET created_at = 1 WHERE id = ?').run(first.inviteId);
    const invitation = inviteToParty(7, 2, 3);
    assert.equal(invitation.ok, true);
    assert.equal(invitation.inviteId, first.inviteId);
    const pending = db.prepare('SELECT * FROM party_invites WHERE id = ?').get(invitation.inviteId);
    assert.equal(pending.inviter_id, 2);
    assert.equal(pending.status, 'pending');
    assert.equal(pending.responded_at, null);
    assert.ok(pending.created_at > 1);
    assert.equal(inviteToParty(7, 1, 3).error, 'already_invited');
    assert.deepEqual(db.prepare('SELECT * FROM party_invites WHERE id = ?').get(invitation.inviteId), pending);

    assert.equal(declinePartyInvite(invitation.inviteId, 3).ok, true);
    assert.equal(inviteToParty(7, 1, 3).ok, true);
    assert.equal(acceptPartyInvite(invitation.inviteId, 3, { skipXp: true }).ok, true);
    assert.deepEqual(db.prepare('SELECT party_id, state_data FROM user_books WHERE user_id = ?').get(3),
      { party_id: 7, state_data: '{"graph":{"1":{}}}' });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM party_invites').get().n, 1);
  } finally {
    db.close();
  }
});

test('party mutations notify the feed and affected libraries after success', async () => {
  const pushed = [];
  let userId = 1;
  let inviteExists = true;
  const context = vm.createContext({ module: { exports: {} }, require(name) {
    if (name === '../db') return {
      createParty: (_bookId, _userId, options) => options?.validateOnly ? { ok: true } : { ok: true, partyId: 7 },
      getUserByUsername: () => ({ id: 2 }),
      inviteToParty: () => ({ ok: true }),
      acceptPartyInvite: () => inviteExists ? { ok: true, partyId: 7, notifyUserIds: [2, 1] } : { error: 'invite_not_found' },
      leaveParty: () => ({ ok: true, partyId: 7, notifyUserIds: [2, 1], cancelledInviteeIds: [3] }),
    };
    if (name === '../request-helpers') return {
      authenticate: async () => userId,
      readBody: async () => ({ usernames: ['Invitee'] }),
      isRequestImpersonating: () => false,
      send: (_res, status) => pushed.push(['response', status]),
    };
    if (name === '../sse') return {
      userBadgePush: (id, payload) => pushed.push([payload?.type ?? 'badge', id]),
      ssePush: (id, exclude, payload) => pushed.push([payload.type, id, exclude]),
      feedPush: payload => pushed.push([payload.type, payload.entity]),
    };
    return {};
  } });
  vm.runInContext(fs.readFileSync(require.resolve('../server/routes/books'), 'utf8'), context);
  const { handleCreateParty, handleAcceptPartyInvite, handleLeaveParty } = context.module.exports;
  await handleCreateParty({}, {}, 11);
  assert.deepEqual(pushed.splice(0), [
    ['badge', 2], ['response', 200], ['library_changed', 1], ['feed_changed', 'party'],
  ]);
  userId = 2;
  await handleAcceptPartyInvite({}, {}, 8);
  assert.deepEqual(pushed.splice(0), [
    ['response', 200], ['library_changed', 2], ['badge', 2], ['library_changed', 1], ['badge', 1],
    ['party_changed', 7, 2], ['feed_changed', 'party'],
  ]);
  inviteExists = false;
  await handleAcceptPartyInvite({}, {}, 8);
  assert.deepEqual(pushed.splice(0), [['response', 404]]);
  await handleLeaveParty({}, {}, 11);
  assert.deepEqual(pushed, [
    ['response', 200], ['party_changed', 7, 2], ['library_changed', 2], ['library_changed', 1],
    ['badge', 3], ['feed_changed', 'party'],
  ]);
});
