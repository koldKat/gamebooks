'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const routes = fs.readFileSync(require.resolve('../server/routes/books'), 'utf8');

test('series creation and stash moves notify the signed-in library after saving', async () => {
  const calls = [];
  let canUpdateStash = true;
  const implementations = {
    '../db': {
      createSeries() {
        calls.push('save series');
        return { id: 21, name: 'New series', existed: false };
      },
      awardXp() {},
      updateStash() {
        calls.push('save stash');
        return { ok: canUpdateStash, error: 'not found' };
      },
    },
    '../request-helpers': {
      authenticate: async () => 7,
      readBody: async req => req.body,
      send: (_res, status) => calls.push(status),
    },
    '../sse': {
      userBadgePush: (id, event) => calls.push([id, event.type]),
      publicCatalogPush: event => calls.push([event.entity, event.id, event.action]),
      feedPush() {},
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(routes, { module, require: name => implementations[name] || {} });

  await module.exports.handleCreateSeries({ body: { name: 'New series', is_public: true } }, {});
  assert.deepEqual(calls.splice(0), ['save series', 200, [7, 'library_changed'], ['series', 21, 'create']]);

  await module.exports.handleUpdateStash({ body: { name: 'Books', book_ids: [4] } }, {}, 18);
  assert.deepEqual(calls.splice(0), ['save stash', 200, [7, 'library_changed']]);

  canUpdateStash = false;
  await module.exports.handleUpdateStash({ body: { name: 'Books' } }, {}, 18);
  assert.deepEqual(calls, ['save stash', 404]);
});

test('publishing an offline-created book or series refreshes the creator’s library', async () => {
  const calls = [];
  const book = { id: 25, name: 'New book', created_by: 7, is_public: 0,
    series_id: 21, series_number: '1', parent_book_id: null, book_order: null };
  const series = { id: 21, name: 'New series', created_by: 7, is_public: 0 };
  const implementations = {
    '../db': {
      getUserByUsername: () => ({ id: 1 }),
      isUserAdmin: () => true,
      getBookById: () => book,
      getBookNumberingMinimum: () => 10,
      getBookIdentifiers: () => ({}),
      getBookContainerFields: () => book,
      getSeriesById: () => series,
      getAllSeries: () => [series],
      updateBook() { calls.push('save book'); return true; },
      updateSeries() { calls.push('save series'); return true; },
      _pruneRedundantAnthologyMembership() {},
      awardXp() {},
    },
    '../request-helpers': {
      authenticate: async () => 1,
      authenticateOptional: () => null,
      isLocalhost: req => req.local,
      readBody: async req => req.body,
      send: (_res, status) => calls.push(status),
    },
    '../sse': {
      userBadgePush: (id, event) => calls.push([id, event.type]),
      publicCatalogPush: event => calls.push([event.entity, event.id, event.action]),
      feedPush() {},
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(routes, { module, require: name => implementations[name] || {} });

  await module.exports.handleUpdateSeries({ body: { name: series.name, is_public: true } }, {}, series.id);
  assert.deepEqual(calls.splice(0), ['save series', 200, [7, 'library_changed'], ['series', 21, 'update']]);

  await module.exports.handleUpdateBook({ local: true,
    body: { name: book.name, total_sections: 10, is_public: true } }, {}, book.id);
  assert.deepEqual(calls, ['save book', 200, [7, 'library_changed'], ['book', 25, 'update']]);
});
