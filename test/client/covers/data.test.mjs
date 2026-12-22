import { test } from 'node:test';
import assert from 'node:assert/strict';

test('catalog refresh preserves pause, queued-request, auth, and fingerprint behavior', async () => {
  const saved = Object.fromEntries(['window', 'localStorage', 'document', 'fetch', 'setInterval', 'clearInterval'].map(key => [key, globalThis[key]]));
  let token = 'token';
  globalThis.localStorage = { getItem: key => key === 'gamebook_auth_token' ? token : null };
  globalThis.window = { dispatchEvent() {}, innerWidth: 1280, matchMedia: () => ({ matches: false }) };
  const classes = new Set();
  const panel = { style: {}, classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) }, removeEventListener() {} };
  const wrapper = { style: { display: 'none' } }, grid = { innerHTML: '' };
  const elements = { 'covers-panel': panel, 'covers-grid': grid, 'landing-wrapper': wrapper, 'main-screen': { style: { display: 'none' } }, 'books-screen': { style: {} }, 'covers-toggle': panel };
  globalThis.document = { getElementById: id => elements[id] || null, documentElement: { style: { setProperty() {} } } };
  globalThis.setInterval = () => 1;
  globalThis.clearInterval = () => {};
  const calls = [];
  globalThis.fetch = (url, options) => new Promise(resolve => calls.push({ url, options, resolve }));
  const emptyLabels = { bookIds: [], seriesIds: [], coverUrls: [] };
  const respond = (call, payload = [], status = 200, defaultLanguages = 'en') => {
    const headers = call.url.endsWith('/covers?view=shelf') ? { 'X-Default-Cover-Languages': defaultLanguages } : {};
    call.resolve(new Response(JSON.stringify(call.url.endsWith('/nsfw') ? emptyLabels : payload), { status, headers }));
  };
  try {
    const { loadCovers, pauseCoversAutoRefresh, resumeCoversAutoRefresh, _coversFingerprint, _isLandingBooksViewVisible } = await import('../../../public/js/covers/data.js');
    wrapper.style.display = '';
    for (const id of ['add-book-overlay', 'add-comp-overlay']) {
      let active = true;
      elements[id] = { dataset: { createBusy: 'true' }, classList: { contains: () => active } };
      assert.equal(_isLandingBooksViewVisible(), false, 'live refresh waits during creation');
      active = false;
      assert.equal(_isLandingBooksViewVisible(), true, 'final refresh runs after closing');
      delete elements[id];
    }
    wrapper.style.display = 'none';
    const rows = [{ id: 1, name: 'Alpha', coverUrl: '/a.jpg', libraryCount: 1 }, { id: 2, name: 'Beta' }];
    const fingerprint = _coversFingerprint(rows, rows, []);
    assert.equal(fingerprint, _coversFingerprint([...rows].reverse(), rows.map(r => ({ ...r, libraryCount: 100 })), []));
    assert.notEqual(fingerprint, _coversFingerprint(rows.map(r => ({ ...r, coverUrl: '/new.jpg' })), rows, []));
    for (const changes of [{ authors: 'New author' }, { childNames: ['New child'] }, { hasBattleSim: true }, { hasLiveReading: true }, { totalSections: 50 }, { seriesName: 'New series' }]) {
      assert.notEqual(fingerprint, _coversFingerprint(rows, [{ ...rows[0], ...changes }, rows[1]], []));
    }
    assert.notEqual(_coversFingerprint([], [], [{ id: 1, name: 'Series' }]), _coversFingerprint([], [], [{ id: 1, name: 'Series', is_open_world: true }]));
    pauseCoversAutoRefresh();
    await loadCovers();
    assert.equal(calls.length, 0);
    resumeCoversAutoRefresh();
    const first = loadCovers();
    assert.equal(calls.length, 4);
    assert.ok(calls.some(c => c.url === '/api/public/nsfw'));
    assert.equal(calls.find(c => c.url === '/api/public/books?view=shelf').options.headers.Authorization, 'Bearer token');
    assert.ok(calls.every(c => c.options.cache === 'no-store'));
    await loadCovers({ force: false });
    await loadCovers({ force: true });
    assert.equal(calls.length, 4, 'concurrent triggers do not start parallel catalog fetches');
    for (const call of calls.slice(0, 4)) respond(call);
    await first;
    assert.equal(calls.length, 8, 'all concurrent triggers drain as one follow-up refresh');
    for (const call of calls.slice(4)) respond(call);
    await new Promise(resolve => setImmediate(resolve));
    const { coversState } = await import('../../../public/js/covers/state.js');
    coversState._coversKindMode = 'favorites';
    const refresh = async (books, covers = [], status = 200, defaultLanguages = 'en') => {
      const start = calls.length;
      const pending = loadCovers();
      for (const call of calls.slice(start)) {
        const payload = call.url.endsWith('/books?view=shelf') ? books : call.url.endsWith('/covers?view=shelf') ? covers : [];
        respond(call, payload, status, defaultLanguages);
      }
      await pending;
    };
    wrapper.style.display = '';
    await refresh([{ id: 1, name: 'Alpha', authors: 'Original' }]);
    assert.equal(coversState._allBooks[0].authors, 'Original');
    wrapper.style.display = 'none';
    await refresh([{ id: 1, name: 'Alpha', authors: 'Changed while hidden' }]);
    assert.equal(coversState._allBooks[0].authors, 'Original');
    wrapper.style.display = '';
    await refresh([{ id: 1, name: 'Alpha', authors: 'Changed while hidden' }]);
    assert.equal(coversState._allBooks[0].authors, 'Changed while hidden', 'hidden fetch does not mark unapplied data current');
    const preferenceKeys = ['_coversSortMode', '_coversKindMode', '_coversBattleSimOnly',
      '_coversLiveReadingOnly', '_coversOpenWorldOnly', '_coversNotMineOnly'];
    Object.assign(coversState, { _coversSortMode: 'za', _coversKindMode: 'favorites',
      _coversBattleSimOnly: true, _coversLiveReadingOnly: true,
      _coversOpenWorldOnly: true, _coversNotMineOnly: true });
    const preferences = preferenceKeys.map(key => coversState[key]);
    await refresh([{ id: 1, name: 'Alpha', authors: 'Changed while hidden', hasLiveReading: true }]);
    assert.equal(coversState._allBooks[0].hasLiveReading, true);
    assert.deepEqual(preferenceKeys.map(key => coversState[key]), preferences,
      'import availability refresh preserves every selected catalog filter and sort order');
    await refresh([{ id: 1, name: 'Alpha' }], [{ id: 1, name: 'Alpha', coverUrl: '/a.jpg' }]);
    await refresh([], [], 502);
    assert.equal(coversState._allBooks.length, 1, 'failed refresh preserves successful catalog');
    assert.ok(classes.has('active'));
    grid.innerHTML = 'stale thumbnails';
    await refresh([]);
    assert.deepEqual(coversState._allCovers, [], 'empty catalog removes the old rotation pool');
    assert.equal(grid.innerHTML, '');
    const pausedStart = calls.length;
    const pausedRequest = loadCovers();
    pauseCoversAutoRefresh();
    for (const call of calls.slice(pausedStart)) respond(call, call.url.endsWith('/books?view=shelf') ? [{ id: 2, name: 'Transient upload state' }] : []);
    await pausedRequest;
    assert.deepEqual(coversState._allBooks, [], 'pausing also prevents an already-running request from rendering');
    resumeCoversAutoRefresh();
    const switchStart = calls.length;
    const oldAccountRequest = loadCovers();
    token = 'new-token';
    for (const call of calls.slice(switchStart)) respond(call, call.url.endsWith('/books?view=shelf') ? [{ id: 3, name: 'Old account response', pdfPath: '/old.pdf' }] : []);
    await oldAccountRequest;
    assert.deepEqual(coversState._allBooks, [], 'previous-account response is discarded');
    const freshCalls = calls.slice(switchStart + 4);
    assert.equal(freshCalls.length, 4, 'account change schedules one fresh catalog fetch');
    assert.equal(freshCalls.find(call => call.url.endsWith('/books?view=shelf')).options.headers.Authorization, 'Bearer new-token');
    for (const call of freshCalls) respond(call, call.url.endsWith('/books?view=shelf') ? [{ id: 3, name: 'Current account response' }] : []);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(coversState._allBooks[0].name, 'Current account response');
    assert.equal(coversState._allBooks[0].pdfPath, undefined);
    const { selectedCoverLanguages } = await import('../../../public/js/covers/filters.js');
    coversState._coverDisplayLanguages = ['en', 'de'];
    assert.deepEqual(selectedCoverLanguages(), ['en', 'de'], 'saved account setting takes precedence');
    token = null;
    assert.deepEqual(selectedCoverLanguages(), ['en'], 'guest uses the detected public default');
    await refresh(coversState._allBooks, [], 200, 'en,bg');
    assert.deepEqual(selectedCoverLanguages(), ['en', 'bg'], 'a Bulgarian response enables Cyrillic artwork even when catalog data is unchanged');
    await refresh(coversState._allBooks);
    assert.deepEqual(selectedCoverLanguages(), ['en'], 'moving outside Bulgaria updates the guest filter');
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
