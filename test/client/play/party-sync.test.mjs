import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = file => readFileSync(new URL(`../../../public/js/${file}`, import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '').replace(/\bexport /g, '');
const tick = () => new Promise(resolve => setImmediate(resolve));
const initial = () => ({ graph: { 1: { choices: [2, 3] } }, positions: {},
  playthroughs: [{ startedAt: 123, path: [1], completed: false }], activePtIndex: 0 });

// Two independent state singletons and stream subscriptions share the saved party state.
function setup({ party = { members: [] } } = {}) {
  let saved = initial();
  const clients = [];
  function client() {
    const streams = [], timers = new Map(), frames = [], focuses = [];
    let delay = null, fail = false, reads = 0, depth = 0, redraws = 0;
    const button = { classList: { add() {}, remove() {} }, innerHTML: '' };
    const storage = new Map([['gamebook_auth_token', String(clients.length + 1)]]);
    const context = vm.createContext({
      console, URL, Date, AbortController,
      localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
      window: { location: { pathname: '/' }, innerWidth: 1280, dispatchEvent() {} }, CustomEvent: class {},
      document: { getElementById: id => id === 'party-btn' ? button : null },
      setTimeout: (fn, ms) => { const id = Symbol(); timers.set(id, { fn, ms }); return id; },
      clearTimeout: id => timers.delete(id),
      EventSource: class {
        constructor() { streams.push(this); }
        close() { this.closed = true; }
      },
      fetch: async (path, options = {}) => {
        if (path.endsWith('/party')) return { ok: true, json: async () => ({ party }) };
        if (options.method === 'PUT') {
          saved = JSON.parse(options.body);
          for (const other of clients) if (other.context !== context) other.emit();
          return { ok: true };
        }
        reads++;
        const snapshot = structuredClone(saved), pending = delay;
        delay = null;
        if (pending) await pending;
        if (fail) throw Error('offline');
        return { ok: true, json: async () => snapshot };
      },
      render: () => frames.push(JSON.parse(vm.runInContext('JSON.stringify({ state, viewingPt })', context))),
      suppressAutoNav: enabled => { depth += enabled ? 1 : -1; },
      network: { redraw() { redraws++; }, getScale: () => 1.5,
        focus: (section, options) => focuses.push({ section, options, frame: frames.at(-1) }) }, shortcutLabel: x => x, t: x => x,
      visNodes: { get: id => id == null ? null : { id } }, graphRuntime: { _dragNodeIds: new Set() },
    });
    vm.runInContext(source('core/state.js') + source('core/event-stream.js') + source('play/party.js'), context);
    const c = { context, streams, frames, timers, focuses,
      run: code => vm.runInContext(code, context),
      emit: () => streams.at(-1)?.onmessage?.({ data: JSON.stringify({ type: 'state_updated', bookId: 1 }) }),
      async open() { await this.run('loadState(1)'); await this.run('connectPartySSE(1)'); streams.at(-1).onopen(); await tick(); },
      delayRead() { let resolve; delay = new Promise(r => { resolve = r; }); return resolve; },
      set fail(value) { fail = value; }, get reads() { return reads; }, get depth() { return depth; },
      get redraws() { return redraws; },
    };
    clients.push(c);
    return c;
  }
  return { client, set saved(value) { saved = value; } };
}

test('solo play subscribes and synchronizes other devices without a party', async () => {
  const s = setup({ party: null }), a = s.client(), b = s.client();
  await a.open(); await b.open();
  assert.equal(a.streams.length, 1); assert.equal(b.streams.length, 1);
  await a.run('state.playthroughs[0].path.push(2); saveState()'); await tick();
  assert.equal(b.run('currentSection()'), 2);
  await b.run('state.playthroughs[0].path.push(4); saveState()'); await tick();
  assert.equal(a.run('currentSection()'), 4);
});

test('a move by either party client updates the other graph and run without navigating twice', async () => {
  const s = setup(), a = s.client(), b = s.client();
  await a.open(); await b.open();
  await a.run('state.playthroughs[0].path.push(2); state.graph[2] = { choices: [4, 5] }; saveState()');
  await tick();
  assert.deepEqual(b.frames.at(-1).state.playthroughs[0].path, [1, 2]);
  assert.deepEqual(b.frames.at(-1).state.graph[2].choices, [4, 5]);
  await b.run('state.playthroughs[0].path.push(4); saveState()');
  await tick();
  assert.deepEqual(a.frames.at(-1).state.playthroughs[0].path, [1, 2, 4]);
  assert.equal(a.redraws, a.frames.length); assert.equal(b.redraws, b.frames.length);
  assert.equal(a.depth, 0); assert.equal(b.depth, 0);
});

test('all open charts center after remote movement, but not after unrelated edits', async () => {
  const s = setup(), a = s.client(), b = s.client(), c = s.client();
  await a.open(); await b.open(); await c.open();
  assert.equal(b.focuses.length, 0, 'opening an unchanged state preserves the camera');
  await a.run('state.playthroughs[0].path.push(2); saveState()'); await tick();
  for (const follower of [b, c]) {
    assert.equal(follower.focuses.at(-1).section, 2);
    assert.equal(follower.focuses.at(-1).options.scale, 1.5, 'preserve closer zoom');
    assert.deepEqual(follower.focuses.at(-1).frame.state.playthroughs[0].path, [1, 2], 'render before centering');
  }
  await a.run('state.graph[1].note = "A note"; saveState()'); await tick();
  assert.equal(b.focuses.length, 1); assert.equal(c.focuses.length, 1);
  await a.run('state.playthroughs[0].path.pop(); saveState()'); await tick();
  assert.equal(b.focuses.at(-1).section, 1, 'remote undo also centers');
});

test('a new shared run clears the completed view and its saved selection on every chart', async () => {
  const s = setup(), a = s.client(), b = s.client(), c = s.client();
  await a.open(); await b.open(); await c.open();
  await a.run('state.playthroughs[0].completed = true; state.activePtIndex = null; saveState()'); await tick();
  for (const follower of [b, c]) assert.equal(follower.run('viewingPt === state.playthroughs[0]'), true);
  await a.run('state.playthroughs.push({ startedAt: 456, path: [1], completed: false }); state.activePtIndex = 1; saveState()'); await tick();
  for (const follower of [b, c]) {
    assert.equal(follower.run('viewingPt'), null);
    assert.equal(follower.run('viewingPtIndex'), -1);
    assert.equal(follower.run('localStorage.getItem("vw_1")'), null);
    assert.equal(follower.run('currentPlaythrough().startedAt'), 456);
    assert.equal(follower.focuses.at(-1).section, 1, 'new run centers even at the same section');
    assert.equal(follower.focuses.at(-1).frame.viewingPt, null);
  }
  await a.run('state.playthroughs[1].path.push(3); saveState()'); await tick();
  assert.equal(b.focuses.at(-1).section, 3);
  assert.equal(c.focuses.at(-1).section, 3);
});

test('a deliberate historical-run view survives unrelated updates to the active run', async () => {
  const s = setup(), a = s.client(), b = s.client();
  await a.open(); await b.open();
  await a.run('state.playthroughs.push({ startedAt: 456, path: [1], completed: true }); saveState()'); await tick();
  b.run('setViewingPt(state.playthroughs[1])');
  await a.run('state.playthroughs[0].path.push(2); saveState()'); await tick();
  assert.equal(b.run('viewingPt.startedAt'), 456);
  assert.equal(b.focuses.length, 0, 'do not interrupt a historical view');
});

test('opening/reconnecting catches moves missed while the stream was disconnected', async () => {
  const s = setup(), a = s.client(), b = s.client();
  await a.open(); await b.open();
  b.streams.at(-1).onerror();
  await a.run('state.playthroughs[0].path.push(3); saveState()');
  const retry = [...b.timers.values()].find(t => t.ms === 1000);
  retry.fn(); b.streams.at(-1).onopen(); await tick();
  assert.deepEqual(b.frames.at(-1).state.playthroughs[0].path, [1, 3]);
});

test('a failed progress refresh retries the last move without another hint, for every party member', async () => {
  const s = setup(), a = s.client(), b = s.client(), c = s.client();
  await a.open(); await b.open(); await c.open();
  b.fail = true;
  await a.run('state.playthroughs[0].path.push(43); state.graph[43] = { choices: [44, 45] }; saveState()');
  await tick();
  assert.equal(b.run('currentSection()'), 1);
  assert.equal(c.run('currentSection()'), 43);
  const retry = [...b.timers.values()].find(t => t.ms === 1000);
  assert.ok(retry, 'the failed GET schedules recovery even without a new party event');
  b.fail = false;
  retry.fn(); await tick();
  assert.equal(b.run('currentSection()'), 43);
  assert.deepEqual(b.frames.at(-1).state.graph[43].choices, [44, 45]);
  assert.equal(b.depth, 0);
});

test('failed refresh retries back off and are cancelled when leaving the party canvas', async () => {
  const s = setup(), a = s.client();
  await a.open();
  a.fail = true;
  a.emit(); await tick();
  const [firstId, first] = [...a.timers.entries()].find(([,t]) => t.ms === 1000);
  a.timers.delete(firstId); first.fn(); await tick();
  assert.ok([...a.timers.values()].some(t => t.ms === 2000));
  a.run('disconnectPartySSE()');
  assert.equal(a.timers.size, 0, 'leaving cancels both stream and refresh timers');
});

test('a failed reconnect retries the full position catch-up as well as progress', async () => {
  const s = setup(), a = s.client();
  await a.open();
  a.run('state.positions[1] = { x: 10, y: 20 }');
  s.saved = { ...initial(), positions: { 1: { x: 300, y: 400 } } };
  a.fail = true;
  a.streams.at(-1).onopen(); await tick();
  a.fail = false;
  [...a.timers.values()].find(t => t.ms === 1000).fn(); await tick();
  assert.equal(a.run('state.positions[1].x'), 300);
});

test('completion keeps the finished shared path visible and rebinds viewed run objects', async () => {
  const s = setup(), a = s.client(), b = s.client();
  await a.open(); await b.open();
  await a.run('state.playthroughs[0].path.push(2); state.playthroughs[0].completed = true; state.activePtIndex = null; saveState()');
  await tick();
  assert.deepEqual(b.frames.at(-1).viewingPt.path, [1, 2]);
  await a.run('state.playthroughs[0].path.push(4); saveState()');
  await tick();
  assert.deepEqual(b.frames.at(-1).viewingPt.path, [1, 2, 4]);
  assert.equal(b.run('viewingPt === state.playthroughs[0]'), true);
});

test('bursts are serialized and a response arriving after navigation cannot change the new book', async () => {
  const s = setup(), b = s.client(); await b.open();
  const release = b.delayRead(), before = b.reads;
  b.emit(); b.emit(); b.emit();
  await tick();
  assert.equal(b.reads, before + 1);
  const newer = initial(); newer.playthroughs[0].path.push(3); s.saved = newer;
  release(); await tick();
  assert.equal(b.reads, before + 2);
  assert.deepEqual(b.frames.at(-1).state.playthroughs[0].path, [1, 3]);
  const releaseStale = b.delayRead(); b.emit();
  b.run('disconnectPartySSE(); setCurrentBookId(2); state.bookName = "Other book"');
  releaseStale(); await tick();
  assert.equal(b.run('currentBookId'), 2);
  assert.equal(b.run('state.bookName'), 'Other book');
  assert.equal(b.depth, 0);
});

test('a delayed party GET cannot replace a local move made while it was loading', async () => {
  const s = setup(), a = s.client(); await a.open();
  const release = a.delayRead();
  a.emit(); await tick();
  await a.run('state.playthroughs[0].path.push(43); saveState()');
  release(); await tick();
  assert.equal(a.run('currentSection()'), 43);
  const retry = [...a.timers.values()].find(t => t.ms === 1000);
  assert.ok(retry, 'the stale GET is discarded and a fresh state is requested');
  retry.fn(); await tick();
  assert.equal(a.run('currentSection()'), 43);
});

test('failed refresh preserves the current canvas and later events recover', async () => {
  const s = setup(), b = s.client(); await b.open();
  const before = b.frames.length; b.fail = true; b.emit(); await tick();
  assert.equal(b.frames.length, before);
  assert.equal(b.run('state.playthroughs.length'), 1);
  b.fail = false; b.emit(); await tick();
  assert.equal(b.frames.length, before + 1);
  assert.equal(b.depth, 0);
});
