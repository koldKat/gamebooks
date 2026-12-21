import {test} from "node:test";
import assert from "node:assert/strict";
import {defaults, resolveStoryCheck, randomOpponent, startMelee, availableActions, resolveMeleeAction, validateFight} from "../../../public/js/battlesim/engines/slang-melee/combat.js";

const player = {...defaults, combat: 2, athletics: 1, streetwise: 1, adjectives: ["strong", "agile", "deft", "logical"], items: ["knife"]};
const enemy = {name: "Rival", hp: 4, strength: 1, agility: 1, carriedKnife: false, armed: true};
const low = (min, max) => min;
const rolls = (...values) => (min, max) => {const value = values.shift(); assert.ok(value >= min && value <= max, `${value} outside ${min}–${max}`); return value;};

test("story checks add two per relevant trait or item and action point, with no wound penalty", () => {
  const encounter = {name: "Rival", mode: "check", skill: "combat", difficultyMin: -4, difficultyMax: -2, modifiers: ["strong", "knife", "rope"], win: 17, loss: 18};
  const fight = resolveStoryCheck({...player, wounds: 5}, encounter, true, low, [1, 6]);
  assert.equal(fight.result.total, -1); assert.equal(fight.status, "loss"); assert.equal(fight.destination, 18);
  assert.equal(fight.player.actionPoints, 2); assert.equal(fight.player.wounds, 5); validateFight(fight);
  const success = resolveStoryCheck(player, encounter, true, low, [2, 6]);
  assert.equal(success.result.total, 0); assert.equal(success.status, "win");
});

test("melee action availability, wounds, counters and automatic disarm", () => {
  let fight = startMelee(player, enemy, 134, low);
  assert.ok(availableActions(fight).includes("grapple")); assert.ok(!availableActions(fight).includes("counter"));
  fight = resolveMeleeAction(fight, "grapple", rolls(6, 1, 2));
  assert.equal(fight.grip, "player"); assert.deepEqual(availableActions(fight), ["throw", "lock", "disarm"]);
  fight = resolveMeleeAction(fight, "disarm", rolls(6, 1, 4));
  assert.equal(fight.enemyHp, 3); assert.equal(fight.enemyArmed, false); assert.equal(fight.drawn, true); assert.equal(fight.grip, "none");
  assert.ok(availableActions(fight).includes("counter"));
  fight = resolveMeleeAction(fight, "counter", rolls(6, 1, 3));
  assert.equal(fight.status, "win"); assert.equal(fight.enemyHp, 0); assert.equal(fight.player.actionPoints, 3);
});

test("enemy knives, failed defences and six accumulated wounds", () => {
  const fight = startMelee({...player, wounds: 5}, {...enemy, carriedKnife: true}, null, low);
  assert.ok(availableActions(fight).includes("furious"));
  const defeated = resolveMeleeAction(fight, "draw", rolls(1, 6, 1));
  assert.equal(defeated.status, "loss"); assert.equal(defeated.player.wounds, 6); assert.equal(defeated.enemyHp, 4);
});

test("source random opponent ranges and club carries no knife", () => {
  const preset = {name: "Guardia", mode: "melee", hpMin: 2, hpMax: 3};
  assert.deepEqual(randomOpponent(preset, low), {name: "Guardia", hp: 2, strength: 1, agility: 1, carriedKnife: true, armed: true});
  assert.equal(randomOpponent({...preset, unarmed: true}, low).carriedKnife, false);
});

test("Asesina section 86 branches on the unmodified dice difference", () => {
  const encounter = {name: "Guardia", mode: "check", skill: "combat", difficultyMin: -2, difficultyMax: -2,
    modifiers: ["strong", "violent"], resultBasis: "raw", win: 93, loss: 65};
  const fight = resolveStoryCheck(player, encounter, true, low, [2, 3]);
  assert.ok(fight.result.total >= 0);
  assert.equal(fight.status, "loss");
  assert.equal(fight.destination, 65);
  validateFight(fight);
  const tied = resolveStoryCheck(player, encounter, false, low, [3, 3]);
  assert.equal(tied.destination, 93);
  validateFight(tied);
});
