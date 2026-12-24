const copy = {
  title: 'Battle Simulator: Arena', hero: 'Your gladiator',
  strength: 'Strength', agility: 'Agility', speed: 'Speed', martialArts: 'Martial arts', endurance: 'Endurance',
  mainStyle: 'Primary fighting style', knownOne: 'First known style', knownTwo: 'Second known style', none: 'None',
  kyokushin: 'Kyokushin Karate', muayThai: 'Muay Thai', kickboxing: 'Kickboxing', wingChun: 'Wing Chun Kuen',
  savate: 'Savate', taekwondo: 'Taekwondo', aikido: 'Aikido', judo: 'Judo', hungGar: 'Hung Gar',
  pact: 'You made a pact with this opponent', move: 'Your move', tactic: 'Opponent tactic',
  attack: 'attack', defend: 'defence', feint: 'feint', tacticOption: '{n} · {name}',
  power: 'Power attack', reach: 'Long-range attack', counter: 'Counterattack',
  block: 'Hard block', evade: 'Evade', slip: 'Slip past',
  probe: 'Probing feint', lure: 'Deceptive feint', disguise: 'Feign defence',
  advance: 'Resolve round', reset: 'New bout', history: 'Bout history',
  opponent: 'Opponent', ready: 'Enter the combat stats and choose the moves for this round.',
  invalid: 'Check the scores and choose a different style in each slot.',
  unspecified: 'Both scores are {n}. The book gives no outcome for this exact tie.',
  chooseTactic: 'Drawn round. The book gives no next tactic for these scores.',
  totals: 'Rounds: {n} · Wins: {wins} · Losses: {losses} · Endurance: {endurance} · Strength: {strength} · Agility: {agility} · Speed: {speed}',
  round: 'Round {n}: {result}', win: 'Win', loss: 'Loss', draw: 'Draw', unscored: 'Unscored',
};

export default Object.fromEntries(Object.entries(copy).map(([key, value]) => ['battlesim.arena.' + key, value]));
