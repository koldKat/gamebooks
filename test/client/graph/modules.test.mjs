import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { COLORS } from '../../../public/js/core/constants.js';
import { isSectionMapped, state } from '../../../public/js/core/state.js';
import { terminalChoiceOutline } from '../../../public/js/graph/helpers.js';

const dir = new URL('../../../public/js/graph/', import.meta.url);
test('graph modules remain acyclic and never back-import their facade', () => {
  const modules = new Map(readdirSync(dir).filter(n => n.endsWith('.js')).map(n => [n, readFileSync(new URL(n, dir), 'utf8')]));
  const visiting = new Set(), visited = new Set();
  function visit(name) {
    assert.ok(!visiting.has(name), `cycle through ${name}`); if (visited.has(name)) return;
    visiting.add(name);
    for (const match of modules.get(name).matchAll(/(?:import|export) .* from '([^']+)';/g)) {
      assert.notEqual(match[1], '../graph.js'); if (!match[1].startsWith('./')) continue;
      const dependency = match[1].slice(2); assert.ok(modules.has(dependency)); visit(dependency);
    }
    visiting.delete(name); visited.add(name);
  }
  for (const name of modules.keys()) visit(name);
});

test('ending outlines remain visible on visited and current nodes on desktop and mobile', async t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });
  const { nodeColor } = await import('../../../public/js/graph/appearance.js');
  const original = { graph: state.graph, playthroughs: state.playthroughs, activePtIndex: state.activePtIndex };
  const mobile = vm.createContext({ COLORS, state, isSectionMapped, terminalChoiceOutline, createNodeShapeRenderer() {} });
  const code = readFileSync(new URL('../../../public/mobile/js/graph-view.js', import.meta.url), 'utf8');
  vm.runInContext(code.replace(/^import[\s\S]*?;$/gm, '').replace(/^export /gm, ''), mobile);
  try {
    state.graph = { 21: { choices: [19, '-1'] }, 19: { choices: [0] }, 8: { choices: [0, -1], battle: true } };
    state.playthroughs = [{ path: [1, 21, 19] }];
    state.activePtIndex = 0;
    const expected = [
      [21, COLORS.visitedRun.background, COLORS.deathOutline.border],
      [19, COLORS.current.background, COLORS.victoryOutline.border],
      [8, COLORS.bothOutline.background, COLORS.bothOutline.border],
    ];
    for (const [id, background, border] of expected) {
      const mobileColor = vm.runInContext(`_nodeColor(${id}, 1, 19, new Set([1, 21, 19]), null, null)`, mobile);
      for (const color of [nodeColor(id), mobileColor]) {
        assert.equal(color.background, background);
        assert.equal(color.border, border);
        assert.equal(color.hover.border, border);
      }
    }
  } finally {
    Object.assign(state, original);
  }
});
