import { startFight } from '../../engines/fighting-fantasy/core.js';

// Project a legacy fight into the shared engine. Only a simulator action saves the new layout.
export function normalizeSavedState(saved) {
  if (!saved.player || Object.hasOwn(saved, 'character')) return saved;
  const { player, enemy, rolled, roundsThisBattle, pendingLuck } = saved;
  const character = rolled ? {
    skill:player.skill, skillInitial:Math.max(1, player.skillInitial, player.skill),
    stamina:player.stamina, staminaInitial:Math.max(1, player.staminaInitial, player.stamina),
    luck:player.luck, luckInitial:Math.max(1, player.luckInitial, player.luck),
    gold:0, provisions:player.provisionsLeft ?? 0, potion:'skill', potionUses:0,
    bloodPoints:10, faith:0, allyStamina:9, arrows:0, attackModifier:0, nextFightPenalty:0, items:{},
  } : null;
  const maximum = Math.max(enemy?.staminaMax ?? 0, enemy?.stamina ?? 0);
  const opponent = maximum ? {name:enemy.name || 'Opponent', skill:enemy.skill, stamina:maximum} : null;
  const history = saved.history ?? [];
  const log = (saved.log ?? []).map(line => String(line).replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, entity) =>
      ({amp:'&',lt:'<',gt:'>',quot:'"', '#39':"'"})[entity]));
  const setup = opponent ? {section:'custom', opponents:[opponent]} : {};
  let fight = null;
  if (character && opponent && roundsThisBattle > 0) {
    const active = character.stamina > 0 && enemy.stamina > 0;
    if (active) {
      // The old engine already subtracted two points while asking about Luck.
      // Restore that wound before handing the pending roll to the shared engine.
      const incoming = pendingLuck === 'enemy-hit';
      const outgoing = pendingLuck === 'player-hit';
      const remaining = enemy.stamina + (outgoing ? 2 : 0);
      if (incoming) {
        character.stamina += 2;
        character.staminaInitial = Math.max(character.staminaInitial, character.stamina);
      }
      fight = startFight(character, null, {opponents:[{...opponent, stamina:remaining}]});
      fight.enemies[0].initialStamina = Math.max(remaining, maximum);
      fight.config.label = opponent.name;
      if (incoming || outgoing) fight.pending = {direction:incoming?'incoming':'outgoing',enemy:0,damage:2};
    } else {
      fight = {rulesVersion:1,config:{label:opponent.name},character,enemies:[
        {...opponent,stamina:enemy.stamina,initialStamina:maximum},
      ],status:character.stamina ? 'win' : 'loss',target:0,pending:null,recorded:true,destination:null};
    }
    fight.round = roundsThisBattle;
    fight.events = [];
  }
  return {character,setup,fight,history,log};
}

// Saved-state access and compatibility; UI and persistence callbacks are injected.
export function createState(getContext) {
// BEGIN EXTRACTED RULES
function _data() {
  const { currentPlaythrough } = getContext();

  const pt = currentPlaythrough();
  if (!pt) return null;
  if (!pt.sim254) {
    pt.sim254 = {
      player: {
        skill: 0, skillInitial: 0,
        stamina: 0, staminaInitial: 0,
        luck: 0, luckInitial: 0,
        provisionsLeft: 12,
      },
      enemy: { name: '', skill: 0, stamina: 0, staminaMax: 0 },
      rolled: false,
      pendingLuck: null,
      roundsThisBattle: 0,
      log: [],
      history: [],
    };
  }
  const d = pt.sim254;
  if (d.rolled === undefined) d.rolled = false;
  if (d.pendingLuck === undefined) d.pendingLuck = null;
  if (d.roundsThisBattle === undefined) d.roundsThisBattle = 0;
  if (!d.history) d.history = [];
  if (d.player.provisionsLeft === undefined) d.player.provisionsLeft = 0;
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
