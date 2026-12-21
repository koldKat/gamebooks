export const skills = ["combat", "athletics", "firearms", "streetwise"];
export const adjectives = ["strong", "agile", "deft", "daring", "attractive", "logical", "cool", "tenacious", "violent", "educated"];
export const items = ["knife", "rope", "lockpick", "shotgun"];
export const defaults = Object.freeze({combat: 0, athletics: 0, firearms: 0, streetwise: 0, wounds: 0, actionPoints: 3, adjectives: [], items: []});
const randomInteger = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
function integer(value, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError("Invalid combat value");
  return value;
}
function selection(value, allowed, max = allowed.length) {
  if (!Array.isArray(value) || value.length > max || new Set(value).size !== value.length || value.some(entry => !allowed.includes(entry))) throw new RangeError("Invalid selection");
  return [...value];
}
export function normalizePlayer(source) {
  return {...Object.fromEntries(skills.map(skill => [skill, integer(source[skill], 0, 7)])),
    wounds: integer(source.wounds, 0, 6), actionPoints: integer(source.actionPoints, 0, 999),
    adjectives: selection(source.adjectives, adjectives, 4), items: selection(source.items, items)};
}
export function normalizeEncounter(source) {
  if (typeof source.name !== "string" || !source.name.trim() || !["check", "melee"].includes(source.mode)) throw new RangeError("Invalid encounter");
  const entry = {key: String(source.key ?? ""), name: source.name.trim(), section: source.section ?? null, mode: source.mode};
  if (source.mode === "melee") return {...entry, hpMin: integer(source.hpMin ?? 3, 1, 99), hpMax: integer(source.hpMax ?? 4, source.hpMin ?? 3, 99), unarmed: Boolean(source.unarmed)};
  if (!skills.includes(source.skill)) throw new RangeError("Invalid skill");
  return {...entry, skill: source.skill, difficultyMin: integer(source.difficultyMin, -20, 20),
    difficultyMax: integer(source.difficultyMax, source.difficultyMin, 20), modifiers: selection(source.modifiers, [...adjectives, ...items]),
    win: source.win ?? null, loss: source.loss ?? null, resultBasis: source.resultBasis === "raw" ? "raw" : "total"};
}
export function rollCheck(player, skill, difficulty, modifiers, spend = 0, random = randomInteger, dice) {
  if (!skills.includes(skill)) throw new RangeError("Invalid skill");
  const matched = modifiers.filter(key => player.adjectives.includes(key) || player.items.includes(key));
  const [positive, negative] = (dice ?? [random(1, 6), random(1, 6)]).map(value => integer(value, 1, 6));
  const total = positive - negative + player[skill] + difficulty + 2 * matched.length + 2 * spend;
  return {dice: [positive, negative], skill, difficulty, matched, spend, total, success: total >= 0};
}
function checkOutcome(encounter, result) {
  const successful = encounter.resultBasis === "raw" ? result.dice[0] >= result.dice[1] : result.success;
  return successful ? "win" : "loss";
}
export function resolveStoryCheck(source, encounter, useAction = false, random = randomInteger, dice) {
  const player = normalizePlayer(source), opponent = normalizeEncounter(encounter);
  if (opponent.mode !== "check" || player.wounds === 6 || (useAction && !player.actionPoints)) throw new RangeError("Invalid check");
  const spent = Number(Boolean(useAction)); player.actionPoints -= spent;
  const difficulty = random(opponent.difficultyMin, opponent.difficultyMax);
  const result = rollCheck(player, opponent.skill, difficulty, opponent.modifiers, spent, random, dice);
  const status = checkOutcome(opponent, result);
  return {rulesVersion: 1, mode: "check", round: 1, player, opponent, status, result, destination: opponent[status]};
}
export function randomOpponent(encounter, random = randomInteger) {
  const e = normalizeEncounter(encounter);
  if (e.mode !== "melee") throw new RangeError("Invalid melee encounter");
  return {name: e.name, hp: random(e.hpMin, e.hpMax), strength: random(1, 2), agility: random(1, 2),
    carriedKnife: !e.unarmed && random(1, 6) === 1, armed: true};
}
function normalizeEnemy(source) {
  if (typeof source.name !== "string" || !source.name.trim()) throw new RangeError("Invalid opponent");
  return {name: source.name.trim(), hp: integer(source.hp, 1, 99), strength: integer(source.strength, 1, 99),
    agility: integer(source.agility, 1, 99), carriedKnife: Boolean(source.carriedKnife), armed: Boolean(source.armed)};
}
export function startMelee(source, enemy, section = null, random = randomInteger) {
  const player = normalizePlayer(source), opponent = normalizeEnemy(enemy);
  if (player.wounds === 6) throw new RangeError("Player is defeated");
  return {rulesVersion: 1, mode: "melee", status: "fighting", round: 1, player, opponent: {...opponent, section}, enemyHp: opponent.hp,
    carriedKnife: opponent.carriedKnife, enemyArmed: opponent.armed, drawn: false, grip: "none", turnDie: random(1, 6),
    enemyCycle: 0, enemyGripCycle: 0, knifeEscapeCycle: 0, log: []};
}
export function availableActions(fight) {
  if (fight.status !== "fighting" || fight.mode !== "melee") return [];
  if (fight.grip === "player") return ["throw", "lock", ...(fight.enemyArmed ? ["disarm"] : [])];
  if (fight.grip === "enemy") return ["escape", ...(fight.drawn ? ["knifeEscape"] : []), ...(fight.turnDie <= 3 ? ["fallBack"] : [])];
  const actions = [fight.drawn ? "knifeAttack" : "basic", "power"];
  if (fight.player.wounds >= 5) actions.push("furious");
  if (fight.turnDie >= 4) actions.push("counter");
  if (fight.turnDie <= 3 && !fight.drawn && fight.player.combat >= 1) actions.push("grapple");
  if (fight.player.items.includes("knife")) actions.push(fight.drawn ? "stow" : "draw");
  return actions;
}
const playerTests = {
  basic: ["combat", ["agile", "strong"], -2, "agility", 1, 2], power: ["combat", ["strong", "violent"], -3, "agility", 2, 3],
  furious: ["combat", ["daring", "violent", "tenacious"], -2, "agility", 2, 4], knifeAttack: ["combat", ["deft", "agile"], -2, "agility", 2, 4],
  grapple: ["combat", ["agile", "deft"], -3, "agility", 0, 0], throw: ["combat", ["strong", "violent"], -1, "agility", 1, 4],
  lock: ["streetwise", ["deft", "agile"], -1, "strength", 1, 3], escape: ["streetwise", ["logical", "strong"], -1, "strength", 1, 2],
  fallBack: ["streetwise", ["strong", "daring"], 0, "agility", 0, 0]
};
function damageEnemy(fight, damage) {
  fight.enemyHp = Math.max(0, fight.enemyHp - damage);
  if (fight.enemyHp === 0) fight.status = "win";
}
function damagePlayer(fight, damage) {
  fight.player.wounds = Math.min(6, fight.player.wounds + damage);
  if (fight.player.wounds === 6) fight.status = "loss";
}
function takeKnife(fight) {
  fight.enemyArmed = false; fight.drawn = true;
  if (!fight.player.items.includes("knife")) fight.player.items.push("knife");
}
function log(fight, action, actor, result, damage = 0) {
  fight.log.push({action, actor, result, damage});
  if (fight.log.length > 200) fight.log.shift();
}
function enemyTurn(fight, counter, random) {
  if (fight.status !== "fighting") return;
  const e = fight.opponent;
  const action = fight.carriedKnife ? "knifeAttack" : ["basic", "power", "grapple"][fight.enemyCycle++ % 3];
  const [skill, trait, difficulty, min, max] = {
    knifeAttack: ["combat", "deft", -3 - e.agility, 1, 2], basic: ["combat", "deft", -2 - e.agility, 1, 1],
    power: ["athletics", "logical", -1 - e.strength, e.strength, e.strength], grapple: ["streetwise", "logical", -2 - e.agility, 0, 0]
  }[action];
  const result = rollCheck(fight.player, skill, difficulty, [trait], 0, random);
  let damage = 0;
  if (!result.success) {
    if (action === "grapple") {
      if (fight.enemyGripCycle++ % 2 === 0) fight.grip = "enemy";
      else damage = 1;
    } else damage = random(min, max);
    damagePlayer(fight, damage);
  } else if (action === "grapple") fight.grip = "none";
  log(fight, action, "enemy", result, damage);
  if (result.success && counter && fight.status === "fighting") {
    const disarm = fight.enemyArmed && !fight.drawn;
    const hit = disarm ? 1 : fight.drawn ? random(3, 5) : random(2, 3);
    if (disarm) takeKnife(fight);
    damageEnemy(fight, hit); log(fight, disarm ? "disarm" : "counter", "player", null, hit);
    enemyTurn(fight, false, random);
  }
}
export function resolveMeleeAction(original, action, random = randomInteger) {
  const fight = structuredClone(validateFight(original));
  if (!availableActions(fight).includes(action)) throw new RangeError("Unavailable action");
  let enemyActs = true;
  if (action === "counter") enemyTurn(fight, true, random);
  else if (action === "draw" || action === "stow") {
    fight.drawn = action === "draw"; log(fight, action, "player", null);
  } else if (action === "disarm") {
    takeKnife(fight); fight.grip = "none"; damageEnemy(fight, 1); log(fight, action, "player", null, 1);
  } else if (action === "knifeEscape") {
    // The source alternates losing and keeping the knife, with no grip assignment.
    if (fight.knifeEscapeCycle++ % 2 === 0) {fight.drawn = false; fight.player.items = fight.player.items.filter(item => item !== "knife");}
    log(fight, action, "player", null); enemyActs = false;
  } else {
    const [skill, modifiers, modifier, stat, min, max] = playerTests[action];
    if (action === "throw") fight.grip = "none";
    const result = rollCheck(fight.player, skill, modifier - fight.opponent[stat], modifiers, 0, random);
    let damage = 0;
    if (result.success) {
      damage = max ? random(min, max) : 0;
      if (action === "grapple") {fight.grip = "player"; enemyActs = false;}
      if (action === "escape" || action === "fallBack") fight.grip = "none";
      if (action === "fallBack") enemyActs = false;
      damageEnemy(fight, damage);
    } else {
      if (action === "lock") fight.grip = "none";
      if (action === "escape" || action === "fallBack") damagePlayer(fight, 1);
    }
    log(fight, action, "player", result, damage);
  }
  if (enemyActs && action !== "counter") enemyTurn(fight, false, random);
  if (fight.status === "fighting") {fight.round++; fight.turnDie = random(1, 6);}
  return validateFight(fight);
}
export function validateFight(fight) {
  if (fight?.rulesVersion !== 1 || !["check", "melee"].includes(fight.mode) || !["fighting", "win", "loss"].includes(fight.status)) throw new RangeError("Invalid fight");
  normalizePlayer(fight.player); integer(fight.round, 1, Number.MAX_SAFE_INTEGER);
  if (fight.mode === "check") {
    const e = normalizeEncounter(fight.opponent), r = fight.result;
    const expected = rollCheck(fight.player, e.skill, integer(r.difficulty, e.difficultyMin, e.difficultyMax), e.modifiers, integer(r.spend, 0, 1), randomInteger, r.dice);
    if (expected.total !== r.total || fight.status !== checkOutcome(e, expected)) throw new RangeError("Invalid check result");
  } else {
    normalizeEnemy(fight.opponent); integer(fight.enemyHp, 0, fight.opponent.hp); integer(fight.turnDie, 1, 6);
    for (const key of ["enemyCycle", "enemyGripCycle", "knifeEscapeCycle"]) integer(fight[key], 0, Number.MAX_SAFE_INTEGER);
    if (!["none", "player", "enemy"].includes(fight.grip) || !Array.isArray(fight.log) || fight.drawn && !fight.player.items.includes("knife")) throw new RangeError("Invalid fight state");
    const status = fight.player.wounds === 6 ? "loss" : fight.enemyHp === 0 ? "win" : "fighting";
    if (fight.status !== status) throw new RangeError("Invalid fight status");
  }
  return fight;
}
