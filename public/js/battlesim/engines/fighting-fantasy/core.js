import {die, rollDice, damageWithLuck} from '../sorcery/core.js';
import {validateOpponents} from '../../opponents.js';

const copy = value => structuredClone(value);
export function integer(value, min = 0, max = 10000) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError('Invalid combat value');
  return value;
}
export function validateCharacter(character, alive = false) {
  if (!character) throw new RangeError('No character');
  for (const stat of ['skill', 'stamina', 'luck']) {
    integer(character[stat + 'Initial'], 1);
    integer(character[stat], alive && stat === 'stamina' ? 1 : 0, character[stat + 'Initial']);
  }
  for (const key of ['gold', 'provisions']) integer(character[key]);
  if (character.ferocity !== undefined) integer(character.ferocity);
  integer(character.attackModifier, -1000, 1000);
  integer(character.nextFightPenalty, -1000, 0);
  integer(character.potionUses, 0, 1);
  if (!['skill', 'strength', 'fortune'].includes(character.potion)) throw new RangeError('Invalid potion');
  if (!character.items || typeof character.items !== 'object' || Object.values(character.items).some(value => typeof value !== 'boolean')) throw new RangeError('Invalid item selection');
  if (character.poisonBattlesLeft !== undefined) integer(character.poisonBattlesLeft, 0, 2);
  if (character.deathstoneUses !== undefined) integer(character.deathstoneUses, 0, 3);
  return character;
}
export function newCharacter(defaults, roll) {
  const bonuses = defaults.startingBonuses ?? {};
  const skill = defaults.fixedScores ? integer(defaults.fixedScores.skill, 1) : die(roll) + (bonuses.skill ?? 6);
  const stamina = defaults.fixedScores ? integer(defaults.fixedScores.stamina, 1) : rollDice(roll) + (bonuses.stamina ?? 12);
  const luck = defaults.fixedScores ? integer(defaults.fixedScores.luck, 1) : die(roll) + (bonuses.luck ?? 6);
  return {skill, skillInitial:skill, stamina, staminaInitial:stamina, luck, luckInitial:luck,
    gold:defaults.gold, provisions:defaults.provisions, potion:'skill', potionUses:1,
    attackModifier:0, nextFightPenalty:0, items:{}, ...(defaults.extraStats ?? {}),
    ...(defaults.rollStartingFerocity ? {ferocity:die(roll) + Math.ceil(stamina / 2)} : {}),
    ...(defaults.startingWeapon ? {items:{[defaults.startingWeapon]:true}} : {}),
    ...(defaults.noStartingPotion ? {potionUses:0} : {})};
}
function requireFight(fight) {
  if (!fight || fight.rulesVersion !== 1 || fight.status !== 'active') throw new RangeError('No active fight');
  validateCharacter(fight.character, true);
}
function finish(fight, status, destination = null) {
  fight.status = status; fight.destination = destination;
  fight.events.push({kind:'outcome', status, destination});
}
function settle(fight) {
  if (fight.pending) return;
  if (!fight.character.stamina) { finish(fight, 'loss', fight.config.loss ?? null); return; }
  const rule = fight.config;
  const enemy = fight.enemies[fight.target];
  if (rule.enemySurrendersAt && enemy?.stamina > 0 && enemy.stamina <= rule.enemySurrendersAt) {
    finish(fight, 'routed'); return;
  }
  if (rule.winsInARow && fight.consecutiveWins >= rule.winsInARow) {
    finish(fight, 'win', rule.win); return;
  }
  const staminaStop = rule.stopAtPlayerStamina;
  if (staminaStop && (staminaStop.exact ? fight.character.stamina === staminaStop.value : fight.character.stamina <= staminaStop.value)) {
    finish(fight, 'routed', staminaStop.destination); return;
  }
  if (rule.stopAtEnemyStamina !== undefined && fight.enemies[fight.target]?.stamina <= rule.stopAtEnemyStamina) {
    finish(fight, 'win', rule.win); return;
  }
  if (rule.consecutiveLoss && fight.consecutiveLost >= rule.consecutiveLoss.count) {
    finish(fight, 'routed', rule.consecutiveLoss.destination); return;
  }
  if (rule.surviveRounds && !fight.roundSequence?.length && fight.round >= rule.surviveRounds) {
    finish(fight, 'win', rule.win); return;
  }
  if (!fight.enemies[fight.target]?.stamina) fight.target = fight.enemies.findIndex(enemy => enemy.stamina > 0);
  const deadline = rule.roundDeadline;
  if (deadline && !fight.roundSequence?.length && fight.round >= deadline.round
      && (fight.target >= 0 || !deadline.winOnFinalRound)) {
    finish(fight, 'routed', deadline.destination); return;
  }
  if (fight.target < 0) {
    const destination = rule.cleanWin && !fight.roundsLost ? rule.cleanWin : rule.win;
    finish(fight, 'win', destination);
  } else if (rule.stopAfterRounds && !fight.roundSequence?.length && fight.round >= rule.stopAfterRounds) {
    finish(fight, 'routed');
  }
}
export function startFight(character, entry, {applyEntry = true, opponents, items = [], combatRules} = {}, roll) {
  validateCharacter(character, true);
  if (typeof applyEntry !== 'boolean') throw new RangeError('Invalid entry setting');
  const config = copy(entry ?? {section:'0', label:'Custom fight', win:null});
  if (config.requiredItem && !character.items[config.requiredItem]) {
    throw new RangeError('Required combat item is unavailable');
  }
  config.roundStaminaCosts ??= items.filter(item => item.roundStaminaCost)
    .map(item => ({key:item.key, damage:item.roundStaminaCost}));
  if (combatRules && !config.weaponsDisabled) {
    config.weaponProfile = copy(items.find(item => item.slot === 'weapon' && character.items[item.key]) ?? combatRules.unarmed);
  }
  const enemies = validateOpponents(opponents ?? entry?.enemies,
    [{key:'skill',max:10000},{key:'stamina',min:1,max:10000}]).map(enemy => ({...enemy, initialStamina:enemy.stamina}));
  if (entry && enemies.length !== entry.enemies.length) throw new RangeError('Invalid preset group size');
  const fight = {rulesVersion:1, config, enemies, character:copy(character), target:0, round:0,
    roundsLost:0, consecutiveLost:0, lastRoundWon:false, pending:null, events:[], status:'active', destination:null,
    nextFightPenalty:character.nextFightPenalty};
  fight.character.nextFightPenalty = 0;
  if (config.weaponProfile?.poisonPerRound && fight.character.poisonBattlesLeft > 0) {
    fight.poisonPerRound = config.weaponProfile.poisonPerRound;
    fight.character.poisonBattlesLeft--;
  }
  if (applyEntry && config.consumeItem) {
    if (!fight.character.items[config.consumeItem]) throw new RangeError('Required potion is unavailable');
    fight.character.items[config.consumeItem] = false;
  }
  if (applyEntry && config.entry) {
    const previousSkill = fight.character.skill;
    const damage = (config.entry.stamina ?? 0) + (config.entry.dice ? die(roll) : 0);
    fight.character.stamina = Math.max(0, fight.character.stamina - damage);
    fight.character.luck = Math.max(0, fight.character.luck - (config.entry.luck ?? 0));
    fight.character.skill = Math.max(0, Math.min(fight.character.skillInitial,
      fight.character.skill + (config.entry.skillChange ?? 0)));
    fight.events.push({kind:'entry', damage, luck:config.entry.luck ?? 0,skillChange:fight.character.skill-previousSkill});
  }
  settle(fight);
  return fight;
}
export function activeFightOpponents(fight, round = fight.round + 1) {
  return fight.enemies.flatMap((enemy, index) =>
    enemy.stamina && round >= (fight.config.opponentEntryRounds?.[index] ?? 1) ? [index] : [])
    .slice(0, fight.config.activeOpponents ?? fight.enemies.length);
}
export function selectFightTarget(previous, target) {
  requireFight(previous);
  integer(target, 0, previous.enemies.length - 1);
  const available = activeFightOpponents(previous);
  if (!previous.config.simultaneous || previous.pending || previous.roundSequence?.length || !available.includes(target)) {
    throw new RangeError('Cannot change target during this attack');
  }
  const fight = copy(previous);
  fight.target = target;
  fight.events = [];
  return fight;
}
export function attackModifier(fight, items) {
  const {character, config, round} = fight;
  let modifier = character.attackModifier + fight.nextFightPenalty + (config.attackModifier ?? 0);
  if (round <= (config.openingRounds ?? 0)) modifier += config.openingModifier ?? 0;
  if (fight.roundsLost >= (config.afterEnemyHits?.hits ?? Infinity)) modifier += config.afterEnemyHits.attackModifier ?? 0;
  // Weapon alternatives never stack. Encounter-specific weapon rules replace
  // the selected weapon's normal modifier rather than counting it twice.
  const selected = items.filter(item => character.items[item.key] && (!item.onlySection || item.onlySection === config.section)
    && !(config.weaponsDisabled && item.slot === 'weapon'));
  const weaponBonuses = selected.filter(item => item.slot === 'weapon').map(item => item.attackModifier ?? 0);
  if (weaponBonuses.length > 1) throw new RangeError('Choose one weapon');
  if (!items.some(item => item.slot === 'weapon' && character.items[item.key])) modifier += config.unarmedModifier ?? 0;
  modifier += weaponBonuses.length ? Math.max(...weaponBonuses) : 0;
  modifier += selected.filter(item => item.slot !== 'weapon').reduce((sum,item) => sum + (item.attackModifier ?? 0), 0);
  if (config.weaponProfile) {
    const profile = config.weaponProfile;
    modifier -= weaponBonuses.length ? Math.max(...weaponBonuses) : 0;
    const regular = profile.attackModifier ?? 0;
    const capped = profile.initialSkillCap && character.skillInitial >= profile.initialSkillCap;
    modifier += capped ? 0 : regular;
    if (fight.enemies[fight.target]?.demon && profile.demonAttackModifier !== undefined) {
      modifier += profile.demonAttackModifier - regular;
    }
  }
  for (const rule of config.itemModifiers ?? []) {
    if (character.items[rule.key]) modifier += rule.openingRounds && round <= rule.openingRounds ? rule.opening : rule.modifier;
  }
  return modifier;
}
function combatHazard(fight, timing, roll) {
  const hazard = fight.config.roundHazard;
  const afterHits = fight.config.afterEnemyHits;
  let damage = 0;
  if (hazard?.timing === timing && (!hazard.rollAtMost || die(roll) <= hazard.rollAtMost)) damage += hazard.damage;
  if (timing === 'start' && afterHits?.damage && fight.roundsLost >= afterHits.hits) damage += afterHits.damage;
  if (damage) {
    fight.character.stamina = Math.max(0, fight.character.stamina - damage);
    fight.events.push({kind:'extraDamage', damage});
  }
}
function finishRound(fight, roll) {
  if (fight.roundSequence) fight.roundSequence = fight.roundSequence.filter(index => fight.enemies[index].stamina > 0);
  if (fight.roundSequence?.length) {
    settle(fight);
    return;
  }
  combatHazard(fight, 'end', roll);
  for (const enemy of fight.enemies) {
    if (enemy.poisoned && enemy.stamina && fight.poisonPerRound) {
      const damage = Math.min(enemy.stamina, fight.poisonPerRound);
      enemy.stamina -= damage;
      fight.events.push({kind:'damage', target:enemy.displayName || enemy.name, damage});
    }
  }
  if (fight.config.roundDamageDice) {
    const damage = die(roll);
    fight.character.stamina = Math.max(0, fight.character.stamina - damage);
    fight.events.push({kind:'extraDamage', damage});
  }
  for (const cost of fight.config.roundStaminaCosts ?? []) {
    if (!fight.character.items[cost.key]) continue;
    const damage = integer(cost.damage, 1);
    fight.character.stamina = Math.max(0, fight.character.stamina - damage);
    fight.events.push({kind:'damage', target:'player', damage});
  }
  const allyTarget = fight.enemies[fight.roundPrimaryTarget];
  if (fight.config.allyRoundDamage && allyTarget?.stamina) {
    const damage = Math.min(allyTarget.stamina, integer(fight.config.allyRoundDamage, 1));
    allyTarget.stamina -= damage;
    fight.events.push({kind:'damage', target:allyTarget.displayName || allyTarget.name, damage});
  }
  const luckStop = fight.config.roundLimitLuck;
  if (fight.character.stamina && luckStop && fight.round >= luckStop.rounds) {
    const total = rollDice(roll), lucky = total <= fight.character.luck;
    fight.character.luck = Math.max(0, fight.character.luck - 1);
    fight.events.push({kind:'luck', total, lucky});
    finish(fight, lucky ? 'win' : 'loss', lucky ? luckStop.lucky : luckStop.unlucky);
    return;
  }
  settle(fight);
}
function woundFor(fight, direction, targetIndex, roll) {
  const enemy = fight.enemies[targetIndex], profile = fight.config.weaponProfile;
  let damage = direction === 'outgoing' ? fight.config.outgoingDamage ?? 2 : integer(fight.config.incomingDamage ?? 2, 1);
  if (direction === 'outgoing' && profile) {
    damage = enemy.stone ? profile.stoneDamage ?? profile.woundDamage : enemy.demon ? profile.demonDamage ?? profile.woundDamage : profile.woundDamage;
    if (fight.roundPlayerDouble && profile.doubleDamage !== undefined) damage = profile.doubleDamage;
  }
  const immune = direction === 'outgoing' && enemy.requiresMagic && !profile?.magical;
  const variance = fight.config.woundVariance?.[direction];
  let skillLoss;
  if (!immune && variance && (!variance.exceptWeapon || profile?.key !== variance.exceptWeapon)) {
    const result = die(roll);
    if (result >= (variance.rollAtLeast ?? 1) && result <= (variance.rollAtMost ?? 6)) {
      damage = variance.damage ?? damage;
      skillLoss = variance.skillLoss;
    }
  }
  return {direction, enemy:targetIndex, damage, immune, ...(skillLoss ? {skillLoss} : {})};
}

function highestAttackRound(fight, items, roll) {
  fight.round++;
  combatHazard(fight, 'start', roll);
  if (!fight.character.stamina) { settle(fight); return fight; }
  fight.roundPrimaryTarget = fight.target;
  const first = die(roll), second = die(roll);
  fight.roundPlayerDouble = first === second;
  const playerAttack = fight.character.skill + attackModifier(fight, items) + first + second;
  let bestAttack = playerAttack, winningOpponent = null, tied = false;
  const opponents = activeFightOpponents(fight, fight.round);
  for (const index of opponents) {
    const enemy = fight.enemies[index], enemyAttack = enemy.skill + rollDice(roll);
    fight.events.push({kind:'attack', enemy:enemy.displayName || enemy.name, playerAttack, enemyAttack});
    if (enemyAttack > bestAttack) {
      bestAttack = enemyAttack;
      winningOpponent = index;
      tied = false;
    } else if (enemyAttack === bestAttack) tied = true;
  }
  const direction = tied ? null : winningOpponent === null ? 'outgoing' : 'incoming';
  fight.lastRoundWon = direction === 'outgoing';
  fight.consecutiveLost = direction === 'incoming' ? fight.consecutiveLost + 1 : 0;
  if (direction === 'incoming') fight.roundsLost++;
  if (direction) fight.pending = woundFor(fight, direction, winningOpponent ?? fight.target, roll);
  else finishRound(fight, roll);
  return fight;
}

export function roundFight(previous, items, roll) {
  requireFight(previous);
  if (previous.pending) throw new RangeError('Resolve the wound first');
  const fight = copy(previous); fight.events = [];
  if (fight.config.simultaneous && fight.config.highestAttackOnly) return highestAttackRound(fight, items, roll);
  if (!fight.roundSequence?.length) {
    fight.round++;
    combatHazard(fight, 'start', roll);
    if (!fight.character.stamina) { settle(fight); return fight; }
    if (fight.config.simultaneous) {
      fight.roundSequence = activeFightOpponents(fight, fight.round);
      if (!fight.roundSequence.length) { finishRound(fight, roll); return fight; }
      if (!fight.roundSequence.includes(fight.target)) fight.target = fight.roundSequence[0];
    } else {
      fight.roundSequence = Array(integer(fight.config.attacksPerRound ?? 1, 1, 2)).fill(fight.target);
    }
    fight.roundPrimaryTarget = fight.target;
    if (fight.config.simultaneous && !fight.config.independentPlayerAttacks) {
      const first = die(roll), second = die(roll);
      fight.roundPlayerDouble = first === second;
      fight.roundPlayerAttack = fight.character.skill + attackModifier(fight, items) + first + second;
    } else fight.roundPlayerAttack = null;
  }
  const targetIndex = fight.roundSequence.shift(), enemy = fight.enemies[targetIndex];
  if (fight.round === 1 && fight.config.firstRoundOutcome) {
    const direction = fight.config.firstRoundOutcome;
    if (!['incoming','outgoing'].includes(direction)) throw new RangeError('Invalid opening round');
    fight.lastRoundWon = direction === 'outgoing';
    if (direction === 'incoming') { fight.roundsLost++; fight.consecutiveLost++; }
    fight.events.push({kind:'automaticRound',direction});
    fight.pending = {direction,enemy:targetIndex};
    return fight;
  }
  const enemyAttack = enemy.skill + rollDice(roll);
  let playerAttack = fight.roundPlayerAttack;
  if (playerAttack === null) {
    const first = die(roll), second = die(roll);
    fight.roundPlayerDouble = first === second;
    playerAttack = fight.character.skill + attackModifier(fight, items) + first + second;
  }
  fight.lastRoundWon = playerAttack > enemyAttack;
  const direction = playerAttack > enemyAttack ? 'outgoing' : playerAttack < enemyAttack ? 'incoming' : null;
  fight.consecutiveLost = direction === 'incoming' ? fight.consecutiveLost + 1 : 0;
  if (direction === 'incoming') fight.roundsLost++;
  fight.events.push({kind:'attack', enemy:enemy.displayName || enemy.name, playerAttack, enemyAttack});
  // In simultaneous combat, only the chosen target can be wounded. Other
  // opponents still attack against the same player Attack Strength.
  if (direction && !(direction === 'outgoing' && fight.config.simultaneous && targetIndex !== fight.roundPrimaryTarget)) {
    fight.pending = woundFor(fight, direction, targetIndex, roll);
  }
  else {
    if (fight.config.winsInARow) fight.consecutiveWins = 0;
    finishRound(fight, roll);
  }
  return fight;
}
export function resolveWound(previous, useLuck = false, roll) {
  requireFight(previous);
  if (!previous.pending || typeof useLuck !== 'boolean') throw new RangeError('No pending wound');
  const fight = copy(previous); fight.events = [];
  const {direction, enemy, skillLoss, escaping} = fight.pending;
  let lucky = null;
  if (useLuck) {
    if (!fight.character.luck) throw new RangeError('No Luck remaining');
    const total = rollDice(roll); lucky = total <= fight.character.luck;
    fight.character.luck = Math.max(0, fight.character.luck - 1);
    fight.events.push({kind:'luck', total, lucky});
  }
  const damage = fight.pending.immune ? 0 : damageWithLuck(direction, fight.pending.damage ?? (direction === 'outgoing' ? fight.config.outgoingDamage ?? 2 : 2), lucky);
  const target = direction === 'outgoing' ? fight.enemies[enemy] : fight.character;
  const previousStamina = target.stamina;
  target.stamina = Math.max(0, target.stamina - damage);
  if (fight.config.winsInARow) {
    fight.consecutiveWins = direction === 'outgoing' && damage > 0 ? (fight.consecutiveWins ?? 0) + 1 : 0;
  }
  if (direction === 'outgoing' && damage > 0 && fight.poisonPerRound) target.poisoned = true;
  fight.events.push({kind:'damage', target:direction === 'outgoing' ? target.displayName || target.name : 'player', damage});
  if (direction === 'incoming' && (skillLoss || fight.config.incomingSkillLoss)) {
    const loss = Math.min(fight.character.skill, integer(skillLoss ?? fight.config.incomingSkillLoss, 1));
    fight.character.skill -= loss;
    fight.events.push({kind:'skillLoss', n:loss});
  }
  if (direction === 'incoming' && !escaping && fight.config.incomingSkillCheck
      && rollDice(roll) >= fight.character.skill) {
    const rule = fight.config.incomingSkillCheck;
    const skill = Math.min(fight.character.skill, rule.skillLoss);
    const ferocity = Math.min(fight.character.ferocity ?? 0, rule.ferocityLoss ?? 0);
    fight.character.skill -= skill;
    if (fight.character.ferocity !== undefined) fight.character.ferocity -= ferocity;
    if (skill) fight.events.push({kind:'skillLoss', n:skill});
    if (ferocity) fight.events.push({kind:'ferocityLoss', n:ferocity});
  }
  if (direction === 'outgoing' && previousStamina && !target.stamina &&
      fight.config.firstDefeatRetaliation && fight.enemies.some(opponent => opponent.stamina) && !fight.defeatRetaliationApplied) {
    fight.defeatRetaliationApplied = true;
    fight.character.stamina = Math.max(0, fight.character.stamina - fight.config.firstDefeatRetaliation);
    fight.events.push({kind:'extraDamage', damage:fight.config.firstDefeatRetaliation});
  }
  fight.pending = null;
  if (escaping) {
    finish(fight, fight.character.stamina ? 'escaped' : 'loss',
      fight.character.stamina ? fight.config.escape.destination : fight.config.loss ?? null);
    return fight;
  }
  if (direction === 'incoming' && fight.config.loseOnLostRound) {
    finish(fight, 'loss');
    return fight;
  }
  finishRound(fight, roll);
  return fight;
}
export function pendingWoundValues(fight) {
  if (!fight?.pending) return {};
  const direction = fight.pending.direction;
  if (fight.pending.immune) return {damage:0,lucky:0,unlucky:0};
  const damage = fight.pending.damage ?? (direction === 'outgoing' ? fight.config.outgoingDamage ?? 2 : 2);
  return {damage, lucky:damageWithLuck(direction, damage, true), unlucky:damageWithLuck(direction, damage, false)};
}
export function canEscape(fight) {
  const rule = fight?.config.escape;
  return Boolean(fight?.status === 'active' && !fight.pending && rule && fight.round >= (rule.afterRounds ?? 0)
    && fight.target >= (rule.afterEnemies ?? 0) && fight.character.gold >= (rule.gold ?? 0)
    && (!rule.afterWinningRound || fight.lastRoundWon));
}
export function escapeFight(previous) {
  requireFight(previous);
  if (!canEscape(previous)) throw new RangeError('Cannot escape');
  const fight = copy(previous); fight.events = [];
  const damage = fight.config.escape.damage;
  fight.character.gold -= fight.config.escape.gold ?? 0;
  if (fight.config.escape.allowLuck && damage) {
    fight.pending = {direction:'incoming', enemy:fight.target, damage, escaping:true};
    return fight;
  }
  fight.character.stamina = Math.max(0, fight.character.stamina - damage);
  fight.events.push({kind:'damage', target:'player', damage});
  finish(fight, fight.character.stamina ? 'escaped' : 'loss', fight.character.stamina ? fight.config.escape.destination : null);
  return fight;
}
export function bypassFight(previous) {
  requireFight(previous);
  if (previous.round || previous.pending || !previous.config.bypass) throw new RangeError('Cannot bypass');
  const fight = copy(previous); fight.events = [];
  fight.character.nextFightPenalty = fight.nextFightPenalty;
  finish(fight, 'bypassed', fight.config.bypass.destination);
  return fight;
}
export function useProjectile(previous, item) {
  requireFight(previous);
  if (previous.pending || !item || !Number.isSafeInteger(item.damage) || item.damage < 1 || !previous.character.items[item.key]
    || item.usesStat && !previous.character[item.usesStat]) throw new RangeError('Projectile is unavailable');
  const fight = copy(previous); fight.events = [];
  if (item.usesStat) fight.character[item.usesStat]--;
  else fight.character.items[item.key] = false;
  const enemy = fight.enemies[fight.target];
  const damage = enemy.requiresMagic && !item.magical ? 0 : item.damage;
  enemy.stamina = Math.max(0, enemy.stamina - damage);
  fight.events.push({kind:'damage', target:enemy.displayName || enemy.name, damage});
  settle(fight); return fight;
}
export function recover(previous, method, rules = {}) {
  validateCharacter(previous, true);
  const character = copy(previous);
  if (method === 'provision') {
    if (!character.provisions) throw new RangeError('No provisions');
    character.provisions--; character.stamina = Math.min(character.staminaInitial, character.stamina + 4);
  } else if (method === 'potion') {
    if (!character.potionUses) throw new RangeError('No potion');
    character.potionUses--;
    const stat = {skill:'skill',strength:'stamina',fortune:'luck'}[character.potion];
    if (stat === 'luck' && rules.luckPotionIncreasesInitial !== false) character.luckInitial++;
    character[stat] = character[stat + 'Initial'];
  } else throw new RangeError('Invalid recovery');
  return character;
}
export function testLuck(previous, roll) {
  validateCharacter(previous, true);
  const character = copy(previous), total = rollDice(roll), lucky = total <= character.luck;
  character.luck = Math.max(0, character.luck - 1);
  return {character,total,lucky};
}
