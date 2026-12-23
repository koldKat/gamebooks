// The final duel: opposed single-die rolls, with the Emperor striking first.
const phases = new Set(['opening', 'enemy', 'player', 'complete']);
const statuses = new Set(['fighting', 'win', 'loss', 'cancelled']);
function integer(value, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError('Invalid combat value');
  return value;
}

export function normalizeDuelActor(actor, minimumEnergy = 1) {
  if (!actor || typeof actor.name !== 'string' || !actor.name.trim()) throw new RangeError('Invalid combatant');
  return {
    ...actor, name: actor.name.trim().slice(0, 200),
    attack: integer(actor.attack, 0, 1000), defence: integer(actor.defence, 0, 1000),
    hp: integer(actor.hp, minimumEnergy, 1000),
  };
}

export function validateDuelFight(fight) {
  if (!fight || fight.rulesVersion !== 1 || !statuses.has(fight.status) || !phases.has(fight.phase)
      || (fight.status === 'fighting') === (fight.phase === 'complete')) throw new RangeError('Invalid encounter');
  normalizeDuelActor(fight.player, 0);
  normalizeDuelActor(fight.opponent, 0);
  integer(fight.player.shuriken, 0, 10);
  integer(fight.player.daggers, 0, 3);
  integer(fight.round, 1, Number.MAX_SAFE_INTEGER);
  integer(fight.revision, 0, Number.MAX_SAFE_INTEGER - 1);
  if (!Array.isArray(fight.events) || fight.events.length > 100) throw new RangeError('Invalid combat log');
  if (fight.status === 'fighting' && (!fight.player.hp || !fight.opponent.hp)) throw new RangeError('Ended encounter');
  return fight;
}

export function startDuel(player, opponent) {
  player = normalizeDuelActor(player);
  opponent = normalizeDuelActor(opponent);
  integer(player.shuriken, 0, 10); integer(player.daggers, 0, 3);
  return validateDuelFight({
    rulesVersion: 1, player, opponent, status: 'fighting',
    phase: player.shuriken || player.daggers ? 'opening' : 'enemy',
    revision: 0, round: 1, events: [],
  });
}

function die(random) {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Invalid dice source');
  return Math.floor(value * 6) + 1;
}

export function duelAction(source, action, random = Math.random) {
  validateDuelFight(source);
  if (source.status !== 'fighting' || source.revision !== action.expectedRevision) throw new RangeError('Stale combat action');
  const fight = structuredClone(source);
  const { player, opponent } = fight;
  const log = event => { fight.events = [...fight.events.slice(-99), event]; };
  if (action.kind === 'cancel') {
    fight.status = 'cancelled';
    log({kind: 'cancel'});
  } else if (fight.phase === 'opening') {
    if (action.kind === 'shuriken') {
      if (!player.shuriken) throw new RangeError('No shuriken remain');
      const dice = Array.from({length: player.shuriken}, () => die(random));
      const hits = dice.filter(value => value > 2).length;
      player.shuriken = 0;
      opponent.hp = Math.max(0, opponent.hp - hits);
      log({kind: 'shuriken', dice, damage: hits});
    } else if (action.kind === 'daggers') {
      if (!player.daggers) throw new RangeError('No daggers remain');
      const damage = player.daggers;
      player.daggers = 0;
      opponent.hp = Math.max(0, opponent.hp - damage);
      log({kind: 'daggers', damage});
    } else if (action.kind === 'sword') {
      log({kind: 'sword', unused: Boolean(player.shuriken || player.daggers)});
      fight.phase = 'enemy';
    } else throw new RangeError('Choose an opening weapon');
    if (!player.shuriken && !player.daggers) fight.phase = 'enemy';
  } else if (action.kind === 'attack') {
    const actor = fight.phase;
    const attacker = actor === 'enemy' ? opponent : player;
    const defender = actor === 'enemy' ? player : opponent;
    const attackDie = die(random), defenceDie = die(random);
    const attack = attacker.attack + attackDie, defence = defender.defence + defenceDie;
    const hit = attack > defence;
    if (hit) defender.hp--;
    log({kind: 'attack', actor, attackDie, defenceDie, attack, defence, hit, round: fight.round});
    fight.phase = actor === 'enemy' ? 'player' : 'enemy';
    if (actor === 'player' && player.hp && opponent.hp) fight.round++;
  } else throw new RangeError('Unknown combat action');
  if (!player.hp) fight.status = 'loss';
  else if (!opponent.hp) fight.status = 'win';
  if (fight.status !== 'fighting') fight.phase = 'complete';
  fight.revision++;
  return validateDuelFight(fight);
}
