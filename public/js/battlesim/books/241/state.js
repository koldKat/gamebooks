// Saved-state access and compatibility; UI and persistence callbacks are injected.
export function createState(getContext) {
// BEGIN EXTRACTED RULES
function _data() {
  const { MAX_PROVISIONS, currentPlaythrough, stateKey = 'sim241' } = getContext();

  const pt = currentPlaythrough();
  if (!pt) return null;
  if (!pt[stateKey]) {
    pt[stateKey] = {
      player: {
        skill: 0, skillInitial: 0,
        stamina: 0, staminaInitial: 0,
        luck: 0, luckInitial: 0,
        provisionsLeft: MAX_PROVISIONS,
      },
      enemy: { name: '', skill: 0, stamina: 0, staminaMax: 0 },
      rolled: false,
      pendingLuck: null,
      roundsThisBattle: 0,
      log: [],
      history: [],
    };
  }
  const d = pt[stateKey];
  if (d.rolled === undefined) d.rolled = false;
  if (d.pendingLuck === undefined) d.pendingLuck = null;
  if (d.roundsThisBattle === undefined) d.roundsThisBattle = 0;
  if (!d.history) d.history = [];
  if (d.player.provisionsLeft === undefined) d.player.provisionsLeft = MAX_PROVISIONS;
  return d;
}

function _notReady(d) {
 return !d.rolled; }

function _appendLog(d, line) {

  d.log.push(line);
  if (d.log.length > 200) d.log.shift();
}

function _recordOutcome(d, outcome) {
  const { _enemyName } = getContext();

  d.history.push({
    enemy: _enemyName(d), outcome,
    playerStamina: d.player.stamina, playerStaminaMax: d.player.staminaInitial,
    ts: Date.now(),
  });
}
// END EXTRACTED RULES
  return { _data, _notReady, _appendLog, _recordOutcome };
}

export function isSpectralFightActive(d) {
  return d.roundsThisBattle > 0 && !d.result && d.player.stamina > 0 &&
    (d.enemy.stamina > 0 || d.pendingLuck ||
      d.encounter?.rule === 'logic-dog' || d.encounter?.rule === 'grappler' && d.player.skill > 0 && d.enemy.skill > 0);
}

export function setupSpectralEncounter(d, row) {
  const encounter = row.stats?.spectralEncounter;
  d.encounter = encounter ?? null;
  d.opponents = encounter?.roster.map(enemy => ({
    name: enemy.name, skill: enemy.attack, stamina: enemy.hp ?? 0, staminaMax: enemy.hp ?? 0,
  })) ?? [];
  d.enemy = {
    ...(d.opponents[0] ?? { name: row.name, skill: row.attack ?? 0, stamina: row.hp ?? 0, staminaMax: row.hp ?? 0 }),
  };
  d.opponentIndex = 0;
  d.roundsThisBattle = 0;
  d.pendingLuck = null;
  d.pendingExchange = null;
  d.result = null;
  d.duelStartingStamina = null;
}

export function chooseSpectralOpponent(d, index) {
  d.opponents[d.opponentIndex] = { ...d.enemy };
  d.opponentIndex = index;
  d.enemy = { ...d.opponents[index] };
}
