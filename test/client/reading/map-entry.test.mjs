import assert from 'node:assert/strict';
import test from 'node:test';
import { bindReadingMapEntry, bindReadingReferenceLookup, readingChoices } from '../../../public/js/reading/map-entry.js';
import { reconcileRunEndings } from '../../../server/db/run-endings.js';

function fixture() {
  const input = { value: '12', max: '150', disabled: false, addEventListener() {}, setCustomValidity() {}, removeAttribute() {} };
  const button = { disabled: false };
  const handlers = [];
  const form = {
    querySelector: selector => selector.startsWith('input') ? input : button,
    reportValidity: () => true,
    addEventListener: (event, handler) => handlers.push(handler),
  };
  return {
    input, button, form,
    container: { querySelectorAll: () => [form] },
    submit() { let prevented = false; handlers.forEach(fn => fn({ preventDefault() { prevented = true; } })); assert.ok(prevented); },
  };
}

function mapButtons(dataset, currentSection, path, max = 100) {
  const { form, container, input } = fixture();
  let buttons = [], active = true;
  const visits = [];
  input.max = String(max);
  form.dataset = dataset;
  form.ownerDocument = { createElement: () => ({ addEventListener(event, fn) { this[event] = fn; } }) };
  form.replaceChildren = (...items) => { buttons = items; };
  bindReadingMapEntry(container, {
    currentSection, getPath: () => path, canNavigate: () => active, onNavigate: id => visits.push(id),
  });
  assert.deepEqual(visits, []);
  for (const button of buttons) {
    button.click();
    assert.equal(visits.pop(), button.textContent);
    active = false;
    button.click();
    assert.deepEqual(visits, []);
    active = true;
  }
  return buttons.map(button => button.textContent);
}

test('board moves use the most recent sector, with diagonals but no wraparound or forbidden border crossings', () => {
  const board = { readingMapWidth: '10', readingMarkerPrefix: 'M' };
  assert.deepEqual(mapButtons(board, 'M1', []), ['M2','M11','M12']);
  assert.deepEqual(mapButtons(board, 98, ['M1','M100',3,98]), ['M89','M90','M99']);
  assert.deepEqual(mapButtons(board, 'M10', ['M1']), ['M9','M19','M20']);
  assert.deepEqual(mapButtons(board, 4, ['M101',1,4]), []);
  const crossing = { readingMapWidth: '7', readingMarkerPrefix: 'А', readingMapExclude: 'А22,А23' };
  assert.deepEqual(mapButtons(crossing, 'А15', [], 35), ['А8','А9','А16']);
});

test('printed exits omit rooms already visited this run and honour a repeatable entrance', () => {
  const rooms = { readingMapExits: 'A1,A3,A4,A12', readingMapOnce: 'A1', readingMapRepeat: 'A1' };
  assert.deepEqual(mapButtons(rooms, 'A4', ['A1','A3','A1','A4']), ['A1','A12']);
  assert.deepEqual(mapButtons({ readingMapExits: '1A,1B,2B' }, '2A', ['1A','2A']), ['1A','1B','2B']);
});

test('printed reference lookup reveals one result and only offers exits from the current episode', () => {
  const visits = [], inputEvents = {}, formEvents = {};
  const input = {
    value: '', max: '224',
    addEventListener(name, fn) { inputEvents[name] = fn; },
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
  };
  const output = {
    result: undefined,
    replaceChildren(result) { this.result = result; },
    querySelectorAll() { return this.result?.buttons ?? []; },
  };
  const match = target => ({ content: { cloneNode: () => ({ buttons: target ? [{
    dataset: { readingHintTarget: String(target) },
    addEventListener(name, fn) { this[name] = fn; },
  }] : [] }) } });
  const references = {
    'input[name="episode"]': input, output,
    'template[data-reading-reference-missing]': match(),
    'template[data-reading-reference-invalid]': match(),
    'template[data-reading-reference-episode="54"]': match(59),
    'template[data-reading-reference-episode="84"]': match(96),
  };
  const form = {
    querySelector: selector => references[selector],
    addEventListener(name, fn) { formEvents[name] = fn; },
  };
  let active = true;
  bindReadingReferenceLookup({ querySelectorAll: () => [form] }, {
    currentSection: 84, canNavigate: () => active, onNavigate: dest => visits.push(dest),
  });
  const submit = () => formEvents.submit({ preventDefault() {} });
  assert.equal(input.value, '84');
  assert.equal(output.result, undefined);
  submit();
  const exit = output.result.buttons[0];
  assert.equal(exit.disabled, false);
  assert.deepEqual(visits, []);
  exit.click();
  active = false;
  exit.click();
  assert.deepEqual(visits, [96]);

  active = true;
  input.value = '54';
  inputEvents.input();
  assert.equal(output.result, undefined);
  submit();
  assert.equal(output.result.buttons[0].disabled, true);
  input.value = '1';
  submit();
  assert.deepEqual(output.result.buttons, []);
  inputEvents.input();
  input.value = '225';
  submit();
  assert.equal(input['aria-invalid'], 'true');
  assert.deepEqual(output.result.buttons, []);
});

test('mixed interior and exterior map labels navigate only to printed markers', () => {
  const f = fixture(), visits = [];
  let validation = '';
  f.input.setCustomValidity = value => { validation = value; };
  f.form.dataset = { readingMarkerList: '["S1","Z19","1A","12H"]', readingMarkerError: 'Choose a printed location.' };
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  for (const value of [' s1 ', 'z19', '1a', '12H']) { f.input.value = value; f.submit(); }
  assert.deepEqual(visits, ['S1','Z19','1A','12H']);
  for (const value of ['', 'S20', 'T1', '13A', '01A', '../S1']) { f.input.value = value; f.submit(); }
  assert.equal(validation, 'Choose a printed location.');
  assert.equal(visits.length, 4);
});

test('malformed printed-marker lists never fall through to numeric navigation', () => {
  const f = fixture(), visits = [];
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  for (const list of ['invalid', 'null', '{}', '[]', '[12]', '["S1","../"]']) {
    f.form.dataset = { readingMarkerList: list };
    f.input.value = '12'; f.submit();
  }
  assert.deepEqual(visits, []);
});

test('a printed codeword opens only its configured named entry', () => {
  const f = fixture(), visits = [];
  f.form.dataset = { readingMarkerList: '["MOSSYBRANCH"]' };
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: value => visits.push(value) });
  for (const value of ['NOTTHATWORD', '12', ' mossybranch ']) {
    f.input.value = value;
    f.submit();
  }
  assert.deepEqual(visits, ['MOSSYBRANCH']);
});

test('only explicit valid marker submissions navigate', () => {
  const f = fixture();
  const visits = [];
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  assert.deepEqual(visits, []);
  for (const invalid of ['', '0', '-1', '151', '12.5', '1e2', 'Infinity', 'NaN', '9007199254740993']) {
    f.input.value = invalid;
    f.submit();
  }
  assert.deepEqual(visits, []);
  f.input.value = ' 12 ';
  f.submit();
  assert.deepEqual(visits, [12]);
});

test('read-only and stale contexts cannot navigate', () => {
  const f = fixture();
  let active = false;
  const visits = [];
  bindReadingMapEntry(f.container, { canNavigate: () => active, onNavigate: n => visits.push(n) });
  assert.ok(f.input.disabled && f.button.disabled);
  f.submit();
  assert.deepEqual(visits, []);
  const g = fixture();
  active = true;
  bindReadingMapEntry(g.container, { canNavigate: () => active, onNavigate: n => visits.push(n) });
  active = false;
  g.submit();
  assert.deepEqual(visits, []);
});

test('lettered map markers retain their prefix and enforce numeric bounds', () => {
  const f = fixture();
  f.form.dataset = { readingMarkerPrefix: 'А' };
  f.input.max = '35';
  const visits = [];
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  f.input.value = '12';
  f.submit();
  f.form.dataset.readingMarkerPrefix = 'Б';
  f.input.value = '025';
  f.input.max = '25';
  f.submit();
  for (const value of ['26', '0', '-1', 'Б12', '1e1']) {
    f.input.value = value;
    f.submit();
  }
  assert.deepEqual(visits, ['А12', 'Б25']);
});

test('invalid map prefixes cannot produce arbitrary section IDs', () => {
  const f = fixture();
  const visits = [];
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  for (const prefix of [' ', 'A1', '<script>', '../', 'ABCDEFGHI', 'А-']) {
    f.form.dataset = { readingMarkerPrefix: prefix };
    f.submit();
  }
  assert.deepEqual(visits, []);
});

test('native validation and malformed bounds cannot be bypassed', () => {
  const f = fixture();
  const visits = [];
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  f.form.reportValidity = () => false;
  f.submit();
  f.form.reportValidity = () => true;
  for (const max of ['', 'NaN', '0', '3.5', 'Infinity']) {
    f.input.max = max;
    f.submit();
  }
  assert.deepEqual(visits, []);
});

test('manual map edges survive revisits without changing normal choice replacement', () => {
  const existing = [25,35];
  const data = { html: '<form class="reading-map-entry" data-reading-map-entry>', choices: [35,45] };
  assert.deepEqual(readingChoices(data, existing), [25,35,45]);
  assert.deepEqual(existing, [25,35]);
  assert.deepEqual(readingChoices({ html: '<p>Normal section</p>', choices: [45] }, existing), [45]);
  assert.deepEqual(readingChoices({ html: '<form data-reading-map-entry-extra>', choices: [45] }, existing), [45]);
  assert.deepEqual(readingChoices({ html: '<form data-reading-map-entry>' }, existing), existing);
  assert.deepEqual(readingChoices({ html: '<p>Map aside entry</p>', choices: [45] }, existing, true), [25,35,45]);
});

test('reading an episode with printed links retains recorded win and loss markers', () => {
  const data = { html: '<p>End or try another adventure</p>', choices: [3] };
  assert.deepEqual(readingChoices(data, [3, 0]), [3, 0]);
  assert.deepEqual(readingChoices(data, [7, -1]), [3, -1]);
  assert.deepEqual(readingChoices(data, [3, '0', '-1']), [3, 0, -1]);
  assert.deepEqual(readingChoices({ ...data, choices: [3, 0] }, [3, '0']), [3, 0]);
  assert.deepEqual(readingChoices(data, [3]), [3]);

  const previous = {
    graph: { 115: { choices: [3, 0] } },
    playthroughs: [{ startedAt: 100, path: [25, 115], completed: true, result: 'success', completedAt: 200 }],
  };
  const next = structuredClone(previous);
  next.graph[115].choices = readingChoices(data, previous.graph[115].choices);
  next.playthroughs.push({ startedAt: 300, path: [71, 115], completed: false, result: null });
  assert.equal(reconcileRunEndings(previous, next).size, 0);
  assert.deepEqual(next.playthroughs[0], previous.playthroughs[0]);
});

test('source codes map only to explicitly configured numeric destinations', () => {
  const f = fixture();
  f.input.max = '2359';
  f.form.dataset = { readingMarkerTargets: '{"1309":10,"1409":11}', readingMarkerError: 'Check the time.' };
  const visits = [];
  let validation = '';
  f.input.setCustomValidity = value => { validation = value; };
  let clear;
  f.input.addEventListener = (event, handler) => { if (event === 'input') clear = handler; };
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  for (const value of ['10', '1109', '2359']) {
    f.input.value = value;
    f.submit();
    assert.equal(validation, 'Check the time.');
    clear();
    assert.equal(validation, '');
  }
  for (const value of ['1309', '01409']) {
    f.input.value = value;
    f.submit();
  }
  assert.deepEqual(visits, [10, 11]);
});

test('invalid source-code maps never fall back to ordinary navigation', () => {
  const f = fixture();
  const visits = [];
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  for (const map of ['{', 'null', '12', '[]', '{"12":0}', '{"12":-1}', '{"12":"13"}', '{"12":1.5}', '{"12":9007199254740993}']) {
    f.form.dataset = { readingMarkerTargets: map };
    f.submit();
  }
  assert.deepEqual(visits, []);
});

test('lettered grid coordinates navigate only within the source map', () => {
  const f = fixture();
  f.form.dataset = { readingMarkerGrid: '{"rows":27,"columns":"ABCDEFGH"}', readingMarkerError: 'Check the map.' };
  const visits = [];
  let validation = '';
  f.input.setCustomValidity = value => { validation = value; };
  let clear;
  f.input.addEventListener = (event, handler) => { if (event === 'input') clear = handler; };
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  for (const value of ['', '0A', '01A', '28A', '1I', 'A1', '14', '1.5A', '1e2A', '../1A']) {
    f.input.value = value;
    f.submit();
    assert.equal(validation, 'Check the map.');
    clear();
  }
  assert.deepEqual(visits, []);
  for (let row = 1; row <= 27; row++) for (const column of 'ABCDEFGH') {
    f.input.value = ` ${row}${column.toLowerCase()} `;
    f.submit();
  }
  assert.equal(visits.length, 216);
  assert.equal(visits[0], '1A');
  assert.equal(visits.at(-1), '27H');
});

test('invalid grids and stale contexts cannot navigate or fall back to numeric markers', () => {
  const f = fixture();
  const visits = [];
  let active = true;
  bindReadingMapEntry(f.container, { canNavigate: () => active, onNavigate: n => visits.push(n) });
  f.input.value = '1A';
  for (const grid of ['{', 'null', '[]', '{"rows":0,"columns":"A"}', '{"rows":1.5,"columns":"A"}',
    '{"rows":1000000,"columns":"A"}', '{"rows":27,"columns":"AA"}', '{"rows":27,"columns":"a"}',
    '{"rows":27,"columns":12}', '{"rows":27,"columns":"../"}']) {
    f.form.dataset = { readingMarkerGrid: grid };
    f.submit();
  }
  f.form.dataset = { readingMarkerGrid: '{"rows":27,"columns":"ABCDEFGH"}' };
  active = false;
  f.submit();
  assert.deepEqual(visits, []);
});

test('irregular maps accept their printed locations without inventing missing cells', () => {
  const f = fixture();
  const markers = [...Array.from({ length: 15 }, (_, i) => [...'ABCDEFG'].map(c => `${i + 1}${c}`)).flat(),
    ...'30A 30B 30C 30D 31A 31B 31C 32A 32B 32C 33A 33B 33C 33D 34A 34B 34C 35A 35B 35C 35D 36A 36B 36C 36D 37A 37B 37C 37D 38A'.split(' ')];
  f.form.dataset = { readingMarkerGrid: JSON.stringify({ rows: 38, columns: 'ABCDEFG', markers }), readingMarkerError: 'Check the map.' };
  const visits = [];
  let validation = '';
  f.input.setCustomValidity = value => { validation = value; };
  bindReadingMapEntry(f.container, { canNavigate: () => true, onNavigate: n => visits.push(n) });
  for (const marker of markers) {
    f.input.value = marker.toLowerCase();
    f.submit();
  }
  assert.deepEqual(visits, markers);
  for (const marker of ['16A', '29A', '30E', '31D', '32D', '34D', '38B']) {
    f.input.value = marker;
    f.submit();
    assert.equal(validation, 'Check the map.');
  }
  assert.equal(visits.length, 135);
  for (const malformed of [null, '1A', { '1A': true }, []]) {
    f.form.dataset.readingMarkerGrid = JSON.stringify({ rows: 38, columns: 'ABCDEFG', markers: malformed });
    f.input.value = '1A';
    f.submit();
  }
  assert.equal(visits.length, 135);
});
