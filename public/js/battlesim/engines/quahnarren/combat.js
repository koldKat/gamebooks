// Resolve Quahnarren combat and keep each opponent's Battle Box independent.

export const statKeys = ['expertise', 'armour', 'perception', 'health'];
const playerMark = 'X';
const enemyMark = '/';
const defaultDie = () => 1 + Math.floor(Math.random() * 6);
function total(dice, size) {
  let sum = 0;
  for (let i = 0; i < size; i++) sum += dice();
  return sum;
}

function fighter(input) {
  const stats = Object.fromEntries(statKeys.map(key => [key, input[key]]));
  if (statKeys.some(key => !Number.isSafeInteger(stats[key]) || stats[key] < 0 || stats[key] > 10000)
      || !stats.health) throw new RangeError('Invalid combat stats');
  return stats;
}

function report(fight, kind, details = {}) {
  fight.log.push({kind, opponent: fight.active, ...details});
  if (fight.log.length > 200) fight.log.shift();
}

function damage(target, amount) {
  target.health = Math.max(0, target.health - amount);
}

export function startFight(setup, dice = defaultDie) {
  if (!setup.opponents.length || setup.opponents.length > 20) throw new RangeError('Invalid opponent count');
  const rule = setup.rules ?? {};
  const player = fighter(setup.player);
  const opponents = setup.opponents.map(entry => ({...fighter(entry), name: entry.name, openingHealth: entry.health,
    sequence: [], spentThrough: -1, streak: 0, hits: 0, charging: false, firstStrike: null}));
  const fight = {player, opponents, active: 0, rounds: 0, status: 'fighting', decision: false,
    assistanceUsed: false, section: setup.section, name: setup.name, alternate: setup.alternate, rule, log: []};
  const openingDie = rule.openingRoll ? dice() : null;
  const opening = rule.openingRoll?.[openingDie - 1] ?? {};
  const loss = rule.helmetDamage ? rule.helmetDamage[setup.helmet ?? 'none']
    : ((rule.avoidableDamage && setup.avoided) ? 0 : (opening.damage ?? rule.openingDamage ?? 0));
  player.expertise = Math.max(0, player.expertise + (rule.expertise ?? 0) + (opening.expertise ?? 0)
    - (rule.wounds ? setup.playerWounds ?? 0 : 0));
  player.armour += rule.armour ?? 0;
  if (rule.wounds) opponents[0].expertise = Math.max(0, opponents[0].expertise - (setup.enemyWounds ?? 0));
  opponents[0].firstStrike = opening.firstStrike ?? rule.firstStrike ?? null;
  fight.assistance = Boolean(rule.assistance && setup.aligned);
  if (loss || openingDie) {
    damage(player, loss);
    report(fight, 'opening', {damage: loss, roll: openingDie});
  }
  finishIfNeeded(fight);
  return fight;
}

function finishIfNeeded(fight, objective) {
  if (!fight.player.health) fight.status = 'loss';
  else if (objective || fight.opponents.every(enemy => !enemy.health)) fight.status = 'win';
  else return false;
  fight.decision = false;
  report(fight, objective && fight.status === 'win' ? 'objective' : fight.status);
  return true;
}

function nextOpponent(fight) {
  const start = fight.active;
  for (let offset = fight.alternate || !fight.opponents[start].health ? 1 : 0; offset <= fight.opponents.length; offset++) {
    const index = (start + offset) % fight.opponents.length;
    if (fight.opponents[index].health) {
      fight.active = index;
      return;
    }
  }
}

function recordMomentum(fight, box, mark, playerHit) {
  const last = box.sequence.length - 1;
  const previous = last > box.spentThrough ? box.sequence[last] : null;
  if (mark === enemyMark && box.charging) {
    box.charging = false;
    box.spentThrough = last;
    report(fight, 'chargeLost');
  }
  if (mark === playerMark && previous === enemyMark) {
    box.sequence[last] = playerMark;
    box.streak = 2;
    for (let index = last - 1; index > box.spentThrough && box.sequence[index] === playerMark; index--) box.streak++;
  } else box.streak = previous === mark ? box.streak + 1 : 1;
  box.sequence.push(mark);
  if (mark === enemyMark) box.hits = 0;
  else if (playerHit) box.hits++;
}

function heavyAttack(fight, box, playerTurn, dice) {
  const {player} = fight;
  const count = playerTurn ? Math.max(3, box.streak) : 2;
  const roll = total(dice, count);
  const target = playerTurn ? box : player;
  const struck = roll > target.perception;
  const amount = !struck ? 3 : playerTurn ? roll : Math.max(0, box.expertise + box.armour + box.perception - player.armour);
  damage(target, amount);
  report(fight, 'heavy', {side: playerTurn ? 'player' : 'enemy', roll, dice: count, damage: amount, struck});
  box.spentThrough = box.sequence.length - 1;
  box.charging = false;
  box.streak = struck ? 1 : 0;
  if (struck) box.sequence.push(playerTurn ? playerMark : enemyMark);
  if (playerTurn && struck) box.hits++;
}

function round(fight, box, dice) {
  let side = box.firstStrike;
  if (side) {
    report(fight, 'initiative', {side});
    box.firstStrike = null;
  } else {
    const enemy = total(dice, 2) + box.expertise;
    const player = total(dice, 2) + fight.player.expertise;
    if (enemy === player) {
      report(fight, 'tie', {player, enemy});
      return;
    }
    side = player > enemy ? 'player' : 'enemy';
    report(fight, 'speed', {side, player, enemy});
  }
  fight.rounds++;
  const playerTurn = side === 'player';
  const target = playerTurn ? box : fight.player;
  const roll = total(dice, 2);
  const struck = roll > target.armour;
  const amount = struck ? (playerTurn ? 2 : (fight.rule.enemyStrikeDamage ?? 2)) : 0;
  damage(target, amount);
  report(fight, 'strike', {side, roll, damage: amount});
  const playerMomentum = playerTurn === struck;
  recordMomentum(fight, box, playerMomentum ? playerMark : enemyMark, playerTurn && struck);
  const {hitGoal, damageGoal} = fight.rule;
  if (finishIfNeeded(fight, (hitGoal && box.hits >= hitGoal) || (damageGoal && box.openingHealth - box.health >= damageGoal))) return;
  if (box.health && box.streak >= 3) {
    if (playerMomentum) {
      fight.decision = true;
      return;
    }
    heavyAttack(fight, box, false, dice);
    if (finishIfNeeded(fight)) return;
  }
  nextOpponent(fight);
}

export const canAskForAssistance = fight => fight.assistance && !fight.assistanceUsed && fight.status === 'fighting'
  && fight.player.health <= 6;

export function advanceFight(state, action, dice = defaultDie) {
  if (!state || state.status !== 'fighting') throw new RangeError('Fight is finished');
  const fight = structuredClone(state);
  const box = fight.opponents[fight.active];
  if (action === 'ask' && canAskForAssistance(fight)) {
    const {player} = fight;
    fight.assistanceUsed = true;
    const expertise = total(dice, 2), perception = total(dice, 2);
    const heard = expertise <= player.expertise && perception <= player.perception;
    const healthTest = heard ? dice() : null;
    const health = heard && healthTest <= player.health ? total(dice, 2) + 4 : null;
    if (health != null) player.health = health;
    report(fight, 'assistance', {expertise, perception, healthTest, health});
  } else if (action === 'roll' && !fight.decision) {
    round(fight, box, dice);
  } else if (fight.decision && (action === 'heavy' || action === 'continue')) {
    fight.decision = false;
    if (action === 'heavy') heavyAttack(fight, box, true, dice);
    if (finishIfNeeded(fight, fight.rule.stopOnStrikeSet)) return fight;
    if (action === 'continue') {
      box.charging = true;
      report(fight, 'charge', {dice: box.streak});
    }
    nextOpponent(fight);
  } else throw new RangeError('Invalid combat action');
  return fight;
}
