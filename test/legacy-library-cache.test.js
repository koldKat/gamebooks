'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadCleanup(globals) {
  const context = vm.createContext(globals);
  vm.runInContext(fs.readFileSync(require.resolve('../public/js/books/legacy-cache.js'), 'utf8').replace(/^export /gm, ''), context);
  return context.retireLegacyLibraryCache;
}

test('startup frees only the obsolete catalog snapshots and demo flag', () => {
  const legacyKeys = ['books_list_v1', 'series_list_v1', 'stashes_list_v1'];
  const local = new Map([...legacyKeys.map(key => [key, 'cached catalog']), ['gamebook_auth_token', 'session'], ['vw_1414', '31']]);
  const session = new Map([['demoActive', '1'], ['other', 'preserve']]);
  const retire = loadCleanup({
    localStorage: { removeItem: key => local.delete(key) },
    sessionStorage: { removeItem: key => session.delete(key) },
  });
  retire();
  retire();
  assert.deepEqual([...local], [['gamebook_auth_token', 'session'], ['vw_1414', '31']]);
  assert.deepEqual([...session], [['other', 'preserve']]);
});

test('unavailable storage never blocks startup', () => {
  assert.doesNotThrow(loadCleanup({}));
});
