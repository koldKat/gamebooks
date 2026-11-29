import assert from 'node:assert/strict';
import test from 'node:test';
import {nextAttack, resolveAttack, startFight} from '../../../public/js/battlesim/engines/fantom/core.js';

const weapons = [
  {id:'club', label:'Club', category:'armed', hit:[6,5,3], damage:[3,2,2]},
  {id:'revolver', label:'Revolver', category:'firearm', hit:[8,6,4], damage:[4,3,3]},
  {id:'shotgun', label:'Shotgun', category:'firearm', hit:[8,6,4], damage:[6,4,4]},
  {id:'sword', label:'Sword', category:'armed', hit:[8,6,4], damage:[4,4,4]},
];
const hero = {skill:23, hp:27, weapon:'club', skills:['armed','firearm']};
const guard = {name:'Guard', skill:10, hp:14, weapon:'revolver'};
const fightWith = (options, setup = hero) => startFight(weapons, setup, {opponents:[guard], ...options});

test('Fantom uses the weapon and target columns for hit thresholds and skill bonuses', () => {
  let fight = fightWith({opening:{side:'opponents', target:'easy'}});
  assert.equal(nextAttack(fight).side, 'opponents');
  fight = resolveAttack(fight, 8);
  assert.equal(fight.hero.hp, 23);
  fight = resolveAttack(fight, 5);
  assert.equal(fight.opponents[0].hp, 10);
  fight = resolveAttack(fight, 5);
  assert.equal(fight.hero.hp, 23);
  assert.equal(fight.log.at(-1).hit, false);
});

test('Fantom can subdue opponents without reducing Constitution to zero', () => {
  const fight = fightWith({opponents:[{...guard, stopAt:10}]});
  const result = resolveAttack(fight, 1);
  assert.equal(result.status, 'win');
  assert.equal(result.opponents[0].hp, 10);
  assert.equal(nextAttack(result), null);
  assert.equal(fight.opponents[0].hp, 14);
});

test('Fantom enforces sequential groups and dual revolvers at the same target', () => {
  let fight = fightWith({waveSize:1, opponents:[{...guard, hp:1}, guard]});
  assert.deepEqual(nextAttack(fight).targets, [0]);
  assert.throws(() => resolveAttack(fight, 1, 1), /current opponent/);
  fight = resolveAttack(fight, 1, 0);
  assert.deepEqual(nextAttack(fight).targets, [1]);
  fight = fightWith({opponents:[guard,guard], playerAttacks:2, lockTarget:true, initiative:'hero'},
    {...hero, weapon:'revolver'});
  fight = resolveAttack(fight, 1, 1);
  assert.deepEqual(nextAttack(fight).targets, [1]);
  fight = resolveAttack(fight, 1, 1);
  assert.equal(fight.opponents[1].hp, 2);
  assert.equal(nextAttack(fight).side, 'opponents');
});

test('Fantom keeps opening attacks separate from regular initiative', () => {
  const preset = {opponents:[guard,{...guard, skill:12}], opening:{side:'hero', each:true, requireSkillAboveTotal:true}};
  let fight = fightWith(preset);
  assert.deepEqual(nextAttack(fight).targets, [0]);
  fight = resolveAttack(fight, 10);
  assert.deepEqual(nextAttack(fight).targets, [1]);
  fight = resolveAttack(fight, 10);
  assert.equal(nextAttack(fight).opening, undefined);
  assert.equal(nextAttack(fightWith(preset, {...hero, skill:22})).opening, undefined);
});

test('Fantom resolves a mixed-weapon attack, Athletics damage, and an unresolved single strike', () => {
  let fight = fightWith({opponents:[{...guard, attacks:['shotgun','sword']}], initiative:'athletics', damageWithoutAthletics:1});
  assert.equal(fight.hero.hp, 26);
  assert.equal(nextAttack(fight).weapon, 'shotgun');
  fight = resolveAttack(fight, 10);
  assert.equal(nextAttack(fight).weapon, 'sword');
  const strike = fightWith({opening:{side:'hero', multiplier:2}, openingOnly:true, disableBonuses:true});
  const result = resolveAttack(strike, 1);
  assert.equal(result.opponents[0].hp, 10);
  assert.equal(result.status, 'unresolved');
});
