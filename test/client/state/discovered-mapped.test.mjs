import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { discoveredSectionsFor, mappedCountFor, saveState, setCurrentBookId, state } from '../../../public/js/core/state.js';
import sectionCounts from '../../../server/db/reading-section-counts.js';

describe('discoveredSectionsFor', () => {
  test('always includes the start section, even with an empty graph', () => {
    const set = discoveredSectionsFor({}, [], 1);
    assert.deepEqual([...set], [1]);
  });

  test('falls back to section 1 for an invalid start section', () => {
    const set = discoveredSectionsFor({}, [], null);
    assert.deepEqual([...set], [1]);
  });

  test('includes every graph node key and every non-terminal choice target', () => {
    const graph = {
      1: { choices: [2, 3] },
      2: { choices: [-1] },      // death - excluded
      3: { choices: [0] },       // win - excluded
    };
    const set = discoveredSectionsFor(graph, [], 1);
    assert.deepEqual([...set].sort((a, b) => a - b), [1, 2, 3]);
  });

  test('includes every non-terminal section visited by any playthrough path', () => {
    const playthroughs = [
      { path: [1, 4, 5] },
      { path: [1, 4, -1] }, // trailing death sentinel excluded
    ];
    const set = discoveredSectionsFor({}, playthroughs, 1);
    assert.deepEqual([...set].sort((a, b) => a - b), [1, 4, 5]);
  });

  test('alphanumeric section ids pass through untouched', () => {
    const graph = { A5B: { choices: ['C1'] } };
    const set = discoveredSectionsFor(graph, [], 1);
    assert.ok(set.has('A5B'));
    assert.ok(set.has('C1'));
  });

  test('a numeric-looking string choice target collapses into its number-typed twin, not a duplicate entry', () => {
    // Section 5 is both a real graph key (number 5, via parseSecId) and a
    // choice target written as the string "5" - these must resolve to one
    // Set entry, not two, or any consumer that renders one node per Set
    // member (mobile's graph-view.js among them) draws it twice.
    const graph = {
      1: { choices: ['5'] },
      5: { choices: [] },
    };
    const set = discoveredSectionsFor(graph, [], 1);
    const fives = [...set].filter(id => id === 5 || id === '5');
    assert.deepEqual(fives, [5]);
  });

  test('a string-typed terminal sentinel in choices is excluded, not added as a fake section', () => {
    const graph = { 1: { choices: ['-1', '0'] } };
    const set = discoveredSectionsFor(graph, [], 1);
    assert.deepEqual([...set], [1]);
  });
});

test('the first arrival saves the planned section as mapped and preserves its choices', async t => {
  let saved;
  t.mock.method(globalThis, 'fetch', async (_url, { body }) => {
    saved = JSON.parse(body);
    return new Response(null, { status: 204 });
  });
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
  globalThis.window = new EventTarget();
  t.after(() => {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
    delete globalThis.window;
    setCurrentBookId(null);
    delete state.graph[19];
    state.playthroughs.pop();
  });
  state.graph[19] = { discovered: true, planned: true, choices: [90, 130] };
  state.playthroughs.push({ path: [1, 19] });
  setCurrentBookId(3558);
  await saveState();
  assert.deepEqual(saved.graph[19], { choices: [90, 130] });
  assert.deepEqual(state.graph[19], { choices: [90, 130] });
});

describe('mappedCountFor', () => {
  test('an unnumbered reading entry remains drawable but does not inflate progress', () => {
    const graph = { prologue: { choices: [20, 140] }, 20: { choices: [] } };
    const paths = [{ path: ['prologue', 20] }];
    assert.equal(discoveredSectionsFor(graph, paths, 'prologue').has('prologue'), true);
    assert.deepEqual([...discoveredSectionsFor(graph, paths, 'prologue', ['prologue'])], [20, 140]);
    assert.equal(mappedCountFor(graph), 2);
    assert.equal(mappedCountFor(graph, ['prologue']), 1);
    assert.equal(graph.prologue.choices.length, 2);
  });
  test('counts a node as mapped once it has a choice recorded', () => {
    const graph = { 1: { discovered: true, choices: [2] } };
    assert.equal(mappedCountFor(graph), 1);
  });

  test('does not count a discovered-but-unexplored node with no choices/portals', () => {
    const graph = { 1: { discovered: true, choices: [] } };
    assert.equal(mappedCountFor(graph), 0);
  });

  test('saving planned choices keeps the section discovered and out of mapped totals', () => {
    const graph = { 19: { discovered: true, planned: true, choices: [90, 130] } };
    assert.ok(discoveredSectionsFor(graph, []).has(19));
    assert.equal(mappedCountFor(graph), 0);
    assert.equal(sectionCounts.isMappedGraphNode(graph[19]), false);
  });

  test('a stale snapshot cannot remap a planned section, but arrival can', () => {
    const previous = { graph: { 14: { discovered: true, planned: true, choices: [19] } } };
    const next = { graph: { 14: { choices: [19, 21] } }, playthroughs: [{ path: [1, 4] }] };
    assert.equal(sectionCounts.reconcilePlannedSections(previous, next), true);
    assert.deepEqual(next.graph[14], { discovered: true, planned: true, choices: [19, 21] });
    assert.equal(sectionCounts.isMappedGraphNode(next.graph[14]), false);

    next.playthroughs[0].path.push(14);
    assert.equal(sectionCounts.reconcilePlannedSections(previous, next), true);
    assert.deepEqual(next.graph[14], { choices: [19, 21] });
    assert.equal(sectionCounts.isMappedGraphNode(next.graph[14]), true);
  });

  test('unvisited ending hints do not count until the section is actually mapped', () => {
    const graph={1:{discovered:true,choices:[-1]},2:{discovered:true,choices:['0']},3:{choices:[0]}};
    assert.equal(mappedCountFor(graph),1);
    graph[1].discovered=false;graph[2].discovered=false;
    assert.equal(mappedCountFor(graph),3);
  });

  test('counts a portal-only node as mapped even with zero choices', () => {
    const graph = { 1: { discovered: true, choices: [], portals: [{ to: 2 }] } };
    assert.equal(mappedCountFor(graph), 1);
  });

  test('a node the player has actually visited (discovered: false) counts even with no choices yet', () => {
    // Matches the source's own filter: !discovered is itself sufficient.
    const graph = { 1: { discovered: false, choices: [] } };
    assert.equal(mappedCountFor(graph), 1);
  });

  test('empty graph counts as zero', () => {
    assert.equal(mappedCountFor({}), 0);
    assert.equal(mappedCountFor(null), 0);
  });

  test('server and client agree on visited nodes, ending hints, real links and portals', () => {
    for(const discovered of [true,false,undefined]) for(const choices of [[],[0],[-1],['0','-1'],[2],['A1']]) {
      for(const portals of [[],[{to:2}]]) {
        const node={discovered,choices,portals};
        assert.equal(mappedCountFor({1:node}),sectionCounts.isMappedGraphNode(node)?1:0);
      }
    }
  });
});
