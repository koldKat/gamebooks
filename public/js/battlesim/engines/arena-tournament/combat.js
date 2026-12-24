// Arena, episodes 61–93. Scores belong to one bout, independently of story progress.
export const STYLE_GROUPS = Object.freeze([
  ['kyokushin', 'muayThai', 'kickboxing'],
  ['wingChun', 'savate', 'taekwondo'],
  ['aikido', 'judo', 'hungGar'],
]);

const MOVES = {
  power: { tactic: 'attack', attributes: ['strength', 'strength'], bonus: [3, 1, 0] },
  reach: { tactic: 'attack', attributes: ['strength', 'speed'], bonus: [1, 3, 0] },
  counter: { tactic: 'attack', attributes: ['strength', 'speed'], bonus: [0, 1, 3] },
  block: { tactic: 'defence', attributes: ['strength', 'martialArts'], bonus: [2, 0, 0] },
  evade: { tactic: 'defence', attributes: ['speed', 'martialArts'],
    styles: { savate: 2, taekwondo: 2, wingChun: 2, hungGar: 2 } },
  slip: { tactic: 'defence', attributes: ['agility', 'martialArts'],
    styles: { aikido: 3, judo: 3, hungGar: 3, wingChun: 3 } },
  probe: { tactic: 'feint', attributes: ['speed', 'agility'] },
  lure: { tactic: 'feint', attributes: ['speed', 'martialArts'] },
  disguise: { tactic: 'feint', attributes: ['agility', 'martialArts'] },
};

const OPPONENT_TOTALS = {
  power: ['strength', 'strength'],
  guard: ['strength', 'speed'],
  speed: ['agility', 'speed'],
};

const EXCHANGES = {
  attack: {
    attack: { compare: 'power', win: ['win', 3], loss: ['loss', 1], penalties: 'exchange' },
    defence: { compare: 'guard', win: ['win', 5], loss: ['loss', 2], penalties: 'counter' },
    feint: { compare: 'speed', win: ['win', 4], loss: ['loss', 1] },
  },
  defence: {
    attack: { compare: 'power', win: ['win', 5], loss: ['loss', 1], penalties: 'guard' },
    defence: { result: ['draw', 1] },
    feint: { result: ['loss', 2] },
  },
  feint: {
    attack: { compare: 'speed', win: ['draw', 3], loss: ['loss', 1], penalties: 'feint' },
    defence: { compare: 'speed', win: ['draw', 1], loss: ['loss', 2] },
    feint: { compare: 'speed', win: ['draw', 1], loss: ['draw', 3], tie: ['draw', null] },
  },
};

export function scoreArenaMove(player, moveId, encounter = {}) {
  const move = MOVES[moveId];
  if (!move) throw new RangeError('Unknown Arena move');
  const mainStyle = player.mainStyle;
  const styleGroup = STYLE_GROUPS.findIndex(group => group.includes(mainStyle));
  const base = move.attributes.reduce((total, stat) => {
    if (stat === 'strength' && encounter.strengthStyle && encounter.strengthStyle === mainStyle) {
      return total + player[stat] + encounter.strengthBonus;
    }
    return total + player[stat];
  }, 0);
  const styleBonus = move.styles?.[mainStyle] ?? move.bonus?.[styleGroup] ?? 0;
  const modifier = encounter.scoreModifier;
  let encounterBonus = 0;
  if (modifier && (modifier.tactic === 'all' || modifier.tactic === move.tactic)) {
    if (mainStyle === modifier.style) encounterBonus = modifier.main;
    else if (player.knownStyles?.includes(modifier.style)) encounterBonus = modifier.known;
  }
  return base + styleBonus + encounterBonus;
}

export function resolveArenaRound({ player, opponent, moveId, tacticNumber, record, pact = false }) {
  if (record.wins >= 3 || record.losses >= 3 || record.rounds >= 6 || player.endurance <= 0) {
    throw new RangeError('Arena bout has ended');
  }
  const rounds = record.rounds + 1;
  if (rounds === 6) {
    return {
      player, record: { ...record, rounds }, outcome: 'unscored', bout: 'draw',
      nextTactic: null, playerTotal: null, opponentTotal: null,
    };
  }
  const move = MOVES[moveId];
  const opponentTactic = Number.isInteger(tacticNumber)
    ? ['attack', 'attack', 'defence', 'defence', 'feint', 'feint'][tacticNumber - 1]
    : null;
  if (!move || !opponentTactic) throw new RangeError('Invalid Arena round setup');
  const exchange = EXCHANGES[move.tactic][opponentTactic];
  const playerTotal = scoreArenaMove(player, moveId, opponent);
  const opponentTotal = exchange.compare
    ? OPPONENT_TOTALS[exchange.compare].reduce((total, stat) => total + opponent[stat], 0)
    : null;
  const result = exchange.result ?? (playerTotal > opponentTotal ? exchange.win
    : playerTotal < opponentTotal ? exchange.loss : exchange.tie);
  // The printed comparisons describe greater and lower scores only.
  if (!result) {
    return { player, record, outcome: 'unspecified', bout: null, nextTactic: null, playerTotal, opponentTotal };
  }
  const [outcome, nextTactic] = result;
  const wins = record.wins + Number(outcome === 'win');
  const losses = record.losses + Number(outcome === 'loss');
  let enduranceLoss = 0;
  let attributeLoss = 0;
  if (outcome === 'loss') {
    switch (exchange.penalties) {
      case 'exchange':
        enduranceLoss = opponentTotal - playerTotal;
        attributeLoss = 2;
        break;
      case 'guard':
        enduranceLoss = opponent.strength;
        attributeLoss = losses < 3 ? 3 : 0;
        break;
      case 'counter':
        enduranceLoss = losses === 3 ? 2 : 0;
        attributeLoss = losses < 3 ? 1 : 0;
        break;
      case 'feint':
        enduranceLoss = 2;
        break;
    }
  }
  const endurance = Math.max(0, player.endurance - enduranceLoss / (pact ? 2 : 1));
  const updatedPlayer = {
    ...player, endurance,
    strength: player.strength - attributeLoss,
    agility: player.agility - attributeLoss,
    speed: player.speed - attributeLoss,
  };
  const bout = endurance === 0 || losses === 3 ? 'loss' : wins === 3 ? 'win' : null;
  return {
    player: updatedPlayer, record: { rounds, wins, losses }, outcome, bout,
    nextTactic: bout ? null : nextTactic, playerTotal, opponentTotal,
  };
}
