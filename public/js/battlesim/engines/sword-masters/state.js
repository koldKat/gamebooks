export function createState(context, stateKey) {
  function _data() {
    const { currentPlaythrough } = context();

    const pt = currentPlaythrough();
    if (!pt) return null;
    if (!pt[stateKey]) {
      pt[stateKey] = {
        player: { life: 0, lifeInitial: 0, skillDelta: 0 },
        enemy: { name: '', life: 0, lifeMax: 0 },
        roundsThisBattle: 0,
        log: [],
        history: [],
      };
    }
    const d = pt[stateKey];
    if (!d.player) d.player = { life: 0, lifeInitial: 0, skillDelta: 0 };
    if (d.player.skillDelta === undefined) d.player.skillDelta = 0;
    if (!d.enemy) d.enemy = { name: '', life: 0, lifeMax: 0 };
    if (d.roundsThisBattle === undefined) d.roundsThisBattle = 0;
    if (!d.log) d.log = [];
    if (!d.history) d.history = [];
    return d;
  }

  function _appendLog(d, line) {
    d.log.push(line);
    if (d.log.length > 200) d.log.shift();
  }

  function _notReady(d) {
    return d.player.lifeInitial <= 0 || d.enemy.lifeMax <= 0;
  }

  function _recordOutcome(d, outcome) {
    const { _enemyName } = context();

    d.history.push({
      enemy: _enemyName(d), outcome,
      playerLife: d.player.life, playerLifeMax: d.player.lifeInitial,
      ts: Date.now(),
    });
  }

  return { _data, _appendLog, _notReady, _recordOutcome };
}
