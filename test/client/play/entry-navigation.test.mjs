import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { sectionLabel } from '../../../public/js/core/section-labels.js';
import { skullIconPath } from '../../../public/js/battlesim/outcome.js';

function setup() {
  const state = { graph: {}, playthroughs: [{ path: ['opening'], completed: false }], activePtIndex: 0,
    startSection: 'opening', uncountedSections: ['opening'], totalSections: 34 };
  let saves = 0;
  const context = vm.createContext({ state, Date, Set, String,
    parseSecId: value => /^\d+$/.test(String(value)) ? Number(value) : value,
    isTerminal: value => value === 0 || value === -1,
    isValidSecId: value => value != null && value !== 0 && value !== -1,
    currentPlaythrough: () => state.playthroughs[0], allDiscoveredSections: () => new Set(),
    isSectionMapped: sec => !!state.graph[sec] && !state.graph[sec].discovered,
    hasVisitedSection: sec => state.playthroughs.some(run => run.path.some(id => String(id) === String(sec))),
    saveState: () => saves++, render() {}, network: null, showAlert() {}, endPlaythrough() {},
    naturalCompare: (a,b) => String(a).localeCompare(String(b)), t: value => value,
    playContext: {}, maxUndos: () => 3,
  });
  for (const file of ['choices', 'navigation']) {
    const source = readFileSync(new URL(`../../../public/js/play/${file}.js`, import.meta.url), 'utf8');
    vm.runInContext(source.replace(/^import .*;$/gm, '').replace(/^export /gm, ''), context);
  }
  return { state, context, saves: () => saves };
}

test('noncounting opening waits for a choice and string choices navigate to numeric section 1', () => {
  const s = setup();
  s.context.commitChoices('opening', ['1', 1]);
  assert.deepEqual([...s.state.graph.opening.choices], [1]);
  assert.equal(s.context.wouldAutoNav('opening', s.state.playthroughs[0]), false);
  s.context.navigate(1);
  assert.deepEqual(s.state.playthroughs[0].path, ['opening', 1]);
  const saves = s.saves();
  s.context.navigate('1');
  assert.deepEqual(s.state.playthroughs[0].path, ['opening', 1]);
  assert.equal(s.saves(), saves);
});

test('imported non-counting start stays on the graph before and after mapping its first choice', () => {
  const context = vm.createContext({});
  const source = readFileSync(new URL('../../../public/js/core/state.js', import.meta.url), 'utf8');
  vm.runInContext(source.replace(/^export /gm, ''), context);
  vm.runInContext("Object.assign(state, {startSection:5, readingStartSection:5, uncountedSections:['5','reference-1']})", context);
  assert.deepEqual(Array.from(vm.runInContext('graphSections()',context)),[5]);
  vm.runInContext("state.graph={5:{choices:[31]},'reference-1':{choices:[]}}; state.playthroughs=[{path:[5]}]",context);
  assert.deepEqual(Array.from(vm.runInContext('graphSections()',context)),[5,31]);
  assert.deepEqual(Array.from(vm.runInContext('allDiscoveredSections()',context)),[31]);
  assert.equal(vm.runInContext('mappedCount()',context),0);
});

test('reopening after reader discovery does not walk into an unmapped destination', () => {
  const scheduled = [];
  const context = vm.createContext({ console, Date, Set, String, skullIconPath,
    localStorage: { getItem: () => null },
    setTimeout: fn => scheduled.push(fn), clearTimeout() {},
    network: null, playContext: {}, render() {}, showAlert() {}, endPlaythrough() {},
    maxUndos: () => 3, maxFastTravels: () => 3, renderPathTrail() {},
    nodeColor: () => ({ background: '#606060', border: '#404040' }),
    computeOutcomes: () => ({}),
    escapeHtml: String, sectionLabel: value => value,
    currentBookId: 1, COLORS: { deathOutline: { border: "#f00" } }, t: key => key,
  });
  const load = file => vm.runInContext(readFileSync(new URL(`../../../public/js/${file}.js`, import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '').replace(/^export /gm, ''), context);
  load('core/state');
  load('play/navigation');
  load('play/markup');
  vm.runInContext(`state.graph = {1: {choices: [2]}, 2: {choices: [], discovered: true}};
    state.playthroughs = [{path: [1], completed: false}]; state.activePtIndex = 0;`, context);
  const panel = () => vm.runInContext('renderPanelMarkup(currentPlaythrough(), currentSection())', context);
  assert.match(panel(), /data-choice="2"/);
  assert.equal(scheduled.length, 0, 'reopening must not schedule an automatic move');
  assert.equal(vm.runInContext('currentSection()', context), 1);
  vm.runInContext('delete state.graph[2]', context);
  panel();
  assert.equal(scheduled.length, 0, 'missing destination is also only discovered');
  vm.runInContext('state.graph[2] = {choices: [3]}; state.graph[3] = {choices: [], discovered: true}', context);
  panel();
  assert.equal(scheduled.length, 1, 'previously mapped forced steps still work');
  scheduled.shift()();
  assert.equal(vm.runInContext('currentSection()', context), 2);
  panel();
  assert.equal(scheduled.length, 0, 'a mapped chain stops before its unread destination');
});

test('manual choices cannot record a numeric self-link against a string current section', () => {
  const s = setup();
  s.state.graph[1] = { choices: [], note: 'Keep my note' };
  s.context.handleRecordChoices('1', '1');
  assert.equal(s.saves(), 0);
  s.context.handleRecordChoices('1', '1, 2, 3');
  assert.deepEqual([...s.state.graph[1].choices], [2,3]);
  assert.equal(s.state.graph[1].note, 'Keep my note');
});

test('editing pre-existing choices on an unvisited node leaves it discovered', () => {
  const { state, context } = setup();
  state.graph[14] = { choices: [19], manual: true };
  context.handleRecordChoices(14, '19, 21', true);
  assert.deepEqual([...state.graph[14].choices], [19, 21]);
  assert.equal(state.graph[14].discovered, true);
  assert.equal(state.graph[14].planned, true);
  assert.equal(state.graph[14].manual, true);
  assert.deepEqual(state.playthroughs[0].path, ['opening']);

  state.playthroughs.push({ path: ['opening', '14'], completed: true });
  context.handleRecordChoices(14, '21, 24', true);
  assert.equal(state.graph[14].planned, undefined);
  assert.equal(state.graph[14].discovered, undefined);
});

test('Bulgarian opening label changes presentation without changing IDs or other books', () => {
  assert.equal(sectionLabel('opening', 988), 'Начало');
  assert.equal(sectionLabel('opening', 989), 'opening');
  assert.equal(sectionLabel(1, 988), 1);
});

test('long named starting sections have compact display labels without changing IDs', () => {
  for (const id of ['introduction', 'Introduction', 'prologue', 'opening-prologue']) {
    assert.equal(sectionLabel(id, 1445), 'Intro');
  }
  assert.equal(sectionLabel('quest-map', 1286), 'Map');
  assert.equal(sectionLabel('quest-map-2', 1286), 'quest-map-2');
  assert.equal(sectionLabel('epilogue', 895), 'epilogue');
  assert.equal(sectionLabel('Т1', 725), 'Т1');
  assert.equal(sectionLabel('42', 1445), '42');
});

test('loading legacy imported paths normalizes numeric IDs and removes existing self-links', async () => {
  const original = { graph:{opening:{choices:['1']},1:{choices:['1','2']}},
    playthroughs:[{path:['opening','1'],completed:false}],activePtIndex:0 };
  const context = vm.createContext({ console, setTimeout, clearTimeout,
    localStorage:{getItem:()=>null},
    fetch:async()=>({ok:true,json:async()=>structuredClone(original)}) });
  const source = readFileSync(new URL('../../../public/js/core/state.js',import.meta.url),'utf8');
  vm.runInContext(source.replace(/^export /gm,''),context);
  await context.loadState(988);
  const result=JSON.parse(vm.runInContext('JSON.stringify(state)',context));
  assert.deepEqual(result.playthroughs[0].path,['opening',1]);
  assert.deepEqual(result.graph.opening.choices,[1]);
  assert.deepEqual(result.graph[1].choices,[2]);
  assert.deepEqual(original.playthroughs[0].path,['opening','1'],'source snapshot is not mutated');
});


test('missing sections stay hidden until counted sections have been mapped', () => {
  const elements = new Map();
  const context = vm.createContext({
    document: { getElementById(id) {
      if (!elements.has(id)) elements.set(id, { style: {}, dataset: {}, textContent: '' });
      return elements.get(id);
    } },
    playContext: {}, t: key => key,
  });
  for (const file of ['core/state', 'play/stats']) {
    const source = readFileSync(new URL(`../../../public/js/${file}.js`, import.meta.url), 'utf8');
    vm.runInContext(source.replace(/^import .*;$/gm, '').replace(/^export /gm, ''), context);
  }
  const update = state => vm.runInContext(`${state}; updateStats()`, context);
  const row = () => elements.get('not-found-row');
  update("Object.assign(state, { totalSections: 77, maxSectionNumber: 77, startSection: 'Start', readingStartSection: 'Start', uncountedSections: ['Start'], graph: {}, playthroughs: [] })");
  assert.equal(row().style.display, 'none');
  assert.equal(elements.get('mapped-count').textContent, 0);
  assert.equal(elements.get('discovered-count').textContent, 0);
  update("state.graph = { Start: { choices: [1] } }; state.playthroughs = [{ path: ['Start'], completed: false }]");
  assert.equal(row().style.display, 'none');
  update("state.graph[1] = { choices: [-1] }; state.playthroughs[0].path.push(1)");
  assert.equal(row().style.display, '');
  assert.equal(elements.get('not-found-count').textContent, 76);
  update("state.graph = {}; state.playthroughs = []; state.startSection = 1; state.uncountedSections = []");
  assert.equal(row().style.display, 'none');
});
