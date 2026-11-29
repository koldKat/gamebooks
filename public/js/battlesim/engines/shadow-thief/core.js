import {applyOpeningFortune, applyRoundEffect, applySurprise} from './effects.js';
import {resolveDarksnakes} from './darksnakes.js';
import {mergeElementals, resolveBaelRound, resolveElementalRound} from './elementals.js';
import {checkReinforcements, resolveGroupRound} from './group.js';
import {applyStrategy, offenceSkill, outgoingDamage, resolveHeroOpening, shieldDamage} from './hero-effects.js';
import {resolveMountedExchange} from './mounted.js';

const DEFAULT_DAMAGE = 2;
const routes = (...values) => values.flat().filter(Boolean);
const copyFighter = fighter => fighter.mount ? {...fighter, mount: {...fighter.mount}} : {...fighter};
const groupModes = new Set(['hero-paired', 'one-boss', 'paired-one', 'minion-party']);

function rollScore(skill, roll) {
  const dice = [roll(6), roll(6)];
  return { dice, total: skill + dice[0] + dice[1] };
}

function bestAttack(skill, count, roll) {
  let best = rollScore(skill, roll);
  for (let attempt = 1; attempt < count; attempt++) {
    const next = rollScore(skill, roll);
    if (next.total > best.total) best = next;
  }
  return best;
}

function enemyDamage(rule, playerRoll, roll) {
  if (rule === 'sword-or-variable-knife' || rule === 'sword-or-fixed-knife') {
    if (roll(6) % 2 === 0) return DEFAULT_DAMAGE;
    return rule === 'sword-or-variable-knife' ? roll(6) : 3;
  }
  if (rule === 'bat-drain-on-player-double' && playerRoll.dice[0] === playerRoll.dice[1]) return 3;
  return DEFAULT_DAMAGE;
}

export function startFight(player, opponents, rules, roll) {
  if (!opponents.length || opponents.some(enemy => !Number.isFinite(enemy.endurance) || enemy.endurance <= 0)) {
    throw new RangeError('Choose at least one opponent with positive Endurance.');
  }
  const hasElementalAttack = rules.baelElementals?.some(ally => ally.endurance > 0 && ally.special);
  if ((rules.fortuneOpening || rules.doubleSurprise || rules.sagnorShield || hasElementalAttack)
      && !Number.isSafeInteger(player.fortune)) {
    throw new RangeError('Enter the current Fortune score.');
  }
  const vostede = rules.vostedeRole === 'ally' ? rules.ally : player;
  if ((rules.strategy || rules.heroicHit) && !Number.isSafeInteger(vostede?.fortune)) {
    throw new RangeError('Enter Vostede’s current Fortune score.');
  }
  const endurance = Math.max(0, player.endurance - (rules.openingEnduranceCost || 0));
  const paired = rules.mode === 'paired';
  const splitPair = paired || rules.mode === 'hero-paired' || rules.mode === 'ebony-arrow';
  if (splitPair && (!rules.ally || opponents.length !== 2)) {
    throw new RangeError('This encounter requires two guards and an ally.');
  }
  const fighter = {...copyFighter(player), endurance};
  const mounted = Boolean(fighter.mount || opponents.some(enemy => enemy.mount));
  if (mounted && (opponents.length !== 1 || paired)) {
    throw new RangeError('Mounted combat requires one opponent.');
  }
  for (const {mount} of [fighter, ...opponents]) {
    if (mount && (!Number.isInteger(mount.endurance) || mount.endurance < 0 ||
        !Number.isInteger(mount.aggression) || mount.aggression < 0)) {
      throw new RangeError('Enter the current mount Endurance and Aggression.');
    }
  }
  const opening = applyOpeningFortune(fighter, rules, roll);
  const lineup = opponents.map(copyFighter);
  const powers = rules.mode === 'bael' ? mergeElementals(fighter, rules.baelElementals) : null;
  const heroOpening = resolveHeroOpening(fighter, lineup, rules, roll);
  rules = heroOpening.rules;
  const ally = (splitPair || groupModes.has(rules.mode)) && rules.ally ? {...rules.ally} : null;
  const fight = {
    player: fighter,
    opponents: lineup,
    ally,
    assignedGuard: (rules.mode === 'paired' || rules.mode === 'hero-paired')
      ? rules.allyAssignment ?? (roll(6) % 2 ? 0 : 1) : null,
    rules,
    round: 0,
    streak: 0,
    playerWounds: 0,
    enemyWounds: 0,
    usedDoubles: [],
    outcome: null,
    routes: [],
    roundNote: opening,
    exchanges: [],
    ...(heroOpening.notes.length ? {openingNotes:heroOpening.notes} : {}),
    ...(rules.sagnorShield ? {shieldBlocks:0} : {}),
    ...(powers ? {powers} : {}),
    ...(rules.elemental ? {elemental:{...rules.elemental}} : {}),
    ...(rules.darksnakes ? {snakes:Array.from({length:rules.darksnakes.count}, (_, index) => ({
      name:rules.darksnakes.name + ' ' + (index + 1), skill:rules.darksnakes.skill, endurance:rules.darksnakes.endurance,
    }))} : {}),
  };
  if (rules.strategy) {
    const strategy = applyStrategy(fight, roll);
    if (strategy) fight.openingNotes = [...(fight.openingNotes ?? []), strategy];
  }
  settleRound(fight);
  if (!fight.outcome && rules.opponentDismounted && lineup[0].mount?.endurance === 0 &&
      opponents[0].mount.endurance > 0) {
    fight.outcome = 'dismounted';
    fight.routes = routes(rules.opponentDismounted);
  }
  return fight;
}

function exchange(fight, fighter, playerRoll, index, roll) {
  const { rules, round } = fight;
  const opponent = fight.opponents[index];
  const opening = round <= (rules.enemyOpeningRounds || 0) ? rules.enemyOpeningSkill : 0;
  const enemyRoll = bestAttack(opponent.skill + opening, opponent.attackRolls ?? rules.enemyAttackRolls, roll);
  const result = Math.sign(playerRoll.total - enemyRoll.total);
  const missed = result > 0 && rules.hitFailsOn?.includes(roll(6));
  return { fighter, opponent: index, playerRoll, enemyRoll, result, missed: Boolean(missed), damage: 0 };
}

function applyExchanges(fight, exchanges, preferredTarget, roll) {
  const wins = exchanges.filter(entry => entry.result > 0 && !entry.missed);
  const wound = wins.find(entry => entry.opponent === preferredTarget) || wins[0];
  for (const entry of exchanges) {
    const attacker = fight[entry.fighter];
    const opponent = fight.opponents[entry.opponent];
    if (entry === wound) {
      entry.damage = outgoingDamage(fight, entry.fighter, DEFAULT_DAMAGE, roll);
      opponent.endurance = Math.max(0, opponent.endurance - entry.damage);
      if (entry.fighter === 'player') fight.playerWounds++;
    } else if (entry.result < 0) {
      let damage = opponent.damage ?? fight.rules.enemyFixedDamage ??
        enemyDamage(fight.rules.damage, entry.playerRoll, roll);
      if (entry.fighter === 'player' && fight.elemental?.effect === 'soul-drain' && roll(6) % 2) damage++;
      entry.damage = entry.fighter === 'player' ? shieldDamage(fight, damage, roll) : damage;
      attacker.endurance = Math.max(0, attacker.endurance - entry.damage);
      if (entry.fighter === 'player') fight.enemyWounds++;
      if (fight.rules.damage === 'drain-skill') attacker.skill = Math.max(0, attacker.skill - 1);
    }
  }
}

function settleRound(fight) {
  const {rules, player, opponents, round, streak, playerWounds, enemyWounds} = fight;
  const defeated = opponents.every(enemy => enemy.endurance <= (rules.enemyStopAt || 0));
  const reachedStreak = rules.streakGoal && streak >= rules.streakGoal;
  const wonDuel = rules.firstToWounds && playerWounds >= rules.firstToWounds;
  const lostDuel = rules.firstToWounds && enemyWounds >= rules.firstToWounds;
  const late = (rules.strictWinRounds && round >= rules.strictWinRounds) ||
    (rules.fastWinThrough && round > rules.fastWinThrough);
  const atLimit = rules.roundLimit && round >= rules.roundLimit;
  if (player.endurance <= (rules.stopAt || 0) || lostDuel) {
    const allySurvives = groupModes.has(rules.mode) && fight.ally?.endurance > 0;
    if (allySurvives && !defeated) return;
    fight.outcome = 'lost';
    fight.routes = player.endurance === 0 && rules.firstToWounds ? []
      : routes(allySurvives ? rules.lossWithAlly ?? rules.loss : rules.loss);
  } else if (defeated || reachedStreak || wonDuel) {
    fight.outcome = 'won';
    const continuation = rules.returnToPrevious ? 'previous'
      : (fight.ally && !fight.ally.endurance ? rules.winWithoutAlly : null) ?? rules.win;
    const ambiguous = round === rules.ambiguousRound || (rules.returnToPrevious && round === rules.roundLimit);
    const delayed = rules.lateWin ?? rules.timeout;
    fight.ambiguous = Boolean(ambiguous);
    fight.routes = routes(reachedStreak && rules.streak,
      (defeated || wonDuel) && (!late || ambiguous) && continuation,
      (late || ambiguous) && delayed);
  } else if (atLimit) {
    fight.outcome = rules.timeoutCountsAsLoss ? 'lost' : 'timed-out';
    fight.routes = routes(rules.timeout);
  }
}

export function resolveRound(previous, preferredTarget, roll, {power, heroicHit} = {}) {
  if (previous.outcome) return previous;
  const fight = {
    ...previous,
    player: copyFighter(previous.player),
    opponents: previous.opponents.map(copyFighter),
    ally: previous.ally ? { ...previous.ally } : null,
    ...(previous.powers ? {powers:Object.fromEntries(Object.entries(previous.powers).map(
      ([type, state]) => [type, {...state}]))} : {}),
    ...(previous.elemental ? {elemental:{...previous.elemental}} : {}),
    ...(previous.snakes ? {snakes:previous.snakes.map(copyFighter)} : {}),
    round: previous.round + 1,
    exchanges: [],
    playerWounds: previous.playerWounds ?? 0,
    enemyWounds: previous.enemyWounds ?? 0,
    usedDoubles: [...(previous.usedDoubles ?? [])],
    roundNote: null,
  };
  const { rules, player, opponents, ally } = fight;
  if (rules.heroicHit) fight.roundHeroicHit = heroicHit ? rules.vostedeRole : null;
  if (Number.isFinite(player.fitness)) player.fitness = Math.max(0, player.fitness - 1);
  if (fight.snakes?.some(snake => snake.endurance > 0)) {
    fight.exchanges = resolveDarksnakes(fight, bestAttack, roll);
    settleRound(fight);
    return fight;
  }
  if (rules.mode === 'bael' || fight.elemental?.endurance > 0) {
    fight.exchanges = rules.mode === 'bael' ? resolveBaelRound(fight, power, bestAttack, roll)
      : resolveElementalRound(fight, bestAttack, roll);
    settleRound(fight);
    return fight;
  }
  if (rules.surpriseOpening && fight.round === 1) {
    fight.roundNote = applySurprise(fight, roll);
    settleRound(fight);
    return fight;
  }
  if (player.mount || opponents[0].mount) {
    const exchanges = resolveMountedExchange(player, opponents[0], rules, roll);
    if (exchanges) {
      fight.exchanges = exchanges;
      settleRound(fight);
      if (!fight.outcome) {
        const dismounted = player.mount?.endurance === 0 && previous.player.mount?.endurance > 0
          ? rules.playerDismounted
          : opponents[0].mount?.endurance === 0 && previous.opponents[0].mount?.endurance > 0
            ? rules.opponentDismounted : null;
        if (dismounted) {
          fight.outcome = 'dismounted';
          fight.routes = routes(dismounted);
        }
      }
      return fight;
    }
  }
  if (groupModes.has(rules.mode) || (rules.reinforcements && opponents.length > 1)) {
    fight.exchanges = resolveGroupRound(fight, bestAttack, roll);
    settleRound(fight);
    return fight;
  }
  const alive = opponents.map((enemy, index) => enemy.endurance > 0 ? index : -1).filter(index => index >= 0);
  const paired = ally?.endurance > 0;
  const targets = rules.mode === 'sequential' ? alive.slice(0, 1)
    : paired && alive.length > 1 ? [fight.assignedGuard] : alive;
  const playerRoll = bestAttack(player.skill + offenceSkill(rules), rules.playerAttackRolls, roll);
  const exchanges = targets.map(index => exchange(fight, 'player', playerRoll, index, roll));
  applyExchanges(fight, exchanges, preferredTarget, roll);
  if (paired) {
    // The ally's assignment comes from the start of the round.
    const allyTarget = alive.length === 1 ? alive[0] : 1 - fight.assignedGuard;
    if (opponents[allyTarget].endurance > 0) {
      const allyRoll = rollScore(ally.skill, roll);
      const allyExchange = exchange(fight, 'ally', allyRoll, allyTarget, roll);
      applyExchanges(fight, [allyExchange], allyTarget, roll);
      exchanges.push(allyExchange);
    }
  }
  fight.exchanges = exchanges;
  fight.streak = exchanges[0]?.result > 0 ? previous.streak + 1 : 0;
  if (player.endurance > 0) fight.roundNote ??= applyRoundEffect(fight, roll);
  settleRound(fight);
  if (!fight.outcome) fight.roundNote ??= checkReinforcements(fight, roll);
  return fight;
}
