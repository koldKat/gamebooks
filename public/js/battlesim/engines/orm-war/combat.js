// The War of the Shadows: resolve the printed abstract combat rules.
const MODES = ['melee', 'firefight', 'vehicle', 'army'];
const integer = (value, min, max) => {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError('Invalid combat value');
  return value;
};

function actor(source, mode) {
  const name = String(source.name ?? '').trim();
  if (!name || name.length > 200) throw new RangeError('Invalid combatant');
  const common = {name, hp:integer(source.hp, 1, 1000000)};
  if (mode === 'army') return {
    ...common,
    infantry:integer(source.infantry, 0, 100000000),
    vehicles:integer(source.vehicles, 0, 100000000),
    shadows:integer(source.shadows, 0, 100000000),
    shadowCount:integer(source.shadowCount, 0, 1000000),
  };
  return {...common, stat:integer(source.stat, 0, 1000),
    power:mode === 'melee' ? 0 : integer(source.power, 0, 1000)};
}

export function validateDamageChart(chart) {
  if (!Array.isArray(chart) || !chart.length || chart.at(-1)?.minimum !== 0)
    throw new RangeError('Missing damage chart');
  for (const [index, row] of chart.entries()) {
    integer(row.minimum, 0, 100000000);
    integer(row.damage, 1, 1000);
    if (index && chart[index-1].minimum <= row.minimum) throw new RangeError('Unsorted damage chart');
  }
  return chart;
}

export function armyDamage(side, chart) {
  validateDamageChart(chart);
  const score = side.infantry + side.vehicles + side.shadows;
  return chart.find(row => score >= row.minimum).damage;
}

export function startOrmFight(mode, player, opponent, {chart = [], tieFirst = 'player'} = {}) {
  if (!MODES.includes(mode) || !['player','enemy'].includes(tieFirst)) throw new RangeError('Invalid combat mode');
  const you = actor(player, mode), enemy = actor(opponent, mode);
  if (mode === 'army') validateDamageChart(chart);
  const first = mode === 'army' && you.shadowCount !== enemy.shadowCount
    ? (you.shadowCount > enemy.shadowCount ? 'player' : 'enemy') : tieFirst;
  return {rulesVersion:1, mode, player:you, opponent:enemy,
    initial:{player:you.hp, opponent:enemy.hp}, chart:structuredClone(chart), first,
    status:'fighting', round:0, revision:0, events:[]};
}

export function validateOrmFight(fight) {
  if (!fight || fight.rulesVersion !== 1 || !MODES.includes(fight.mode)
      || !['fighting','win','loss','cancelled'].includes(fight.status)
      || !['player','enemy'].includes(fight.first) || !Array.isArray(fight.events))
    throw new RangeError('Invalid saved fight');
  for (const side of ['player','opponent']) {
    integer(fight[side].hp, 0, integer(fight.initial[side], 1, 1000000));
    actor({...fight[side], hp:fight.initial[side]}, fight.mode);
  }
  integer(fight.revision, 0, Number.MAX_SAFE_INTEGER-1);
  integer(fight.round, 0, Number.MAX_SAFE_INTEGER-1);
  if (fight.mode === 'army') validateDamageChart(fight.chart);
  return fight;
}

function outcome(fight) {
  if (fight.opponent.hp === 0) fight.status = 'win';
  else if (fight.player.hp === 0) fight.status = 'loss';
}

export function ormAction(original, action, roll = () => Math.floor(Math.random() * 6) + 1) {
  validateOrmFight(original);
  if (original.status !== 'fighting' || action.expectedRevision !== original.revision)
    throw new RangeError('Stale combat action');
  const fight = structuredClone(original);
  if (action.kind === 'cancel') fight.status = 'cancelled';
  else if (action.kind === 'round') {
    fight.round++;
    if (fight.mode === 'army') {
      const order = fight.first === 'player' ? ['player','opponent'] : ['opponent','player'];
      for (const side of order) {
        const target = side === 'player' ? 'opponent' : 'player';
        const damage = armyDamage(fight[side], fight.chart);
        fight[target].hp = Math.max(0, fight[target].hp - damage);
        fight.events.push({round:fight.round, side, damage, remaining:fight[target].hp});
        outcome(fight);
        if (fight.status !== 'fighting') break;
      }
    } else {
      const dice = action.dice ?? [roll(), roll()];
      if (!Array.isArray(dice) || dice.length !== 2) throw new RangeError('Two dice required');
      const [yourDie, enemyDie] = dice.map(value => integer(value, 1, 6));
      const playerTotal = fight.player.stat + fight.player.power + yourDie;
      const enemyTotal = fight.opponent.stat + fight.opponent.power + enemyDie;
      const damage = Math.abs(playerTotal - enemyTotal);
      const side = playerTotal === enemyTotal ? null : playerTotal > enemyTotal ? 'player' : 'opponent';
      if (side) {
        const target = side === 'player' ? 'opponent' : 'player';
        fight[target].hp = Math.max(0, fight[target].hp - damage);
      }
      fight.events.push({round:fight.round, side, dice:[yourDie,enemyDie], playerTotal, enemyTotal, damage});
      outcome(fight);
    }
  } else throw new RangeError('Unknown combat action');
  fight.events = fight.events.slice(-100);
  fight.revision++;
  return validateOrmFight(fight);
}
