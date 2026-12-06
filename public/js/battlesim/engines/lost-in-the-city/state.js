import { resolveRound, summarizeCombat, tossCoins } from './combat.js';

export const customRule = Object.freeze({ section: '', roundCount: 3, coinsPerRound: 3, required: 2, majority: true });
export const initialState = () => ({ preset: '', quarters: 0, fight: null, history: [] });

export function startFight(state, rule, { name, allowWeapon, bypass = false } = {}) {
  state.fight = {
    rule, name, startingQuarters: state.quarters, rounds: [], pending: null,
    noWeapon: !allowWeapon, bypass: bypass && !!rule.cloakBypass,
    extraRounds: false, recorded: false,
  };
}

export function activeRule(fight) {
  if (!fight.extraRounds) return fight.rule;
  const rule = fight.rule;
  const roundCount = rule.roundCount + 2;
  const required = rule.scoring === 'coins'
    ? Math.floor(roundCount * rule.coinsPerRound / 2) + 1
    : rule.majority ? Math.floor(roundCount / 2) + 1 : rule.required;
  return { ...rule, roundCount, required };
}

export function fightResult(fight) {
  const rule = activeRule(fight);
  const result = summarizeCombat(rule, fight.rounds, fight.startingQuarters);
  if (fight.noWeapon || fight.bypass) {
    return { ...result, outcome: fight.bypass ? 'escape' : 'loss', finished: true };
  }
  return result;
}

export function rollRound(fight, random = Math.random) {
  if (fight.pending || fightResult(fight).finished) return false;
  const rule = activeRule(fight);
  fight.pending = {
    flips: tossCoins(rule.coinsPerRound, random),
    itemCheck: rule.itemCheck ? tossCoins(2, random) : [],
  };
  return true;
}

export function allyAvailable(fight) {
  return !!fight.rule.allyOnce && fight.rounds.every(round => !round.allyUsed);
}

export function acceptRound(fight, useAlly = false, forceWin = false) {
  if (!fight.pending || fightResult(fight).finished) return false;
  const rule = activeRule(fight);
  const { flips, itemCheck } = fight.pending;
  const natural = resolveRound(rule, flips, { itemCheck });
  const allyUsed = !natural.won && !forceWin && useAlly && allyAvailable(fight);
  const next = allyUsed || forceWin ? { ...natural, won: true } : natural;
  fight.rounds.push({ ...next, allyUsed, forcedWin: forceWin });
  fight.pending = null;
  return true;
}

export function canExtend(fight) {
  return !fight.recorded && !fight.extraRounds && !fight.noWeapon && !fight.rule.stopOnLoss &&
    fightResult(fight).outcome === 'loss';
}

export function rollLoot(fight, random = Math.random) {
  if (!fight.rule.postVictoryLoot || fight.loot || fightResult(fight).outcome !== 'win') return false;
  fight.loot = tossCoins(3, random);
  return true;
}

export function rememberResult(state, now = Date.now()) {
  const fight = state.fight;
  const result = fightResult(fight);
  if (!result.finished || fight.recorded) return false;
  state.quarters = result.quarters;
  fight.recorded = true;
  if (fight.rounds.length && result.outcome !== 'escape') {
    state.history.push({
      ts: Math.max(now, (state.history.at(-1)?.ts ?? 0) + 1), outcome: result.outcome,
      section: fight.rule.section, enemy: fight.name, rounds: fight.rounds.length,
    });
  }
  return true;
}
