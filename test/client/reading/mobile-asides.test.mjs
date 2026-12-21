import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../../public/mobile/js/reader.js', import.meta.url), 'utf8')
  .replace(/^import[\s\S]*?;$/gm, '').replace(/^export /gm, '');

function setup(matterHrefs = ['#section-100', '#section-81'], { recordGraph = false } = {}) {
  let links = [], run = { path: [94] }, auth = 'one', deferred;
  const requests = [], navigated = [], previewed = [];
  const state = { graph: { 94: { choices: [81] } } };
  const makeLink = href => ({ id: '', getAttribute: () => href,
    addEventListener(_type, listener) { this.click = () => listener({ preventDefault() {} }); } });
  const element = () => ({ children: [], links: [], append(...children) { this.children.push(...children); },
    querySelectorAll() { return this.links; }, addEventListener() {} });
  const top = { scrollTop: 4, querySelectorAll: () => links,
    replaceChildren(content) { links = content.links; } };
  Object.defineProperty(top, 'innerHTML', { set() {
    links = ['#section-100', '#section-81', '#other-aside'].map(href => ({
      id: '', getAttribute: () => href,
      addEventListener(_type, listener) { this.click = () => listener({ preventDefault() {} }); },
    }));
  } });
  const context = vm.createContext({
    window: { addEventListener() {} },
    console, t: key => key, document: { createElement: element,
      getElementById: id => id === 'm-top' ? top : { addEventListener() {} } },
    currentBookId: 650, getToken: () => auth, currentPlaythrough: () => run,
    currentSection: () => run?.path.at(-1), parseSecId: raw => Number(raw),
    state, isTerminal: sec => sec === 0 || sec === -1, isValidSecId: sec => sec > 0,
    saveState() {},
    isSectionMapped: sec => sec === 100, navigated, previewed,
    bindReadingMapEntry() {}, mountReadingSourceSheets() {}, bindReadingSourceFlipbooks() {},
    bindReadingPreviousEntry() {}, bindReadingHintEntry() {},
    renderReadingMatter(mount) { mount.links = matterHrefs.map(makeLink); return true; },
    apiFetch: async url => {
      requests.push(url);
      if (deferred) await deferred;
      return { ok: true, json: async () => ({ html: '<p>aside</p>', choices: [] }) };
    },
  });
  vm.runInContext(source, context);
  vm.runInContext('_onGraphTap = sec => previewed.push(sec)', context);
  vm.runInContext(recordGraph ? '_showSection = sec => navigated.push(sec)' : '_navigate = sec => navigated.push(sec)', context);
  vm.runInContext('_mMatter = { bookId: 650, front: "<p>Rules</p>", back: "<p>Glossary</p>" }', context);
  return { context, requests, navigated, previewed, state, show: readOnly => context._showExtra('original-aside', readOnly),
    matter: which => context._showMatter(which),
    get links() { return links; }, set run(value) { run = value; }, set auth(value) { auth = value; },
    set deferred(value) { deferred = value; } };
}

test('following an aside records only the chosen exit on the current story node', async () => {
  const s = setup(undefined, { recordGraph: true });
  await s.show(false);
  assert.deepEqual(s.state.graph[94].choices, [81]);
  s.links[0].click();
  assert.deepEqual(s.navigated, [100]);
  assert.deepEqual(Array.from(s.state.graph[94].choices), [81, 100]);
  assert.equal(s.state.graph[94].manualNavigation, true);
});

test('mobile aside links navigate from the active run without mapping the aside', async () => {
  const s = setup();
  await s.show(false);
  s.links[0].click();
  assert.deepEqual(s.navigated, [100]);
  assert.deepEqual(s.previewed, []);
});

test('mobile aside preview links open only mapped destinations and stay read-only when nested', async () => {
  const s = setup();
  await s.show(true);
  s.links[0].click(); s.links[1].click();
  assert.deepEqual(s.previewed, [100]);
  assert.deepEqual(s.navigated, []);
  s.links[2].click();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(s.requests.at(-1).endsWith('/other-aside'));
  s.links[0].click();
  assert.deepEqual(s.navigated, []);
  assert.deepEqual(s.previewed, [100, 100]);
});

test('mobile aside links reject replaced runs, account changes and detached links', async () => {
  const s = setup();
  await s.show(false);
  const old = s.links[0];
  s.run = { path: [94] }; old.click();
  assert.deepEqual(s.navigated, []);
  await s.show(false);
  old.click();
  assert.deepEqual(s.navigated, []);
  s.auth = 'two'; s.links[0].click();
  assert.deepEqual(s.navigated, []);
});

test('mobile aside responses do not replace content after switching accounts', async () => {
  const s = setup();
  let resolve;
  s.deferred = new Promise(done => { resolve = done; });
  const request = s.show(false);
  s.auth = 'two'; resolve(); await request;
  assert.deepEqual(s.links, []);
});

test('mobile matter references navigate the active run and reject stale run, account and detached links', () => {
  const s = setup();
  s.matter('front');
  s.links[0].click();
  assert.deepEqual(s.navigated, [100]);
  const old = s.links[1];
  s.matter('back'); old.click();
  assert.deepEqual(s.navigated, [100]);
  s.run = { path: [94] }; s.links[0].click();
  assert.deepEqual(s.navigated, [100]);
  s.matter('front'); s.auth = 'two'; s.links[0].click();
  assert.deepEqual(s.navigated, [100]);
});

test('matter opened from a preview or nested read-only aside stays read-only', async () => {
  const s = setup();
  await s.show(true);
  s.matter('front');
  s.links[0].click(); s.links[1].click();
  assert.deepEqual(s.previewed, [100]);
  assert.deepEqual(s.navigated, []);
});

test('matter links to maps and fact panels preserve navigation and preview restrictions', async () => {
  for (const [href, readOnly] of [['#map0', false], ['#map0', true], ['#reference-110', false], ['#reference-110', true]]) {
    const s = setup([href]);
    if (readOnly) await s.show(true);
    s.matter('front');
    s.links[0].click();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(s.requests.at(-1).endsWith('/sections/' + href.slice(1)));
    assert.deepEqual(s.navigated, []);
    s.links[0].click();
    assert.deepEqual(s.navigated, readOnly ? [] : [100]);
    assert.deepEqual(s.previewed, readOnly ? [100] : []);
  }
  const s = setup(['#map0']);
  s.matter('front');
  const old = s.links[0];
  s.run = { path: [94] };
  old.click();
  assert.deepEqual(s.requests, []);
  s.matter('front');
  s.auth = 'two';
  s.links[0].click();
  assert.deepEqual(s.requests, []);
});
