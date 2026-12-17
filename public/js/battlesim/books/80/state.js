// Saved-state access and compatibility; UI and persistence callbacks are injected.
export function createState(getContext, stateKey = 'sim80') {
// BEGIN EXTRACTED RULES
function _data() {
  const { currentPlaythrough } = getContext();

  const pt = currentPlaythrough();
  if (!pt) return null;
  if (!pt[stateKey]) {
    pt[stateKey] = {
      offensive: 0, defensive: 0, interactive: 0,
      life: 20, lifeInitial: 20,
      enemy: { name: '', offensive: 0, defensive: 0, interactive: 0, life: 0, lifeMax: 0 },
      roundsThisBattle: 0,
      log: [],
      history: [],
    };
  }
  const d = pt[stateKey];
  if (d.offensive === undefined) d.offensive = 0;
  if (d.defensive === undefined) d.defensive = 0;
  if (d.interactive === undefined) d.interactive = 0;
  if (d.life === undefined) d.life = 20;
  if (d.lifeInitial === undefined) d.lifeInitial = 20;
  if (!d.enemy) d.enemy = { name: '', offensive: 0, defensive: 0, interactive: 0, life: 0, lifeMax: 0 };
  if (d.enemy.interactive === undefined) d.enemy.interactive = 0;
  if (d.roundsThisBattle === undefined) d.roundsThisBattle = 0;
  if (!d.log) d.log = [];
  if (!d.history) d.history = [];
  return d;
}

function _appendLog(d, line) {

  d.log.push(line);
  if (d.log.length > 200) d.log.shift();
}

function _recordOutcome(d, outcome) {
  const { _enemyName } = getContext();

  d.history.push({ enemy: _enemyName(d), outcome, ts: Date.now() });
}
// END EXTRACTED RULES
  return { _data, _appendLog, _recordOutcome };
}
