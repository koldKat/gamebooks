export function setupShadowEncounter(d, encounter, rosterSize = encounter.roster.length) {
  const members = encounter.roster.slice(0, rosterSize).map(member => ({
    name: `${member.name} (§${encounter.section})`,
    skill: member.attack,
    stamina: member.hp ?? 1,
    staminaMax: member.hp ?? 1,
  }));
  const target = encounter.sequential ? 0 : Math.min(encounter.slot, members.length - 1);
  d.encounter = encounter;
  d.encounterRosterSize = rosterSize;
  d.encounterFinished = false;
  d.encounterOpeningDone = false;
  d.disarmMode = !!encounter.disarm;
  d.immuneToWounds = !!encounter.skull;
  d.voivodThrives = !!encounter.voivodThrives;
  d.voivodDefensive = !!encounter.spearDefence;
  d.groupFight = !!encounter.simultaneous;
  d.enemy = members.splice(target, 1)[0];
  d.sideEnemies = members;
  for (let i = 0; i < (encounter.extraAttacks ?? 0); i++) {
    d.sideEnemies.push({ name: d.enemy.name, skill: d.enemy.skill });
  }
}

// Saved-state access and compatibility; UI and persistence callbacks are injected.
export function createState(getContext) {
// BEGIN EXTRACTED RULES
function _data() {
  const { MAX_PROVISIONS, currentPlaythrough, stateKey = 'sim240' } = getContext();

  const pt = currentPlaythrough();
  if (!pt) return null;
  if (!pt[stateKey]) {
    pt[stateKey] = {
      player: {
        skill: 0, skillInitial: 0,
        stamina: 0, staminaInitial: 0,
        luck: 0, luckInitial: 0,
        provisionsLeft: 0,
        weapon: 'sword', armour: 'none', armourHitsLeft: 0,
        hasSpear: false, spearLifeForce: 0, spearRolled: false,
      },
      enemy: { name: '', skill: 0, stamina: 0, staminaMax: 0 },
      correctedCombatRules: true,
      groupFight: false,
      sideEnemies: [],
      disarmMode: false,
      immuneToWounds: false,
      voivodThrives: false,
      voivodDefensive: false,
      rolled: false,
      pendingLuckQueue: [],
      roundsThisBattle: 0,
      log: [],
      history: [],
    };
  }
  const d = pt[stateKey];
  if (d.rolled === undefined) d.rolled = false;
  if (!Array.isArray(d.pendingLuckQueue)) d.pendingLuckQueue = [];
  if (d.roundsThisBattle === undefined) d.roundsThisBattle = 0;
  if (!d.history) d.history = [];
  if (d.player.provisionsLeft === undefined) d.player.provisionsLeft = MAX_PROVISIONS;
  if (d.player.weapon === undefined) d.player.weapon = 'sword';
  if (d.player.armour === undefined) d.player.armour = 'none';
  if (d.player.armourHitsLeft === undefined) d.player.armourHitsLeft = 0;
  if (d.player.hasSpear === undefined) d.player.hasSpear = false;
  if (d.player.spearLifeForce === undefined) d.player.spearLifeForce = 0;
  if (d.player.spearRolled === undefined) d.player.spearRolled = false;
  if (d.groupFight === undefined) d.groupFight = false;
  if (!Array.isArray(d.sideEnemies)) d.sideEnemies = [];
  if (d.disarmMode === undefined) d.disarmMode = false;
  if (d.immuneToWounds === undefined) d.immuneToWounds = false;
  if (d.voivodThrives === undefined) d.voivodThrives = false;
  if (d.voivodDefensive === undefined) d.voivodDefensive = false;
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
