import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../../public/mobile/js/app.js', import.meta.url), 'utf8');

function setup(fetchOverride) {
  let ready = 0, failed = 0, renderCalls = 0, resolveReader, rejectReader;
  const pending = new Promise((resolve, reject) => { resolveReader = resolve; rejectReader = reject; });
  const mount = { innerHTML: '' };
  const context = vm.createContext({
    window: { innerHeight: 800, location: {}, addEventListener() {}, appStartup: {
      ready: () => ready++, fail: () => failed++,
    } },
    document: { documentElement: { style: { setProperty() {} } },
      getElementById: id => id === 'screen' ? mount : { addEventListener() {} } },
    location: { search: '?book=1' }, URLSearchParams,
    getToken: () => 'account',
    apiFetch: fetchOverride || (async path => ({ ok: true, json: async () => path === '/api/profile' ? {} : [{ id: 1, hasLiveReading: true }] })),
    renderReader: () => { renderCalls++; return pending; }, renderLogin() {},
    setCurrentUserLevel() {}, setBonusUndos() {}, setBonusFastTravels() {},
    initMainAppReturn() {}, returnToMainApp() {}, initTrackerDisplay() {}, retireLegacyLibraryCache() {},
    applyTrackerDisplayPreference() {}, applyFloatiesPreference() {},
    setInterval: () => 1, clearInterval() {}, t: key => key,
    console: { error() {} },
  });
  vm.runInContext(source.replace(/^import .*;$/gm, ''), context);
  return { resolveReader, rejectReader, mount,
    get ready() { return ready; }, get failed() { return failed; },
    get renderCalls() { return renderCalls; } };
}

test('mobile startup stays recoverable until asynchronous reader initialization finishes', async () => {
  const s = setup();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s.renderCalls, 1);
  assert.equal(s.ready, 0);
  s.resolveReader();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s.ready, 1);
  assert.equal(s.failed, 0);
});

test('mobile reader initialization failure is caught and offers recovery', async () => {
  const s = setup();
  await new Promise(resolve => setImmediate(resolve));
  s.rejectReader(new Error('Reader failed'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s.ready, 0);
  assert.equal(s.failed, 1);
  assert.match(s.mount.innerHTML, /m-load-back/);
});

test('mobile profile and library failures enter startup recovery instead of displaying no book', async () => {
  for (const failedPath of ['/api/profile', '/api/books']) {
    for (const networkFailure of [false, true]) {
      const s = setup(async path => {
        if (path === failedPath) {
          if (networkFailure) throw Error('Offline');
          return { ok: false, status: 503 };
        }
        return { ok: true, json: async () => ({}) };
      });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(s.failed, 1);
      assert.equal(s.ready, 0);
      assert.equal(s.renderCalls, 0);
      assert.match(s.mount.innerHTML, /auth.network_error/);
    }
  }
});

test('mobile startup never sends a play-online-only edition to the in-app reader', async () => {
  const s = setup(async path => ({ ok: true, json: async () => path === '/api/profile' ? {} :
    [{ id: 1, name: 'Online', hasLiveReading: true, externalOnly: true }] }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s.renderCalls, 0);
  assert.match(s.mount.innerHTML, /mobile.no_reading/);
});

test('mobile missing books finish startup normally without triggering recovery', async () => {
  const s = setup(async path => ({ ok: true, json: async () => path === '/api/profile' ? {} : [] }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s.failed, 0);
  assert.equal(s.ready, 1);
  assert.equal(s.renderCalls, 0);
  assert.match(s.mount.innerHTML, /mobile.open_from_my_books/);
});

test('mobile auth errors do not trigger automatic startup reloads', async () => {
  const s = setup(async () => ({ ok: false, status: 401 }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s.failed, 0);
  assert.equal(s.renderCalls, 0);
});
