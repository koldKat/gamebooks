import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../../public/js/reading/access.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, '');
function setup({ locked = true, cost = 0, balance = 5 } = {}) {
  let token = 'player-one', connected = true, unlocked = 0, fail = false, confirmation;
  const requests = [], matterOptions = [];
  const events = {};
  const element = tag => ({ tag, style: {}, disabled: false, listeners: {}, children: [],
    focus() {},
    append(...children) { this.children.push(...children); },
    setAttribute() {}, addEventListener(type, fn) { this.listeners[type] = fn; } });
  const mount = { classList: { add() {}, remove() {} }, children: [], scrollTop: 10, replaceChildren() { this.children = []; },
    append(...children) { this.children.push(...children); } };
  const context = vm.createContext({ document: { createElement: element, querySelectorAll: () => [mount], addEventListener() {} },
    window: { addEventListener: (type, fn) => { events[type] = fn; } },
    openReadingUnlock: (access, options) => { confirmation = { ...options, access, update(value) { this.access={...this.access,...value}; }, close() {} }; return confirmation; },
    COIN_SVG: '<svg class="coin-icon"></svg>',
    renderReadingMatter: (_mount, _book, _text, _document, options) => { matterOptions.push(options); return false; },
    getToken: () => token, t: (key, params) => params ? `${key}:${params.cost}` : key,
    apiFetch: async (url, options) => {
      requests.push([url, options?.method || 'GET']);
      if (options?.method === 'POST') return { ok: !fail, json: async () => ({ error: fail === 'insufficient_coins' ? fail : 'failed' }) };
      return { ok: true, json: async () => ({ name: 'Trial book', locked, introText: '<script>alert(1)</script>', rulesText: 'Rules', cost, balance, canAfford: cost === 0 || balance >= cost }) };
    } });
  vm.runInContext(source, context);
  return { mount, requests, matterOptions, context,
    set balance(value) { balance = value; },
    emitBalance: value => events['coins-balance-changed']({ detail: { token, balance: value } }),
    show: () => context.showReadingGate(mount, 263, { isCurrent: () => connected, onUnlock: () => unlocked++ }),
    set token(value) { token = value; }, set connected(value) { connected = value; }, set fail(value) { fail = value; },
    confirm: () => confirmation.onConfirm(confirmation.access.cost),
    get confirmation() { return confirmation; },
    get unlocked() { return unlocked; } };
}

test('paid dialog opens immediately and disables purchase until enough coins are available',async()=>{
 const s=setup({cost:4,balance:1});await s.show();
 assert.equal(s.confirmation.access.canAfford,false);
 assert.equal(s.requests.length,1);
 s.emitBalance(5);assert.equal(s.confirmation.access.canAfford,true);
 s.balance=0;await s.confirm();
 assert.equal(s.requests.filter(([,method])=>method==='POST').length,0);
 assert.equal(s.confirmation.access.canAfford,false);
});

test('confirmed paid unlock is single-flight and sends the agreed cost',async()=>{
 const s=setup({cost:4,balance:5});await s.show();
 const first=s.confirm();await s.confirm();await first;
 assert.equal(s.unlocked,1);
 assert.equal(s.requests.filter(([,method])=>method==='POST').length,1);
});

test('account switches and canceled reader views cannot spend coins',async()=>{
 const s=setup({cost:4});await s.show();s.token='another-account';await s.confirm();
 assert.equal(s.requests.length,1);assert.equal(s.unlocked,0);
});

test('locked reading mounts no reader prose and a server balance rejection disables paid controls',async()=>{
 const s=setup({cost:4});await s.show();
 assert.equal(s.matterOptions.length,0);
 assert.equal(s.mount.children.length,0);
 s.fail='insufficient_coins';await s.confirm();
 assert.equal(s.confirmation.access.canAfford,false);assert.equal(s.unlocked,0);
});

test('unlocked books leave existing reader markup alone; stale access results do nothing', async () => {
  const s = setup({ locked: false });
  s.mount.children.push('existing reader');
  assert.equal(await s.show(), false);
  assert.deepEqual(s.mount.children, ['existing reader']);
  const stale = setup();
  const pending = stale.show();
  stale.connected = false;
  assert.equal(await pending, true);
  assert.equal(stale.mount.children.length, 0);
});

const desktop = readFileSync(new URL('../../../public/js/reading/liveread.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, '');

test('desktop wheel handler scrolls frontmatter pane and retains ordinary reader scrolling', () => {
  const handler = desktop.match(/body\.addEventListener\('wheel', e => \{([\s\S]*?)\}, \{ passive: false \}\)/)[1];
  const prose = { scrollTop: 0 };
  let target = prose, prevented = 0;
  const body = { scrollTop: 0, querySelector: () => target };
  const context = vm.createContext({ body, _renderedLineHeight: () => 24,
    e: { deltaY: 100, preventDefault: () => prevented++ } });
  vm.runInContext(`{ ${handler} }`, context);
  assert.equal(prose.scrollTop, 24);
  assert.equal(body.scrollTop, 0);
  target = null;
  vm.runInContext(`{ ${handler} }`, context);
  assert.equal(body.scrollTop, 24);
  assert.equal(prevented, 2);
});
function desktopSetup({ hasRun = true, startSection = 1 } = {}) {
  let gateOptions, resolveGate;
  let section = 25;
  const active = new Set();
  const panel = { classList: { add: x => active.add(x), remove: x => active.delete(x), contains: x => active.has(x) } };
  const body = { innerHTML: '', textContent: '', style: {}, setAttribute() {} };
  const sourceLink = { hidden: true, dataset: {}, removeAttribute(name) { delete this[name]; } };
  const sourceHost = { textContent: '' };
  const sourceLabel = { textContent: '' };
  const elements = { 'liveread-panel': panel, 'liveread-heading': {}, 'liveread-body': body, 'liveread-source-link': sourceLink, 'liveread-source-host': sourceHost, 'liveread-source-label': sourceLabel };
  const events = [], starts = [];
  const context = vm.createContext({
    document: { getElementById: id => elements[id] ?? null, addEventListener() {}, removeEventListener() {} },
    t: key => key, currentBookId: 263, state: { startSection }, closeReadingGate() {},
    externalReaderLabel: language => language === 'bg' ? 'liveread.play_online_bg' : 'liveread.play_online',
    renderExternalReaderNotice: (mount, access) => { mount.textContent = access.externalNotice; },
    getToken: () => 'account', URL,
    currentPlaythrough: () => hasRun ? ({}) : null, currentSection: () => hasRun ? section : null,
    suppressAutoNav: value => events.push(value), setLightweightRestabilize() {},
    startPlaythrough: sec => { starts.push(sec); section = sec ?? 1; hasRun = true; }, showAlert: () => { throw new Error('Unexpected warning'); },
    showReadingGate: async (mount, id, options) => {
      gateOptions = options;
      return await new Promise(resolve => { resolveGate = resolve; });
    },
  });
  vm.runInContext(desktop, context);
  vm.runInContext('_showSection = sec => { globalThis.lastSection = sec; }', context);
  return { context, body, sourceLink, sourceHost, sourceLabel, events, starts, get isPanelOpen() { return active.has('active'); }, get gateOptions() { return gateOptions; },
    resolve: value => resolveGate(value) };
}

test('desktop reader clears the account-specific shop link when it closes', async () => {
  const s = desktopSetup();
  const opened = s.context._open();
  const url = 'https://example.org/book';
  s.gateOptions.onAccess({ sourceLink: url, sourceKind: 'play' });
  s.resolve(false);
  await opened;
  assert.equal(s.sourceLink.href, url);
  assert.equal(s.sourceLink.hidden, false);
  assert.equal(s.sourceHost.textContent, 'example.org');
  assert.equal(s.sourceLabel.textContent, 'liveread.play_online');
  assert.equal(s.sourceLink.dataset.tooltip, 'example.org');
  s.context._close();
  assert.equal(s.sourceLink.hidden, true);
  assert.equal(s.sourceLink.href, undefined);
  assert.equal(s.sourceHost.textContent, '');
  assert.equal(s.sourceLink.dataset.tooltip, undefined);
});

test('desktop opens the external notice without starting a run or requesting a section', async () => {
  const s = desktopSetup({ hasRun: false });
  const opened = s.context._open();
  const url = 'https://gamebook.bg/gamebooks/book';
  s.gateOptions.onAccess({ externalOnly: true, sourceLink: url, sourceKind: 'play',
    sourceLanguage: 'bg', externalNotice: 'Играй от бутона по-горе.' });
  s.resolve(false);
  await opened;
  s.context.renderLiveRead();
  assert.equal(s.isPanelOpen, true);
  assert.equal(s.sourceLink.href, url);
  assert.equal(s.sourceLabel.textContent, 'liveread.play_online_bg');
  assert.equal(s.body.textContent, 'Играй от бутона по-горе.');
  assert.equal(s.context.lastSection, undefined);
  assert.deepEqual(s.starts, []);
});

test('fan translation reader links to the original edition and supports the catalog fallback', async () => {
  for (const [url, display] of [['https://example.org/original', 'example.org'], ['/book/85', 'Вълчан войвода']]) {
    const s = desktopSetup();
    const opened = s.context._open();
    s.gateOptions.onAccess({ sourceLink: url, sourceKind: 'original', sourceOriginalName: 'Вълчан войвода', sourceLanguage: 'bg' });
    s.resolve(false);
    await opened;
    assert.equal(s.sourceLink.href, url);
    assert.equal(s.sourceLabel.textContent, 'liveread.original_book');
    assert.equal(s.sourceHost.textContent, display);
    assert.ok(s.sourceLink.dataset.tooltip.includes('Вълчан войвода'));
    s.context._close();
    assert.equal(s.sourceLink.hidden, true);
  }
});

test('desktop render cannot overwrite locked frontmatter; unlock starts at 1 without deleting a run', async () => {
  const s = desktopSetup();
  const opened = s.context._open();
  assert.equal(s.isPanelOpen,false,'reading panel stays closed while access is checked');
  s.context.renderLiveRead();
  assert.equal(s.context.lastSection, undefined, 'pending access blocks section render');
  s.resolve(true);
  await opened;
  assert.equal(s.isPanelOpen,false,'locked book shows only the purchase dialog');
  s.context.renderLiveRead();
  assert.equal(s.context.lastSection, undefined, 'locked access blocks section render');
  await s.gateOptions.onUnlock();
  assert.equal(s.isPanelOpen,true,'reader opens after successful unlock');
  assert.deepEqual(s.starts, [1]);
  assert.equal(s.context.lastSection, 1, 'normal reader starts at section one');
});

test('Read automatically starts a run when none is active and resumes an existing run', async () => {
  for (const bookId of [263, 202, 193]) {
  for (const hasRun of [false, true]) {
    const s = desktopSetup({ hasRun });
    s.context.currentBookId = bookId;
    const opened = s.context._open();
    s.resolve(false);
    await opened;
    assert.deepEqual(s.starts, hasRun ? [] : [null]);
    assert.equal(s.context.lastSection, hasRun ? 25 : 1);
  }
  }
});

test('desktop close cancels late access results and releases suppression', async () => {
  const s = desktopSetup();
  const opened = s.context._open();
  s.context._close();
  assert.equal(s.gateOptions.isCurrent(), false);
  s.resolve(false);
  await opened;
  assert.equal(s.context.lastSection, undefined);
  assert.deepEqual(s.events, [false]);
});

test('desktop book-defined entry applies only to new default runs or an explicit unlock', async () => {
  for (const hasRun of [false, true]) {
    const s = desktopSetup({ hasRun });
    const opened = s.context._open();
    s.gateOptions.onStartSection('prologue');
    s.resolve(false);
    await opened;
    assert.deepEqual(s.starts, hasRun ? [] : ['prologue']);
    assert.equal(s.context.lastSection, hasRun ? 25 : 'prologue');
  }
  const custom = desktopSetup({ hasRun: false, startSection: 42 });
  const opened = custom.context._open();
  custom.gateOptions.onStartSection('prologue');
  custom.resolve(false);
  await opened;
  assert.deepEqual(custom.starts, [null], 'custom run entry remains owned by startPlaythrough');
  const locked = desktopSetup();
  const gate = locked.context._open();
  locked.gateOptions.onStartSection('prologue');
  locked.resolve(true);
  await gate;
  await locked.gateOptions.onUnlock();
  assert.deepEqual(locked.starts, ['prologue']);
});

test('switching books closes an old unlock preview rather than retaining its lock', async () => {
  const s = desktopSetup();
  const opened = s.context._open();
  s.resolve(true);
  await opened;
  s.context.currentBookId = 202;
  s.context.renderLiveRead();
  assert.equal(s.gateOptions.isCurrent(), false);
  assert.equal(s.context.lastSection, undefined);
  assert.deepEqual(s.events, [false]);
});

const mobile = 'const window = { addEventListener() {} };\n' + readFileSync(new URL('../../../public/mobile/js/reader.js', import.meta.url), 'utf8')
  .replace(/^import[\s\S]*?;$/gm, '').replace(/^export /gm, '');
test('the mobile book title links to the current source in a new tab when one is available', async () => {
  const source = 'https://example.org/play';
  const context = vm.createContext({
    t: key => key, getToken: () => 'account', closeMobileItems() {},
    showReadingGate: async (body, bookId, hooks) => {
      hooks.onAccess(bookId === 1 ? { sourceLink: source } : {});
      return false;
    },
  });
  const header = mobile.slice(0, mobile.indexOf("  document.getElementById('m-back-btn')"));
  vm.runInContext(header + '\n}', context);
  function mountHeader() {
    const title = {};
    const back = { addEventListener() {} };
    return { title, isConnected: true, querySelector: selector => selector === '.m-book-title' ? title : back };
  }
  const linked = mountHeader();
  await context.renderReader(linked, { id: 1, name: 'Current & linked' }, () => {});
  assert.match(linked.innerHTML, /class="m-book-title">Current &amp; linked<\/a>/);
  assert.deepEqual(linked.title, { href: source, target: '_blank', rel: 'noopener noreferrer' });
  const unlinked = mountHeader();
  await context.renderReader(unlinked, { id: 2, name: 'Plain title' }, () => {});
  assert.match(unlinked.innerHTML, /class="m-book-title">Plain title<\/a>/);
  assert.deepEqual(unlinked.title, {});
});

test('mobile external reader shows only the notice and play link above it', async () => {
  const source = 'https://gamebook.bg/gamebooks/book';
  const notice = {};
  const back = { addEventListener() {}, after(link) { this.link = link; } };
  const mount = { isConnected: true, querySelector: id => id === '#m-access-back' ? back : notice };
  const context = vm.createContext({
    t: key => key, getToken: () => 'account', closeMobileItems() {},
    document: { createElement: () => ({}) },
    externalReaderLabel: language => language === 'bg' ? 'Играй онлайн' : '',
    renderExternalReaderNotice: (body, access) => { body.textContent = access.externalNotice; },
    showReadingGate: async (body, bookId, hooks) => {
      hooks.onAccess({ externalOnly: true, sourceLink: source, sourceLanguage: 'bg', externalNotice: 'Играй по-горе.' });
      return false;
    },
    loadState: () => { throw new Error('External reading must not load a run'); },
  });
  vm.runInContext(mobile, context);
  await context.renderReader(mount, { id: 1, name: 'External book' }, () => {});
  assert.equal(back.link.href, source);
  assert.equal(back.link.target, '_blank');
  assert.equal(back.link.textContent, 'Играй онлайн');
  assert.equal(notice.textContent, 'Играй по-горе.');
  assert.doesNotMatch(mount.innerHTML, /m-graph/);
});

test('mobile locked preview initializes no graph or run; unlock preserves old runs and starts at 1', async () => {
  let options, loaded = 0, saved = 0, resumed;
  const body = { isConnected: true };
  const mount = { isConnected: true, querySelector: selector => selector === '#m-access-body' ? body : { addEventListener() {} } };
  const state = { playthroughs: [{ path: [1,25], completed: false }], activePtIndex: 0 };
  const context = vm.createContext({ state, t: key => key,
    getToken: () => 'account',
    showReadingGate: async (el, id, hooks) => { options = hooks; return true; },
    currentPlaythrough: () => state.playthroughs[state.activePtIndex],
    currentSection: () => state.playthroughs[state.activePtIndex]?.path.at(-1),
    loadState: async () => loaded++, saveState: async () => saved++,
    connectRunSync() {}, applyRemotePositions() {}, closeMobileItems() {},
    resumed: options => { resumed = options; },
  });
  vm.runInContext(mobile, context);
  await context.renderReader(mount, { id: 263 }, () => {});
  assert.equal(loaded, 0, 'locked preview cannot create or alter runs');
  assert.equal(saved, 0);
  vm.runInContext('renderReader = async (mount, book, back, options) => resumed(options)', context);
  await options.onUnlock();
  assert.equal(resumed.startAtOne, true);
  assert.equal(loaded, 0, 'handoff loads state only once in the normal reader');
  assert.equal(saved, 0);
  const finish = mobile.slice(mobile.indexOf('  await loadState(book.id, { strict:'), mobile.indexOf('\n}\n\n// Match desktop'));
  context.book = { id: 263 };
  context.isCurrent = () => true;
  context.startAtOne = true;
  context.entrySection = 1;
  context._updateRunControls = () => {};
  context._showSection = async () => {};
  vm.runInContext(`async function finishReading() { ${finish} }`, context);
  await context.finishReading();
  assert.equal(loaded, 1);
  assert.equal(saved, 1);
  assert.deepEqual(state.playthroughs[0].path, [1,25]);
  assert.equal(state.playthroughs[1].path[0], 1);
  assert.equal(state.activePtIndex, 1);
});

test('failed mobile unlock handoff offers visible retry without another purchase', async () => {
  let hooks;
  const nodes = new Map();
  const mount = { isConnected: true, querySelector: id => {
    if (!nodes.has(id)) nodes.set(id, { addEventListener(type, fn) { this.click = fn; } });
    return nodes.get(id);
  } };
  const context = vm.createContext({ getToken: () => 'account', t: key => key, console: { warn() {} },
    closeMobileItems() {},
    showReadingGate: async (body, bookId, options) => { hooks = options; return true; },
  });
  vm.runInContext(mobile, context);
  await context.renderReader(mount, { id: 263 }, () => {});
  vm.runInContext('renderReader = async () => { throw new Error("offline"); }', context);
  await hooks.onUnlock();
  assert.equal(nodes.get('#m-access-error').textContent, 'auth.network_error');
  assert.equal(typeof nodes.get('#m-access-retry').click, 'function');
  await nodes.get('#m-access-retry').click();
  assert.equal(nodes.get('#m-access-error').textContent, 'auth.network_error');
});

test('mobile book-defined entry preserves active runs and custom starting sections', async () => {
  const finish = mobile.slice(mobile.indexOf('  await loadState(book.id, { strict:'), mobile.indexOf('\n}\n\n// Match desktop'));
  for (const [hasRun, configured, expected] of [[false, 1, 'prologue'], [false, 42, 42], [true, 1, 25]]) {
    const oldRun = { path: [1, 25], completed: false };
    const state = { startSection: configured, playthroughs: [oldRun], activePtIndex: hasRun ? 0 : null };
    const context = vm.createContext({ state, book: { id: 534 }, isCurrent: () => true,
      entrySection: 'prologue', startAtOne: false, loadState: async () => {}, saveState: async () => {},
      isValidSecId: value => value !== null && value !== undefined,
      currentPlaythrough: () => state.playthroughs[state.activePtIndex],
      currentSection: () => state.playthroughs[state.activePtIndex]?.path.at(-1),
      _updateRunControls() {}, _showSection: async value => { context.shown = value; },
      _ensureMVisited() {}, connectRunSync() {}, applyRemotePositions() {},
    });
    vm.runInContext(mobile, context);
    context._updateRunControls = () => {};
    context._showSection = async value => { context.shown = value; };
    vm.runInContext(`async function finishReading() { ${finish} }`, context);
    await context.finishReading();
    assert.equal(context.shown, expected);
    assert.deepEqual(oldRun.path, [1, 25]);
    assert.equal(state.playthroughs.length, hasRun ? 1 : 2);
  }
});
