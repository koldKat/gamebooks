// Ship equipment and combat rules for Cosmic Scout.
const copy = value => structuredClone(value);
const ships = {
  centurion: { weapons: 2, energy: 120, volume: 260, mounts: 6, torpedoes: 3, speed: 11, manoeuvre: 10 },
  morningstar: { weapons: 4, energy: 120, volume: 180, mounts: 2, torpedoes: 1, speed: 12, manoeuvre: 11 },
  ghost: { weapons: 3, energy: 120, volume: 220, mounts: 4, torpedoes: 2, speed: 11, manoeuvre: 11 },
};
const equipment = {
  laser: { power: 10, energy: 5, volume: 0 },
  plasma: { power: 15, energy: 7, volume: 0 },
  ion: { power: 20, energy: 10, volume: 0 },
  phaser: { power: 25, energy: 15, volume: 0 },
  small: { power: 100, energy: 20, volume: 50 },
  medium: { power: 200, energy: 30, volume: 80 },
  large: { power: 300, energy: 40, volume: 100 },
  targeting: { energy: 1, volume: 5 },
  decoder: { energy: 3, volume: 20 },
  scanner: { energy: 4, volume: 15 },
  amplifier: { energy: 2, volume: 10 },
  jammer: { energy: 5, volume: 10 },
};
const weaponTypes = new Set(['laser', 'plasma', 'ion', 'phaser']);
const shieldTypes = new Set(['small', 'medium', 'large']);
const utilityTypes = new Set(['targeting', 'decoder', 'scanner', 'amplifier', 'jammer']);
const missilePower = { krotal: 100, leech: 150 };

function integer(value, maximum = 1000000) {
  if (!Number.isSafeInteger(value) || value < 0 || value > maximum) throw new RangeError('Invalid ship value');
  return value;
}
function items(value, allowed, maximum) {
  if (!Array.isArray(value) || value.length > maximum || value.some(key => !allowed.has(key))) {
    throw new RangeError('Invalid ship equipment');
  }
  return value;
}
function die() { return Math.floor(Math.random() * 6) + 1; }
function draw(roll) {
  const number = integer(roll(), 6);
  if (!number) throw new RangeError('A die must roll 1-6');
  return number;
}
function inventory(value) {
  if (!value || typeof value !== 'object') throw new RangeError('Invalid missile inventory');
  for (const key of ['krotal', 'leech', 'torpedoes']) integer(value[key], 12);
  return value;
}

export function spaceScoutLoadout(setup) {
  const base = Object.hasOwn(ships, setup?.ship) ? ships[setup.ship] : null;
  if (!base) throw new RangeError('Unknown ship');
  const weapons = items(setup.weapons, weaponTypes, base.weapons);
  const shields = items(setup.shields, shieldTypes, 3);
  const utilities = items(setup.utilities, utilityTypes, 5);
  if (new Set(utilities).size !== utilities.length) throw new RangeError('Duplicate auxiliary device');
  const mounts = items(setup.mounts, new Set(['krotal', 'leech']), base.mounts);
  const installed = [...weapons, ...shields, ...utilities].map(key => equipment[key]);
  const energy = installed.reduce((sum, item) => sum + item.energy, 0);
  const volume = installed.reduce((sum, item) => sum + item.volume, 0);
  if (energy > base.energy || volume > base.volume) throw new RangeError('Ship capacity exceeded');
  return {
    ship: setup.ship, setup: copy(setup), power: weapons.reduce((sum, key) => sum + equipment[key].power, 0),
    maxShields: shields.reduce((sum, key) => sum + equipment[key].power, 0),
    energy, volume, personalVolume: (base.volume - volume) * 10,
    speed: base.speed, manoeuvre: base.manoeuvre, targeting: utilities.includes('targeting'),
    inventory: { krotal: mounts.filter(key => key === 'krotal').length * 2,
      leech: mounts.filter(key => key === 'leech').length, torpedoes: base.torpedoes },
  };
}

export function spaceScoutPersonalEquipment(character, quantities) {
  integer(character?.personalVolume);
  const costs = { suit: 20, armour: 30, protection: 7, blaster: 7, launcher: 15,
    bazooka: 40, battery: 3, bazookaBattery: 10, grenade: 1, medkit: 9 };
  if (!quantities || typeof quantities !== 'object' || Array.isArray(quantities)
      || Object.keys(quantities).some(key => !Object.hasOwn(costs, key))) {
    throw new RangeError('Invalid personal equipment');
  }
  const gear = Object.fromEntries(Object.keys(costs).map(key => [key, integer(quantities[key] ?? 0, 10000)]));
  if (!character.personalVolume) {
    return { suit: 1, armour: 0, protection: 1, blaster: 1, launcher: 0,
      bazooka: 0, battery: 5, bazookaBattery: 0, grenade: 0, medkit: 0, volume: 49 };
  }
  const volume = Object.entries(costs).reduce((sum, [key, cost]) => sum + gear[key] * cost, 0);
  if (volume > character.personalVolume || !(gear.suit + gear.armour)
      || (gear.protection && !gear.battery) || (gear.blaster && !gear.battery)
      || (gear.bazooka && !gear.bazookaBattery)) throw new RangeError('Personal equipment requirements not met');
  return { ...gear, volume };
}

import { createRosterLoader } from '../../roster-data.js';

export let SPACE_SCOUT_DUEL_ENEMIES = {};
export let SPACE_SCOUT_ENCOUNTERS = [];
export let SPACE_SCOUT_FLEET;
export const SPACE_SCOUT_RULES = {};
export const createSpaceScoutRosterLoader = bookId => createRosterLoader(bookId, 'CATALOG', rows => {
  const duels = rows.filter(row => row.kind === 'duel');
  const fleet = rows.find(row => row.kind === 'fleet')?.fleet;
  const routes = rows.flatMap(row => row.routes ?? []);
  const rules = rows.find(row => row.support?.rules)?.support.rules;
  if (!duels.length || !fleet?.enemies?.length || !routes.length || !rules) throw new Error('Incomplete Cosmic Scout catalog');
  Object.assign(SPACE_SCOUT_RULES, rules);
  SPACE_SCOUT_DUEL_ENEMIES = Object.fromEntries(duels.map(row => [row.section, row.enemies]));
  SPACE_SCOUT_ENCOUNTERS = routes;
  SPACE_SCOUT_FLEET = fleet;
});
export const loadRoster = createSpaceScoutRosterLoader(648);
const fleetRules = fight => fight.fleetRules ?? SPACE_SCOUT_FLEET;
export const spaceScoutRoute = section => SPACE_SCOUT_ENCOUNTERS.find(row => row.section === section);
export const spaceScoutSpecial = section => SPACE_SCOUT_RULES.specials.find(row => row.section === section);
export function spaceScoutFleetAllocation(fight) {
  const rules = fight ? fleetRules(fight) : SPACE_SCOUT_FLEET;
  if (fight?.stage !== 'maneuver') return { beams: 0, missiles: rules.maxMissiles };
  const maneuver = rules.maneuvers[fight.speed * fight.manoeuvre];
  return { beams: maneuver?.beams ?? 0, missiles: maneuver?.missiles ?? 0 };
}

export function startSpaceScoutEncounter(character, section, options = {}) {
  if (section === 'manual') return startSpaceScoutDuel(character, options.enemies, {shields: options.shields});
  const encounter = spaceScoutRoute(section);
  if (!encounter) throw new RangeError('Unknown encounter');
  if (encounter.fleet) return startSpaceScoutFleet(character);
  let player = character, openingDamage = 0;
  if (encounter.opening === 'beam') openingDamage = draw(options.roll ?? die) * character.power;
  else if (encounter.opening === 'missiles') {
    if (!Array.isArray(options.missiles) || options.missiles.length > 12) throw new RangeError('Opening missiles required');
    player = copy(character);
    openingDamage = options.missiles.reduce((sum, type) => sum + spendMissile(player, type), 0);
  } else if (encounter.opening === 'manual') openingDamage = integer(options.openingDamage);
  return startSpaceScoutDuel(player, SPACE_SCOUT_DUEL_ENEMIES[encounter.template], {openingDamage, shieldPenalty: encounter.shieldPenalty});
}

function opponent(value) {
  if (!value || typeof value.name !== 'string' || !value.name.trim()) throw new RangeError('Invalid opponent');
  integer(value.attack); integer(value.shields);
  return copy(value);
}
function check(fight) {
  if (fight?.rulesVersion !== 1 || fight.status !== 'fighting') throw new RangeError('No active fight');
  if (fight.stage && fight.stage !== 'duel') throw new RangeError('Fleet phase requires its own rules');
  integer(fight.power); integer(fight.shields); integer(fight.round); integer(fight.target);
  inventory(fight.inventory);
  if (!Array.isArray(fight.enemies) || fight.target >= fight.enemies.length || !fight.shields) {
    throw new RangeError('Invalid fight state');
  }
  for (const enemy of fight.enemies) opponent(enemy);
  if (!fight.enemies[fight.target].shields) throw new RangeError('Opponent already defeated');
}
function advance(fight) {
  if (!fight.shields) { fight.status = 'loss'; return; }
  while (fight.target < fight.enemies.length && !fight.enemies[fight.target].shields) fight.target++;
  if (fight.target === fight.enemies.length) fight.status = 'win';
}

export function startSpaceScoutDuel(character, enemies, options = {}) {
  integer(character?.power); integer(character?.maxShields); inventory(character?.inventory);
  if (!Array.isArray(enemies) || !enemies.length || enemies.length > 100) throw new RangeError('Invalid opponents');
  const shields = options.shields === undefined ? character.maxShields : integer(options.shields);
  if (shields > character.maxShields) throw new RangeError('Shields exceed capacity');
  const penalty = integer(options.shieldPenalty ?? 0);
  const opening = integer(options.openingDamage ?? 0);
  const fight = {
    rulesVersion: 1, status: 'fighting', power: character.power, shields: Math.max(0, shields - penalty),
    targeting: !!character.targeting, inventory: copy(character.inventory),
    enemies: enemies.map(opponent), target: 0, round: 0,
  };
  fight.enemies[0].shields = Math.max(0, fight.enemies[0].shields - opening);
  advance(fight);
  return fight;
}

export function spaceScoutDuelRound(fight, roll = die) {
  check(fight);
  const next = copy(fight), target = next.target, enemy = next.enemies[target];
  const playerRoll = draw(roll), enemyLoss = playerRoll * next.power;
  enemy.shields = Math.max(0, enemy.shields - enemyLoss);
  let enemyRoll = null, playerLoss = 0;
  // Ordinary duels stop before a defeated opponent can retaliate.
  if (enemy.shields) {
    enemyRoll = draw(roll); playerLoss = enemyRoll * enemy.attack;
    next.shields = Math.max(0, next.shields - playerLoss);
  }
  next.round++;
  advance(next);
  return { fight: next, target, playerRoll, enemyRoll, enemyLoss, playerLoss };
}

export function spaceScoutDuelMissile(fight, type, quantity = 1) {
  check(fight);
  const power = Object.hasOwn(missilePower, type) ? missilePower[type] : null;
  if (!power || !integer(quantity, 12) || quantity > fight.inventory[type]) throw new RangeError('Missiles unavailable');
  if (type === 'krotal' && !fight.targeting) throw new RangeError('Targeting device required');
  const next = copy(fight), target = next.target, damage = power * quantity;
  next.inventory[type] -= quantity;
  next.enemies[target].shields = Math.max(0, next.enemies[target].shields - damage);
  advance(next);
  return { fight: next, target, damage, type, quantity };
}

export function startSpaceScoutFleet(character) {
  const fight = startSpaceScoutDuel(character, SPACE_SCOUT_FLEET.enemies);
  fight.fleetRules = copy(SPACE_SCOUT_FLEET);
  fight.stage = 'headon';
  fight.speed = integer(character.speed);
  fight.manoeuvre = integer(character.manoeuvre);
  return fight;
}

function fleetCheck(fight, stages) {
  if (fight?.rulesVersion !== 1 || fight.status !== 'fighting' || !stages.includes(fight.stage)
      || !Array.isArray(fight.enemies) || fight.enemies.length !== fleetRules(fight).enemies.length || !fight.shields) {
    throw new RangeError('Invalid fleet stage');
  }
  integer(fight.shields); integer(fight.power); inventory(fight.inventory);
  for (const enemy of fight.enemies) opponent(enemy);
}

function fleetRoute(fight) {
  if (!fight.shields) { fight.status = 'loss'; return null; }
  const alive = fight.enemies.flatMap((enemy, i) => enemy.shields ? [i] : []);
  if (!alive.length) { fight.status = 'win'; return null; }
  if (alive.length === 1) {
    fight.stage = 'duel'; fight.target = alive[0];
    // Sections 46 and 50 explicitly change the survivor's attack to 50.
    fight.enemies[fight.target].attack = fleetRules(fight).survivor.attack;
    return fleetRules(fight).destinations.duel;
  }
  if (alive.length === 2) { fight.stage = 'maneuver'; return fleetRules(fight).destinations.maneuver; }
  fight.status = 'loss'; return fleetRules(fight).destinations.loss;
}

export function spaceScoutFleetOpening(fight, roll = die) {
  fleetCheck(fight, ['headon']);
  const next = copy(fight), playerRoll = draw(roll), enemyRoll = draw(roll);
  next.enemies[0].shields = Math.max(0, next.enemies[0].shields - playerRoll * next.power);
  // Section 73 applies both shots, including the destroyed enemy's shot.
  next.shields = Math.max(0, next.shields - enemyRoll * next.enemies[0].attack);
  if (!next.shields) next.status = 'loss';
  next.stage = next.enemies[0].shields ? 'missiles-three' : 'missiles-two';
  return { fight: next, playerRoll, enemyRoll, section: next.shields ? (next.enemies[0].shields ? fleetRules(next).destinations.openingThree : fleetRules(next).destinations.openingTwo) : null };
}

function fleetMissiles(fight, selections, maximum) {
  if (!Array.isArray(selections) || selections.length > maximum) throw new RangeError('Missile limit exceeded');
  for (const shot of selections) {
    const power = Object.hasOwn(missilePower, shot?.type) ? missilePower[shot.type] : null;
    const target = integer(shot?.target, fight.enemies.length - 1);
    if (!power || !fight.enemies[target].shields || !fight.inventory[shot.type]) {
      throw new RangeError('Missile or target unavailable');
    }
    if (shot.type === 'krotal' && !fight.targeting) throw new RangeError('Targeting device required');
    fight.inventory[shot.type]--;
    fight.enemies[target].shields = Math.max(0, fight.enemies[target].shields - power);
  }
}

export function spaceScoutFleetMissiles(fight, selections = []) {
  fleetCheck(fight, ['missiles-three', 'missiles-two']);
  const next = copy(fight);
  fleetMissiles(next, selections, fleetRules(next).maxMissiles);
  return { fight: next, section: fleetRoute(next) };
}

export function spaceScoutFleetManeuver(fight, targets, selections = [], roll = die) {
  fleetCheck(fight, ['maneuver']);
  const product = integer(fight.speed) * integer(fight.manoeuvre);
  const maneuver = fleetRules(fight).maneuvers[product];
  if (!maneuver) throw new RangeError('Unknown ship maneuver');
  const count = maneuver.beams;
  if (!Array.isArray(targets) || targets.length !== count
      || targets.some(target => !Number.isInteger(target) || target < 0 || target >= fight.enemies.length || !fight.enemies[target].shields)) {
    throw new RangeError('Invalid beam allocation');
  }
  const next = copy(fight), rolls = Array.from({ length: count }, () => draw(roll));
  const damage = rolls.map((value, i) => (maneuver.halfSecond && i === 1 ? Math.ceil(value / 2) : value) * next.power);
  for (let i = 0; i < targets.length; i++) {
    const enemy = next.enemies[targets[i]];
    enemy.shields = Math.max(0, enemy.shields - damage[i]);
  }
  fleetMissiles(next, selections, maneuver.missiles);
  next.shields = Math.max(0, next.shields - maneuver.incoming);
  let section = fleetRules(next).destinations.afterManeuver;
  if (!next.shields) { next.status = 'loss'; section = null; }
  else {
    const survivors = next.enemies.filter(enemy => enemy.shields).length;
    if (survivors > 1) next.status = 'loss';
    else fleetRoute(next);
  }
  return { fight: next, rolls, damage, section };
}

function spendMissile(character, type) {
  const power = Object.hasOwn(missilePower, type) ? missilePower[type] : null;
  if (!power || !character.inventory[type]) throw new RangeError('Missiles unavailable');
  if (type === 'krotal' && !character.targeting) throw new RangeError('Targeting device required');
  character.inventory[type]--;
  return power;
}

export function spaceScoutCruiserAttack(character, section, missiles = [], roll = die) {
  integer(character?.power); inventory(character?.inventory);
  const rule = spaceScoutSpecial(section);
  if (rule?.missileLimit === undefined) throw new RangeError('Unknown cruiser attack');
  if (!Array.isArray(missiles) || missiles.length > rule.missileLimit) throw new RangeError('Missile limit exceeded');
  const next = copy(character);
  const missileDamage = missiles.reduce((total, type) => total + spendMissile(next, type), 0);
  const rolls = [draw(roll), draw(roll)];
  const damage = (rolls[0] + rolls[1] + rule.beamBonus) * next.power + missileDamage;
  const destination = damage >= rule.upper ? rule.destinations.success
    : damage < rule.lower ? rule.destinations.failure : rule.destinations.middle;
  return { character: next, rolls, missileDamage, damage, section: destination };
}

export function spaceScoutTorpedo(character, section) {
  inventory(character?.inventory);
  const rule = spaceScoutSpecial(section);
  if (rule?.torpedo === undefined || !character.inventory.torpedoes) {
    throw new RangeError('Torpedo unavailable here');
  }
  const next = copy(character);
  next.inventory.torpedoes--;
  // The book resolves torpedoes narratively, without a generic damage value.
  return { character: next, section: rule.torpedo };
}
