const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { reconcileRunEndings } = require('../server/db/run-endings');

const source = fs.readFileSync(require('node:path').join(__dirname, '../server/routes/books.js'), 'utf8');
const handler = source.slice(source.indexOf('async function handleSaveState('), source.indexOf('async function handleResetBookProgress('));
const existing = { graph: { 1: { choices: [2] } }, playthroughs: [{ startedAt: 1, path: [1, 2] }], activePtIndex: 0 };
async function save(oldState, incoming, { partyMembers = [], rewarded = [], impersonating = false } = {}) {
  let response, writes = 0, fanouts = 0, saved;
  const deviceEvents = [];
  const rewardEvents = [];
  const credited = new Set();
  const context = vm.createContext({
    reconcileRunEndings,
    authenticate: async () => 1, isRequestImpersonating: () => impersonating,
    readBody: async () => incoming, send: (_res, status, body) => { response = { status, body }; },
    db: {
      getBookState: () => oldState,
      saveBookState: (_user, _book, value) => { writes++; saved = value; return true; },
      getBookContainerFields: () => null,
      processStateXp(userId) { if (rewarded.includes(userId)) credited.add(userId); },
      getProgressionSnapshot: userId => ({ normalXp: credited.has(userId) ? 10 : 0 }),
      getPartyForBook: () => ({ partyId: 13 }), getPartyMemberIds: () => partyMembers,
      fanOutState: () => { fanouts++; return [17]; },
    },
    ssePush() {}, feedPush() {}, bookStreamPush: (...args) => deviceEvents.push(args),
    userBadgePush: (id, payload) => rewardEvents.push([id, payload.type, payload.partyRewards]),
  });
  vm.runInContext(handler, context);
  await context.handleSaveState({ headers: { 'x-book-client': 'desktop' } }, {}, 868);
  return { response, writes, fanouts, saved, deviceEvents, rewardEvents };
}

test('party rewards notify only recipients whose progression changed', async () => {
  const options = { partyMembers: [17, 18], rewarded: [1, 17] };
  const incoming = { ...existing, graph: { ...existing.graph, 2: {} } };
  const result = await save(existing, incoming, options);
  assert.deepEqual(result.rewardEvents, [[17, 'badge_state_changed', true]]);
  const impersonated = await save(existing, incoming, { ...options, impersonating: true });
  assert.deepEqual(impersonated.rewardEvents, []);
});

test('failed-load empty saves cannot erase existing runs or fan out to a partner', async () => {
  for (const incoming of [{}, { graph: {}, playthroughs: [], positions: { 1: { x: 0, y: 0 } } }]) {
    const r = await save(existing, incoming);
    assert.equal(r.response.status, 409);
    assert.equal(r.writes, 0); assert.equal(r.fanouts, 0);
    assert.equal(r.deviceEvents.length, 0);
  }
});

test('mapped progress without runs is also protected from an empty save', async () => {
  const r = await save({ ...existing, playthroughs: [] }, { graph: {}, playthroughs: [] });
  assert.equal(r.response.status, 409); assert.equal(r.writes, 0);
});

test('ordinary moves and deleting the final run while keeping the map remain valid', async () => {
  for (const incoming of [existing, { ...existing, playthroughs: [], activePtIndex: null }]) {
    const r = await save(existing, incoming);
    assert.equal(r.response.status, 200); assert.equal(r.writes, 1); assert.equal(r.fanouts, 1);
    assert.deepEqual(r.deviceEvents[0].slice(0, 3), [1, 868, 'desktop']);
    assert.equal(r.deviceEvents[0][3].type, 'state_updated');
  }
});

test('deleting the only unmapped run requires its current identity and preserves other progress', async () => {
  const old = { ...existing, graph: {}, positions: { 1: { x: 4, y: 8 } }, charSheetTemplate: { fields: [] } };
  const deletion = await save(old, { deleteLastRunStartedAt: 1, positions: {} });
  assert.equal(deletion.response.status, 200);
  assert.equal(deletion.fanouts, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(deletion.saved)), { ...old, playthroughs: [], activePtIndex: null });
  for (const [state, request] of [
    [old, { playthroughs: [], graph: {} }],
    [old, { deleteLastRunStartedAt: 2 }],
    [existing, { deleteLastRunStartedAt: 1 }],
    [{ ...old, playthroughs: [...old.playthroughs, { startedAt: 2 }] }, { deleteLastRunStartedAt: 1 }],
  ]) {
    const refused = await save(state, request);
    assert.equal(refused.response.status, 409);
    assert.equal(refused.writes, 0);
    assert.equal(refused.fanouts, 0);
  }
});

test('new untouched books may save their initial empty layout', async () => {
  const empty = { graph: {}, playthroughs: [] };
  assert.equal((await save(empty, empty)).response.status, 200);
});

test('stale party saves preserve moved coordinates while accepting new node positions', async () => {
  const old = { ...existing, positions: { 1: { x: 500, y: 400 } } };
  const incoming = { ...existing, positions: { 1: { x: 0, y: 0 }, 2: { x: 30, y: 40 } } };
  const r = await save(old, incoming);
  assert.equal(r.response.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(r.saved.positions)), { 1: { x: 500, y: 400 }, 2: { x: 30, y: 40 } });
});
