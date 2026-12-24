import { arenaBoutOutcome, arenaOpponentTactic, resolveArmedExchange } from './combat.js';

export function finishArmedBout(data, now) {
  const { setup, player, opponentEndurance, playerLost, opponentLost } = data;
  const bout = arenaBoutOutcome(playerLost, opponentLost, player.endurance, opponentEndurance, setup.limit);
  if (bout !== 'win' && bout !== 'loss') return { ...data, bout };
  const history = data.history ?? [];
  const ts = Math.max(now, (history.at(-1)?.ts ?? 0) + 1);
  return { ...data, bout, history: [...history, {
    ts, enemy: setup.opponent.displayName, outcome: bout, result: bout,
  }].slice(-50) };
}

export function advanceArmedBout(before, setup, weapons, moves, now) {
  if (before?.bout) return before;
  const player = before?.player ?? setup.player;
  const result = resolveArmedExchange({
    player: { ...player, weapon: weapons.find(row => row.id === player.weapon) },
    opponent: { ...setup.opponent, weapon: weapons.find(row => row.id === setup.opponent.weapon) },
    ...moves, reserve: before?.reserve ?? 0, aggression: before?.aggression ?? setup.aggression,
  });
  const rounds = (before?.rounds ?? 0) + 1;
  return finishArmedBout({
    setup, rounds, nextTactic: result.code ? arenaOpponentTactic(result.aggression) : '',
    aggression: result.aggression, reserve: result.reserve,
    player: { ...player, endurance: Math.max(0, player.endurance - result.playerLoss) },
    opponentEndurance: Math.max(0, (before?.opponentEndurance ?? setup.opponent.endurance) - result.opponentLoss),
    playerLost: (before?.playerLost ?? 0) + result.playerLoss,
    opponentLost: (before?.opponentLost ?? 0) + result.opponentLoss,
    history: before?.history,
    log: [...(before?.log ?? []), { ...result, round: rounds }].slice(-100),
  }, now);
}

export function adjustArmedBout(before, adjustment, now) {
  if (!before?.rounds || before.bout) return before;
  const { loss, strength, agility, speed, aggression, reserve } = adjustment;
  const current = before.player;
  return finishArmedBout({
    ...before, aggression, reserve, nextTactic: arenaOpponentTactic(aggression),
    playerLost: before.playerLost + loss,
    player: {
      ...current, endurance: Math.max(0, current.endurance - loss),
      strength: current.strength + strength, agility: current.agility + agility, speed: current.speed + speed,
    },
    log: [...before.log, { adjustment: true, reserve, aggression, playerLoss: loss }].slice(-100),
  }, now);
}
