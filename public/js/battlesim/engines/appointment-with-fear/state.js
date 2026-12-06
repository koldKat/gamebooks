// Saved-state access and compatibility; UI and persistence callbacks are injected.
export function createState(getContext) {
// BEGIN EXTRACTED RULES
function _data() {
  const { definition, currentPlaythrough } = getContext();
  const stateKey = definition.stateKey;

  const pt = currentPlaythrough();
  if (!pt) return null;
  if (!pt[stateKey]) {
    pt[stateKey] = {
      player: {
        skill: 0, skillInitial: 0,
        stamina: 0, staminaInitial: 0,
        luck: 0, luckInitial: 0,
        heroPoints: 0,
        superPower: 'strength',
        attackModifier: 0,
        enemyWoundDamage: 2,
        forceLossAfterRounds: 0,
      },
      enemy: { name: '', skill: 0, stamina: 0, staminaMax: 0 },
      rolled: false,
      pendingLuckQueue: [],
      pendingSurrender: false,
      roundsThisBattle: 0,
      log: [],
      history: [],
    };
  }
  const d = pt[stateKey];
  if (d.rolled === undefined) d.rolled = false;
  if (!Array.isArray(d.pendingLuckQueue)) d.pendingLuckQueue = [];
  if (d.pendingSurrender === undefined) d.pendingSurrender = false;
  if (d.roundsThisBattle === undefined) d.roundsThisBattle = 0;
  if (!d.history) d.history = [];
  if (d.player.heroPoints === undefined) d.player.heroPoints = 0;
  if (d.player.superPower === undefined) d.player.superPower = 'strength';
  if (d.player.attackModifier === undefined) d.player.attackModifier = 0;
  if (d.player.enemyWoundDamage === undefined) d.player.enemyWoundDamage = 2;
  if (d.player.forceLossAfterRounds === undefined) d.player.forceLossAfterRounds = 0;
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
