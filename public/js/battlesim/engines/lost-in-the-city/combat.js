function countSide(flips, side) {
  return flips.filter(flip => flip === side).length;
}

export function tossCoins(count, random = Math.random) {
  return Array.from({ length: count }, () => random() < 0.5 ? 'heads' : 'tails');
}

export function resolveRound(rule, flips, { itemCheck = [], forcedWin = false } = {}) {
  const requiredChecks = rule.itemCheck ? 2 : 0;
  if (flips.length !== rule.coinsPerRound || itemCheck.length !== requiredChecks ||
      [...flips, ...itemCheck].some(flip => flip !== 'heads' && flip !== 'tails')) {
    throw new RangeError('Wrong number of coin flips or invalid coin face');
  }

  const heads = countSide(flips, 'heads');
  const tails = flips.length - heads;
  const favorableFlips = rule.winningSide === 'tails' ? tails : heads;
  const itemTails = countSide(itemCheck, 'tails');
  return {
    flips: [...flips],
    itemCheck: [...itemCheck],
    favorableFlips,
    won: forcedWin || favorableFlips > flips.length / 2,
    quartersLost: rule.quartersPerTail ? tails : 0,
    itemLost: itemTails === 2 ? 'last' : itemTails === 1 ? 'first' : null,
  };
}

export function summarizeCombat(rule, rounds, startingQuarters = 0) {
  const wins = rounds.filter(round => round.won).length;
  const favorableFlips = rounds.reduce((total, round) => total + round.favorableFlips, 0);
  const losses = rounds.length - wins;
  const lostEarly = rule.stopOnLoss && losses > 0;
  const finished = lostEarly || rounds.length >= rule.roundCount;
  const decisiveCount = rule.scoring === 'coins' ? favorableFlips : wins;
  const outcome = finished ? (lostEarly || decisiveCount < rule.required ? 'loss' : 'win') : null;
  const requestedLoss = rounds.reduce((total, round) => total + round.quartersLost, 0);
  const quartersLost = Math.min(startingQuarters, requestedLoss);
  const quartersAwarded = outcome === 'win' ? rule.quartersOnWin || 0 : 0;
  return {
    wins, losses, favorableFlips, finished, outcome, quartersLost, quartersAwarded,
    quarters: startingQuarters - quartersLost + quartersAwarded,
  };
}
