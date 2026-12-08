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
  if (character.arrows !== undefined) integer(character.arrows, 0, 6);
  if (character.allyStamina !== undefined) integer(character.allyStamina, 0);
  if (character.enchantmentFights !== undefined) integer(character.enchantmentFights, 0);
  if (character.ferocity !== undefined) integer(character.ferocity);
  if (character.presence !== undefined) integer(character.presence, 0, 12);
  if (character.honour !== undefined) integer(character.honour, -10000);
  if (character.bonusAttackRounds !== undefined) integer(character.bonusAttackRounds, 0, 4);
  if (character.swordFavors !== undefined) integer(character.swordFavors, 0, 3);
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
    gold:defaults.rollGold ? rollDice(roll) + defaults.rollGold.bonus : defaults.gold,
    provisions:defaults.provisions, potion:'skill', potionUses:1,
    attackModifier:0, nextFightPenalty:0, items:copy(defaults.startingItems ?? {}), ...(defaults.extraStats ?? {}),
    ...(defaults.rollStartingFerocity ? {ferocity:die(roll) + Math.ceil(stamina / 2)} : {}),
    ...(defaults.rollStartingPresence ? {presence:4 + Math.ceil(die(roll) / 2)} : {}),
    ...(defaults.startingWeapon ? {items:{[defaults.startingWeapon]:true}} : {}),
    ...(defaults.noStartingPotion ? {potionUses:0} : {})};
}
function requireFight(fight) {
  if (!fight || fight.rulesVersion !== 1 || fight.status !== 'active') throw new RangeError('No active fight');
  validateCharacter(fight.character, true);
}
function finish(fight, status, destination = null) {
  const {config, character} = fight;
  for (const [stat, original] of Object.entries(fight.temporaryStats ?? {})) {
    character[stat + 'Initial'] = original.initial;
    const remaining = stat === 'stamina' ? character.stamina : character[stat] - original.added;
    character[stat] = Math.max(0, Math.min(remaining, original.current, original.initial));
  }
  if (fight.allyHelped) {
    const damage = Math.min(config.allySupport.staminaCost, character.allyStamina);
    character.allyStamina -= damage;
    fight.events.push({kind:'damage', target:config.allySupport.name, damage});
  }
  if (status === 'win' && config.winStaminaCost) {
    const damage = Math.min(config.winStaminaCost, character.stamina);
    character.stamina -= damage;
    fight.events.push({kind:'extraDamage', damage});
    if (!character.stamina) {
      status = 'loss';
      destination = null;
    }
  }
  if (status === 'win' && config.winLuckRecovery) {
    const n = Math.min(config.winLuckRecovery, character.luckInitial - character.luck);
    character.luck += n;
    if (n) fight.events.push({kind:'luckRecovery', n});
  }
  if (status === 'win' && config.winPresence) {
    const n = Math.min(config.winPresence, 12 - integer(character.presence, 0, 12));
    character.presence += n;
    if (n) fight.events.push({kind:'presenceGain', n});
  }
  if (status === 'win' && config.winLuckCost) {
    character.luck = Math.max(0, character.luck - config.winLuckCost);
  }
  if (fight.round && ['win','loss','escaped','cancelled'].includes(status)) {
    for (const key of config.fightCoatings ?? []) character.items[key] = false;
  }
  fight.status = status; fight.destination = destination;
  fight.events.push({kind:'outcome', status, destination});
}
export function cancelFight(previous) {
  requireFight(previous);
  const fight = copy(previous);
  fight.events = [];
  finish(fight, 'cancelled');
  return fight;
}
function winningDestination(fight) {
  const hitRoute = fight.config.winByIncomingHits;
  if (hitRoute && fight.roundsLost >= hitRoute.minimum) return hitRoute.destination;
  const rule = fight.config.winByItem;
  return rule && fight.character.items[rule.key] ? rule.destination : fight.config.win;
}
function settle(fight) {
  if (fight.pending) return;
  if (!fight.character.stamina) { finish(fight, 'loss', fight.config.loss ?? null); return; }
  const rule = fight.config;
  for (const [index, replacement] of (rule.opponentReplacements ?? []).entries()) {
    if (!replacement || fight.enemies[index]?.stamina !== 0 || fight.replacedOpponents?.includes(index)) continue;
    const [opponent] = validateOpponents([replacement],
      [{key:'skill',max:10000},{key:'stamina',min:1,max:10000}]);
    fight.enemies[index] = {...opponent, initialStamina:opponent.stamina};
    (fight.replacedOpponents ??= []).push(index);
  }
  const enemy = fight.enemies[fight.target];
  if (rule.victoryTarget !== undefined && !fight.enemies[rule.victoryTarget].stamina) {
    finish(fight, 'win', winningDestination(fight)); return;
  }
  if (rule.enemySurrendersAt && enemy?.stamina > 0 && enemy.stamina <= rule.enemySurrendersAt) {
    finish(fight, 'routed'); return;
  }
  if (rule.winsInARow && fight.consecutiveWins >= rule.winsInARow) {
    finish(fight, 'win', winningDestination(fight)); return;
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
    const destination = rule.cleanWin && !fight.roundsLost ? rule.cleanWin : winningDestination(fight);
    finish(fight, 'win', destination);
  } else if (rule.stopAfterRounds && !fight.roundSequence?.length && fight.round >= rule.stopAfterRounds) {
    finish(fight, 'routed');
  }
}
export function startFight(character, entry, {applyEntry = true, opponents, items = [], combatRules} = {}, roll) {
  validateCharacter(character, true);
  if (typeof applyEntry !== 'boolean') throw new RangeError('Invalid entry setting');
  const config = copy(entry ?? {section:'0', label:'Custom fight', win:null});
  config.weaponGuard ??= combatRules?.weaponGuard;
  config.swordFavorDamage ??= combatRules?.swordFavorDamage;
  config.fightCoatings ??= combatRules?.fightCoatings;
  if (combatRules?.swordDamageBonuses?.length) {
    config.swordDamageBonuses = [...combatRules.swordDamageBonuses, ...(config.swordDamageBonuses ?? [])];
  }
  if (config.requiredItem && !character.items[config.requiredItem]) {
    throw new RangeError('Required combat item is unavailable');
  }
  config.roundStaminaCosts ??= items.filter(item => item.roundStaminaCost)
    .map(item => ({key:item.key, damage:item.roundStaminaCost}));
  if (combatRules && !config.weaponsDisabled) {
    config.weaponProfile = copy(config.weaponOverride ??
      items.find(item => item.slot === 'weapon' && character.items[item.key]) ?? combatRules.unarmed);
  }
  if (config.requiredMagicWeapon && !config.weaponProfile?.magical) {
    throw new RangeError('A magical weapon is required');
  }
  if (combatRules?.skillPenaltyItem && character.items[combatRules.skillPenaltyItem]) {
    config.skillPenalty = combatRules.skillPenalty;
  }
  if (config.skillPenaltyWithoutItem && !character.items[config.skillPenaltyWithoutItem.key]) {
    config.skillPenalty = config.skillPenaltyWithoutItem.penalty;
  }
  if (combatRules?.skillPenaltyWithoutItem && !character.items[combatRules.skillPenaltyWithoutItem.key]) {
    config.skillPenalty = (config.skillPenalty ?? 0) + combatRules.skillPenaltyWithoutItem.penalty;
  }
  for (const modifier of config.enemyItemModifiers ?? []) {
    if (character.items[modifier.key]) {
      if (modifier.rounds) config.openingEnemyModifier = modifier;
      else config.enemiesAttackModifier = (config.enemiesAttackModifier ?? 0) + modifier.modifier;
    }
  }
  if (config.firstRoundWinItem && character.items[config.firstRoundWinItem]) config.firstRoundOutcome = 'outgoing';
  const supplied = config.reflectCharacter
    ? [{...entry.enemies[0], skill:character.skill, stamina:character.stamina}]
    : opponents ?? entry?.enemies;
  const enemies = validateOpponents(config.unwoundable ? supplied?.map(enemy => ({...enemy,stamina:1})) : supplied,
    [{key:'skill',max:10000},{key:'stamina',min:1,max:10000}]).map(enemy => ({...enemy, initialStamina:enemy.stamina}));
  if (entry && enemies.length !== entry.enemies.length) throw new RangeError('Invalid preset group size');
  const fight = {rulesVersion:1, config, enemies:config.randomOpponentCount ? enemies.slice(0,die(roll)) : enemies,
    character:copy(character), target:0, round:0,
    roundsLost:0, consecutiveLost:0, lastRoundWon:false, pending:null, events:[], status:'active', destination:null,
    nextFightPenalty:character.nextFightPenalty};
  if (config.presenceStaminaDivisor) {
    const enemy = fight.enemies[0];
    enemy.stamina += Math.floor(integer(character.presence, 0, 12) / config.presenceStaminaDivisor);
    enemy.initialStamina = enemy.stamina;
  }
  if (config.bow) fight.bow = {shots:0, stringBroken:false};
  if (config.duel) {
    if (config.duel.startAtPrintedStamina) fight.character.allyStamina = config.duel.allyStamina;
    integer(fight.character.allyStamina, 1, config.duel.allyStamina);
    fight.allyDueling = true;
  }
  if (combatRules?.allySupport && !config.duel && !config.stopOnIncoming && !config.weaponsDisabled
      && !config.countIncomingHits && !config.nonWoundingRounds && !config.bow?.only && !config.noCounterattack) {
    config.allySupport = copy(combatRules.allySupport);
  }
  fight.character.nextFightPenalty = 0;
  if (combatRules?.independentPlayerAttacks) config.independentPlayerAttacks = true;
  if (character.items[combatRules?.alternateMultiStrikeItem]) config.strikeAllOpponents = true;
  if (entry && combatRules?.chainBypassItem) config.chainBypassItem = combatRules.chainBypassItem;
  if (character.items[combatRules?.enemySkillPenaltyItem]) {
    for (const enemy of fight.enemies) enemy.skill = Math.max(0, enemy.skill - combatRules.enemySkillPenalty);
  }
  if (applyEntry && character.items[combatRules?.entryStaminaItem]) {
    const damage = combatRules.entryStaminaCost;
    fight.character.stamina = Math.max(0, fight.character.stamina - damage);
    fight.events.push({kind:'extraDamage',damage});
  }
  if (applyEntry && config.terrorEntry && fight.character.stamina) {
    const waves = die(roll) + 1, companions = integer(character.companions ?? 0, 0, 6);
    const excess = Math.max(0,waves-companions);
    fight.character.companions = Math.max(0,companions-waves);
    fight.character.luck = Math.max(0,character.luck-excess);
    fight.character.stamina = Math.max(0,fight.character.stamina-excess*3);
    config.attackModifier = (config.attackModifier ?? 0)+fight.character.companions;
    fight.events.push({kind:'terror',waves,survivors:fight.character.companions,damage:excess*3,luck:excess});
  } else if (config.terrorEntry) config.attackModifier = (config.attackModifier ?? 0) + (character.companions ?? 0);
  if (config.weaponProfile?.poisonPerRound && fight.character.poisonBattlesLeft > 0) {
    fight.poisonPerRound = config.weaponProfile.poisonPerRound;
    fight.character.poisonBattlesLeft--;
  }
  if ((applyEntry || config.removeOpponentsByDie) && config.consumeItem) {
    if (!fight.character.items[config.consumeItem]) throw new RangeError('Required potion is unavailable');
    fight.character.items[config.consumeItem] = false;
  }
  if (config.removeOpponentsByDie) {
    const removed = Math.min(fight.enemies.length, die(roll));
    fight.enemies = fight.enemies.slice(removed);
    fight.events.push({kind:'removedOpponents', n:removed});
    if (!fight.enemies.length) {
      finish(fight, 'bypassed', config.win);
      return fight;
    }
  }
  if (applyEntry && config.entry) {
    const previousSkill = fight.character.skill;
    const previousLuck = fight.character.luck;
    const dice = typeof config.entry.dice === 'boolean' ? Number(config.entry.dice) : integer(config.entry.dice ?? 0, 0, 2);
    const damage = (config.entry.stamina ?? 0) + (dice === 2 ? rollDice(roll) : dice === 1 ? die(roll) : 0);
    fight.character.stamina = Math.max(0, fight.character.stamina - damage);
    fight.character.luck = Math.max(0, Math.min(fight.character.luckInitial, previousLuck - (config.entry.luck ?? 0)));
    fight.character.skill = Math.max(0, Math.min(fight.character.skillInitial,
      fight.character.skill + (config.entry.skillChange ?? 0)));
    fight.events.push({kind:'entry', damage, luck:previousLuck-fight.character.luck,skillChange:fight.character.skill-previousSkill});
    if (config.entry.poisonDamage) applyPoison(fight, config.entry.poisonDamage, config.entry.protectionItem);
  }
  if (applyEntry && config.entryCheck && fight.character.stamina) {
    const check = config.entryCheck;
    const passed = rollEncounterCheck(fight, check, roll);
    applyEncounterEffect(fight, fight.target, passed ? check.pass : check.fail);
    if (!passed) {
      config.attackModifier = (config.attackModifier ?? 0) + (check.failAttackModifier ?? 0);
      config.firstRoundModifier = (config.firstRoundModifier ?? 0) + (check.failFirstRoundModifier ?? 0);
    }
  }
  if (config.temporaryStats && fight.character.stamina) {
    fight.temporaryStats = {};
    for (const stat of ['skill','stamina']) {
      const added = config.temporaryStats[stat];
      if (!added) continue;
      const current = fight.character[stat], initial = fight.character[stat + 'Initial'];
      fight.temporaryStats[stat] = {current, initial, added};
      fight.character[stat] += added;
      fight.character[stat + 'Initial'] = Math.max(initial, fight.character[stat]);
    }
  }
  if (applyEntry && config.openingSkillKill && fight.character.stamina) {
    const total = rollDice(roll), hit = total <= currentSkill(fight);
    fight.events.push({kind:'openingSkill', total, hit});
    if (hit) {
      const enemy = fight.enemies[fight.target];
      fight.events.push({kind:'damage', target:enemy.displayName || enemy.name, damage:enemy.stamina});
      enemy.stamina = 0;
    }
  }
  if (config.singleStrike) {
    fight.pending = {direction:'outgoing', enemy:fight.target, damage:config.singleStrike.damage};
  }
  settle(fight);
  if (fight.status === 'active' && config.freeOpeningAttackItem && fight.character.items[config.freeOpeningAttackItem]) {
    fight.pending = {...woundFor(fight, 'outgoing', fight.target, roll), freeOpeningAttack:true};
  }
  return fight;
}
export function activeFightOpponents(fight, round = fight.round + 1) {
  const alone = fight.config.advanceWhenAlone && fight.enemies.filter(opponent => opponent.stamina).length === 1;
  return fight.enemies.flatMap((enemy, index) =>
    enemy.stamina && (alone || round >= (fight.config.opponentEntryRounds?.[index] ?? 1)) ? [index] : [])
    .slice(0, fight.config.activeOpponents ?? fight.enemies.length);
}
export function selectFightTarget(previous, target) {
  requireFight(previous);
  integer(target, 0, previous.enemies.length - 1);
  const available = activeFightOpponents(previous);
  const choosesOpeningOrder = previous.config.orderSelectable && !previous.round && !previous.bow?.shots;
  if (!(previous.config.simultaneous || choosesOpeningOrder) || previous.pending || previous.roundSequence?.length || !available.includes(target)) {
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
  if (config.opposedTest?.diceOnly) return config.attackModifier ?? 0;
  modifier += fight.roundTacticModifier ?? 0;
  modifier += fight.enemyRollAttackModifier ?? 0;
  if (fight.roundAttackPenalty?.round === round) modifier += fight.roundAttackPenalty.modifier;
  if (round === 1) modifier += config.firstRoundModifier ?? 0;
  if (round <= (config.openingRounds ?? 0)) modifier += config.openingModifier ?? 0;
  if (config.lateAttackModifier && round >= config.lateAttackModifier.firstRound) modifier += config.lateAttackModifier.modifier;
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
    const applies = rule.unlessItem ? !character.items[rule.key] : character.items[rule.key];
    if (applies) modifier += rule.openingRounds && round <= rule.openingRounds ? rule.opening : rule.modifier;
  }
  return modifier;
}
function combatHazard(fight, timing, roll, spendLuck = false) {
  const hazard = fight.config.roundHazard;
  const afterHits = fight.config.afterEnemyHits;
  let damage = 0;
  if (hazard?.timing === timing && fight.round >= (hazard.firstRound ?? 1)) {
    let result = hazard.rollAtLeast || hazard.rollAtMost ? die(roll) : 1;
    if (hazard.bonusItem && fight.character.items[hazard.bonusItem.key]) result += hazard.bonusItem.modifier;
    if (spendLuck && hazard.luckBonus && fight.character.luck) {
      fight.character.luck--;
      result += hazard.luckBonus;
    }
    if (result >= (hazard.rollAtLeast ?? 1) && result <= (hazard.rollAtMost ?? 6)) damage += hazard.damage;
  }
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
  if (fight.character.stamina && fight.config.roundLuckToWin) {
    if (rollCombatLuck(fight,roll)) {finish(fight,'win',fight.config.roundLuckToWin);return;}
  }
  const luckStop = fight.config.roundLimitLuck;
  if (fight.character.stamina && luckStop && fight.round >= luckStop.rounds) {
    const total = rollDice(roll), lucky = total <= fight.character.luck;
    fight.character.luck = Math.max(0, fight.character.luck - 1);
    fight.events.push({kind:'luck', total, lucky});
    finish(fight, lucky ? 'win' : 'loss', lucky ? luckStop.lucky : luckStop.unlucky);
    return;
  }
  const injury = fight.config.winInjuryCheck;
  const injuryHit = injury?.requiresOrdinaryHit ? fight.ordinaryHit : fight.roundsLost;
  if (injury && fight.character.stamina && injuryHit && !fight.enemies.some(enemy => enemy.stamina)
      && die(roll) <= injury.rollAtMost) {
    const n = Math.min(fight.character.skill, injury.skillLoss);
    fight.character.skill -= n;
    if (n) fight.events.push({kind:'skillLoss', n});
  }
  const revival = fight.config.lastOpponentRevival;
  if (revival && !fight.revivalChecked && fight.character.stamina && fight.enemies.every(enemy => !enemy.stamina)) {
    fight.revivalChecked = true;
    if (!rollEncounterCheck(fight, {stat:'skill'}, roll)) {
      const enemy = fight.enemies[fight.target];
      enemy.stamina = enemy.initialStamina;
      fight.events.push({kind:'enemyStaminaRecovered',target:enemy.displayName || enemy.name,n:enemy.stamina});
    }
  }
  settle(fight);
}
function rollCombatLuck(fight, roll, {modifier=0, spend=true} = {}) {
  const total = rollDice(roll) + modifier, lucky = total <= fight.character.luck;
  if (spend) fight.character.luck = Math.max(0,fight.character.luck-1);
  fight.events.push({kind:'luck',total,lucky});
  return lucky;
}

function stopOnRoundStart(fight, roll) {
  const hazard = fight.config.openingRoundEffect;
  if (hazard && fight.round <= (hazard.lastRound ?? Infinity)) {
    let effect = hazard.effect;
    if (!effect) {
      const total = hazard.skill === undefined ? die(roll) : rollDice(roll);
      effect = hazard.rolls?.[total - 1] ?? (total <= hazard.skill ? hazard.pass : hazard.fail);
      fight.events.push({kind:'encounterRoll', total});
    }
    applyEncounterEffect(fight, fight.target, effect);
    settle(fight);
    if (fight.status !== 'active') return true;
  }
  const check = fight.config.roundStartCheck;
  if (!check || check.lastRound && fight.round > check.lastRound) return false;
  if (rollEncounterCheck(fight, check, roll)) return false;
  if (check.damage) {
    fight.character.stamina = Math.max(0, fight.character.stamina - check.damage);
    fight.events.push({kind:'extraDamage', damage:check.damage});
  }
  if (check.failure) {
    if (check.failure.status === 'loss') fight.character.stamina = 0;
    finish(fight, check.failure.status, check.failure.destination);
  } else if (!fight.character.stamina) settle(fight);
  return fight.status !== 'active';
}

function rollEncounterCheck(fight, check, roll) {
  const enemy = fight.enemies[fight.target];
  const score = check.stat === 'enemySkill' ? enemy.skill : fight.character[check.stat];
  const total = (check.stat === 'honour' ? die(roll) + score : rollDice(roll)) + (check.modifier ?? 0);
  const passed = check.stat === 'honour' ? total >= check.minimum : total <= score;
  if (check.stat === 'luck') fight.character.luck = Math.max(0, score - 1);
  fight.events.push({kind:'encounterCheck', stat:check.stat, total, passed,
    ...(check.stat === 'enemySkill' ? {enemy:enemy.displayName || enemy.name} : {})});
  return passed;
}
function applyPoison(fight, amount, protectionItem) {
  if (protectionItem && fight.character.items[protectionItem]) return;
  const damage = Math.min(fight.character.stamina, amount);
  if (!damage) return;
  fight.character.stamina -= damage;
  fight.poisonDamage = (fight.poisonDamage ?? 0) + damage;
  fight.events.push({kind:'poisonDamage', damage});
}

function applyEncounterEffect(fight, index, effect) {
  if (!effect) return;
  const enemy = fight.enemies[index], character = fight.character;
  const name = enemy.displayName || enemy.name;
  if (effect.enemySkill) {
    enemy.skill += effect.enemySkill;
    fight.events.push({kind:'enemySkillGain',target:name,n:enemy.skill});
  }
  if (effect.enemyHeal) {
    const recovered = Math.min(effect.enemyHeal, enemy.initialStamina - enemy.stamina);
    enemy.stamina += recovered;
    if (recovered) fight.events.push({kind:'enemyStaminaRecovered',target:name,n:recovered});
  }
  if (effect.luckLoss && character.luck) {
    const n = Math.min(effect.luckLoss, character.luck);
    character.luck -= n;
    fight.events.push({kind:'luckLoss',n});
  }
  if (effect.enemyDamage) {
    const damage = Math.min(enemy.stamina, effect.enemyDamage);
    enemy.stamina -= damage;
    fight.events.push({kind:'damage',target:name,damage});
  }
  if (effect.damage) {
    character.stamina = Math.max(0, character.stamina - effect.damage);
    fight.events.push({kind:'extraDamage',damage:effect.damage});
  }
  if (effect.poison) applyPoison(fight, effect.poison.damage, effect.poison.protectionItem);
}

function applyIncomingRoundEffect(fight, index, roll) {
  const table = fight.config.incomingRoundEffects;
  if (!table) return false;
  const total = die(roll), effect = table[total - 1];
  fight.events.push({kind:'encounterRoll', total});
  if (effect?.wound !== undefined) fight.pending = {direction:'incoming', enemy:index, damage:effect.wound};
  else {
    applyEncounterEffect(fight, index, effect);
    finishRound(fight, roll);
  }
  return true;
}

function applyIncomingCheck(fight, roll) {
  const check = fight.config.incomingCheck;
  if (!check || !fight.character.stamina || check.once && fight.incomingCheckUsed) return false;
  if (check.stat === 'die') {
    const total = die(roll);
    const failed = total <= check.failureAtMost;
    fight.events.push({kind:'encounterRoll', total});
    fight.incomingCheckUsed = true;
    if (!failed) return false;
  } else {
    if (check.enemySkillFirst && !rollEncounterCheck(fight, {stat:'enemySkill'}, roll)) return false;
    if (rollEncounterCheck(fight, check, roll)) return false;
    if (check.once) fight.incomingCheckUsed = true;
  }
  if (check.skillLoss) {
    const n = Math.min(fight.character.skill, check.skillLoss);
    fight.character.skill -= n;
    if (n) fight.events.push({kind:'skillLoss',n});
  }
  if (check.attackModifier) fight.config.attackModifier = (fight.config.attackModifier ?? 0) + check.attackModifier;
  if (check.nextFightPenalty) fight.character.nextFightPenalty = Math.min(fight.character.nextFightPenalty, check.nextFightPenalty);
  if (!check.destination) return false;
  fight.pending = null;
  finish(fight, 'routed', check.destination);
  return true;
}

function woundFor(fight, direction, targetIndex, roll, enemyAttack) {
  const enemy = fight.enemies[targetIndex], profile = fight.config.weaponProfile;
  const guard = fight.config.weaponGuard;
  if (direction === 'incoming' && guard && fight.character.items[guard.item] &&
      enemy.weaponAttack && !fight.guardedOpponents?.includes(targetIndex)) {
    (fight.guardedOpponents ??= []).push(targetIndex);
    fight.events.push({kind:'guardedHit', enemy:enemy.displayName || enemy.name});
    return {direction, enemy:targetIndex, damage:0, immune:true, guarded:true};
  }
  let damage = direction === 'outgoing' ? fight.config.outgoingDamage ?? 2 : integer(fight.config.incomingDamage ?? 2, 1);
  if (direction === 'incoming') {
    damage = fight.config.opponentOpeningDamage?.[targetIndex]?.[fight.round - 1]
      ?? fight.config.openingIncomingDamage?.[fight.round - 1] ?? damage;
    const strongHit = fight.config.enemyAttackWound;
    if (strongHit && enemyAttack >= strongHit.minimum) damage = strongHit.damage;
  }
  const charge = fight.config.incomingCharge;
  const charged = direction === 'incoming' && charge && !fight.incomingChargeSpent && fight.round <= charge.lastRound;
  if (charged) damage = charge.damage;
  if (direction === 'outgoing' && profile) {
    damage = enemy.stone ? profile.stoneDamage ?? profile.woundDamage : enemy.demon ? profile.demonDamage ?? profile.woundDamage : profile.woundDamage;
    if (fight.roundPlayerDouble && profile.doubleDamage !== undefined) damage = profile.doubleDamage;
    if (fight.usedEnchantment && enemy[profile.chargedDamage.targetFlag]) {
      damage = profile.chargedDamage.damage;
    }
    if (profile.woundDamageByDie && !Object.hasOwn(fight.config.outgoingDamageByWeapon ?? {}, profile.key) &&
        !(fight.config.damageWithoutItem && !fight.character.items[fight.config.damageWithoutItem.key])) {
      damage = profile.woundDamageByDie[die(roll)-1];
    }
  }
  if (direction === 'outgoing' && fight.config.damageWithoutItem && !fight.character.items[fight.config.damageWithoutItem.key]) {
    damage = fight.config.damageWithoutItem.damage;
  }
  if (direction === 'outgoing' && fight.config.outgoingDamageByWeapon) {
    damage = fight.config.outgoingDamageByWeapon[profile?.key ?? 'none'] ?? damage;
  }
  const immune = direction === 'outgoing' && enemy.requiresMagic && !profile?.magical;
  const variance = fight.config.woundVariance?.[direction];
  let skillLoss;
  if (direction === 'incoming' && fight.config.incomingDamageByDie) damage = fight.config.incomingDamageByDie[die(roll)-1];
  if (!immune && variance && (!variance.exceptWeapon || profile?.key !== variance.exceptWeapon)) {
    const result = die(roll);
    if (result >= (variance.rollAtLeast ?? 1) && result <= (variance.rollAtMost ?? 6)) {
      damage = variance.damage ?? damage;
      skillLoss = variance.skillLoss;
    }
  }
  if (direction === 'outgoing' && !immune && profile?.sword) {
    for (const bonus of fight.config.swordDamageBonuses ?? []) {
      if (fight.character.items[bonus.key] && fight.round <= (bonus.rounds ?? Infinity)) damage += bonus.damage;
    }
  }
  if (direction === 'outgoing' && fight.brokenWeapon) damage = fight.config.weaponBreakOnLossMargin.damage;
  return {direction, enemy:targetIndex, damage, immune, ...(skillLoss ? {skillLoss} : {}), ...(charged ? {charged:true} : {})};
}

function dispelWeaponGuard(fight, attack) {
  const guard = fight.config.weaponGuard;
  if (guard && fight.character.items[guard.item] && attack >= guard.dispelAt) {
    fight.character.items[guard.item] = false;
    fight.events.push({kind:'guardDispelled'});
  }
}

function applyEnemyAttackEffects(fight, attack, dice) {
  const rule = fight.config.enemyAttackEffect;
  if (!rule || (rule.exact !== undefined && attack !== rule.exact) ||
      (rule.minimum !== undefined && attack < rule.minimum) ||
      (rule.diceMinimum !== undefined && dice < rule.diceMinimum)) return;
  if (rule.attackModifier !== undefined) fight.enemyRollAttackModifier = rule.attackModifier;
  if (rule.nextRoundModifier !== undefined) {
    fight.nextRoundPenalty = {round:fight.round + 1, modifier:rule.nextRoundModifier};
  }
  if (rule.nextRoundAutomaticDamage !== undefined) {
    fight.nextAutomaticRound = {round:fight.round + 1, damage:rule.nextRoundAutomaticDamage};
  }
  if (rule.damage) {
    fight.character.stamina = Math.max(0, fight.character.stamina - rule.damage);
    fight.events.push({kind:'extraDamage', damage:rule.damage});
  }
}

function currentSkill(fight) {
  return Math.max(0, fight.character.skill - (fight.config.skillPenalty ?? 0));
}

function extraAttack(fight, items, roll) {
  const first = die(roll), second = die(roll);
  return {score:currentSkill(fight) + attackModifier(fight, items) + first + second, double:first === second};
}

function enemyAttackModifier(fight) {
  const opening = fight.config.openingEnemyModifier;
  return (fight.config.enemiesAttackModifier ?? 0) + (opening && fight.round <= opening.rounds ? opening.modifier : 0);
}

function attackMisses(fight, roll) {
  const miss = fight.config.outgoingMiss;
  if (!miss || fight.character.items[miss.exceptItem]) return false;
  const total = die(roll);
  fight.events.push({kind:'encounterRoll', total});
  if (total < miss.minimum) return false;
  fight.events.push({kind:'attackMiss'});
  finishRound(fight, roll);
  return true;
}

function useExtraAttackRound(fight) {
  if (!fight.character.bonusAttackRounds || fight.config.opposedTest) return false;
  fight.character.bonusAttackRounds--;
  return true;
}

function highestAttackRound(fight, items, roll, spendHazardLuck) {
  fight.round++;
  combatHazard(fight, 'start', roll, spendHazardLuck);
  if (!fight.character.stamina) { settle(fight); return fight; }
  if (stopOnRoundStart(fight, roll)) return fight;
  fight.roundPrimaryTarget = fight.target;
  const first = die(roll), second = die(roll);
  fight.roundPlayerDouble = first === second;
  const firstAttack = currentSkill(fight) + attackModifier(fight, items) + first + second;
  const bonusAttack = useExtraAttackRound(fight) ? extraAttack(fight, items, roll) : null;
  const playerAttack = Math.max(firstAttack, bonusAttack?.score ?? -Infinity);
  if (bonusAttack && bonusAttack.score > firstAttack) fight.roundPlayerDouble = bonusAttack.double;
  let bestAttack = playerAttack, bestEnemyAttack = -Infinity, winningOpponent = null, tied = false;
  const opponents = activeFightOpponents(fight, fight.round);
  for (const index of opponents) {
    const enemy = fight.enemies[index], enemyAttack = enemy.skill + rollDice(roll) + enemyAttackModifier(fight);
    fight.events.push({kind:'attack', enemy:enemy.displayName || enemy.name, playerAttack:firstAttack, enemyAttack});
    dispelWeaponGuard(fight, enemyAttack);
    bestEnemyAttack = Math.max(bestEnemyAttack, enemyAttack);
    if (enemyAttack > bestAttack) {
      bestAttack = enemyAttack;
      winningOpponent = index;
      tied = false;
    } else if (enemyAttack === bestAttack) tied = true;
  }
  if (bonusAttack) {
    fight.events.push({kind:'secondAttack', playerAttack:bonusAttack.score,
      enemyAttack:bestEnemyAttack, enemy:fight.enemies[fight.target].displayName || fight.enemies[fight.target].name});
  }
  const direction = tied ? null : winningOpponent === null ? 'outgoing' : 'incoming';
  fight.lastRoundWon = direction === 'outgoing';
  fight.consecutiveLost = direction === 'incoming' ? fight.consecutiveLost + 1 : 0;
  if (direction === 'incoming') fight.roundsLost++;
  if (direction === 'incoming' && applyIncomingRoundEffect(fight, winningOpponent, roll)) return fight;
  if (direction) {
    if (direction === 'outgoing' && bonusAttack && Math.min(firstAttack, bonusAttack.score) > bestEnemyAttack) {
      fight.repeatPlayerWound = bonusAttack.score > firstAttack ? first === second : bonusAttack.double;
    }
    fight.pending = woundFor(fight, direction, winningOpponent ?? fight.target, roll, bestEnemyAttack);
  }
  else finishRound(fight, roll);
  return fight;
}

function allyAttack(fight, ally, enemy, enemyAttack, roll, direct) {
  const attack = ally.allySkill + rollDice(roll);
  const name = enemy.displayName || enemy.name;
  fight.events.push({kind:'allyAttack', ally:ally.name, enemy:name, playerAttack:attack, enemyAttack});
  if (attack > enemyAttack) {
    const damage = Math.min(enemy.stamina, 2);
    enemy.stamina -= damage;
    fight.events.push({kind:'damage', target:name, damage});
  } else if (direct && attack < enemyAttack) {
    const damage = Math.min(fight.character.allyStamina, 2);
    fight.character.allyStamina -= damage;
    fight.events.push({kind:'damage', target:ally.name, damage});
  }
}

function applyRoundDecision(fight, direction, roll) {
  const rule = fight.config.decisiveRoll;
  if (!rule || !direction || direction === 'incoming' && rule.outgoingMinimum) return false;
  const first = die(roll);
  const second = rule.doubles ? die(roll) : null;
  const success = rule.doubles ? first === second : first >= rule.outgoingMinimum;
  fight.events.push({kind:'decisiveRoll', first, second, success});
  if (success) {
    finish(fight, direction === 'outgoing' ? 'win' : 'loss',
      direction === 'outgoing' ? winningDestination(fight) : fight.config.loss ?? null);
  } else {
    finishRound(fight, roll);
  }
  return true;
}

export function canSpendRoundLuck(fight) {
  return Boolean(fight?.status === 'active' && !fight.pending && !fight.roundSequence?.length &&
    fight.config.roundHazard?.timing === 'start' && fight.config.roundHazard.luckBonus && fight.character.luck &&
    fight.round + 1 >= (fight.config.roundHazard.firstRound ?? 1));
}

export function canUseAlternateAttack(fight) {
  return Boolean(fight?.status === 'active' && !fight.pending && !fight.roundSequence?.length
    && fight.config.alternateAttack && !(fight.config.alternateAttack.once && fight.alternateAttackUsed));
}

export function roundFight(previous, items, roll, {spendHazardLuck = false, alternateAttack = false} = {}) {
  requireFight(previous);
  if (alternateAttack && !canUseAlternateAttack(previous)) throw new RangeError('Alternate attack is unavailable');
  if (previous.pending) throw new RangeError('Resolve the wound first');
  if (spendHazardLuck && !canSpendRoundLuck(previous)) throw new RangeError('Cannot spend Luck for this round');
  const fight = copy(previous); fight.events = [];
  if (fight.config.bow?.only) {
    finish(fight, 'routed', fight.bow.shots ? fight.config.bow.onExhausted : fight.config.bow.onSkip ?? fight.config.bow.onExhausted);
    return fight;
  }
  if (fight.allyDueling) {
    fight.round++;
    const ally = fight.config.duel;
    const enemy = fight.enemies[fight.target];
    allyAttack(fight, ally, enemy, enemy.skill + rollDice(roll), roll, true);
    if (!fight.character.allyStamina) {
      fight.allyDueling = false;
      if (!ally.continueAsPlayer) finish(fight, 'loss');
    } else {
      settle(fight);
    }
    return fight;
  }
  if (!fight.round && fight.config.openingStrike && !fight.bow?.shots
      && items.some(item => item.slot === 'weapon' && fight.character.items[item.key])) {
    const enemy = fight.enemies[fight.target];
    const damage = Math.min(enemy.stamina, fight.config.openingStrike);
    enemy.stamina -= damage;
    fight.events.push({kind:'damage', target:enemy.displayName || enemy.name, damage});
    settle(fight);
    if (fight.status !== 'active') return fight;
  }
  if (fight.config.simultaneous && fight.config.highestAttackOnly) return highestAttackRound(fight, items, roll, spendHazardLuck);
  if (!fight.roundSequence?.length) {
    fight.round++;
    fight.roundTacticModifier = alternateAttack ? fight.config.alternateAttack.modifier ?? 0 : 0;
    if (alternateAttack) fight.alternateAttackUsed = true;
    const freeWound = alternateAttack && fight.config.alternateAttack.freeDamage;
    if (freeWound) {
      fight.pending = {direction:'outgoing',enemy:fight.target,damage:freeWound};
      return fight;
    }
    const tactic = alternateAttack && fight.config.alternateAttack.check;
    if (tactic) {
      applyEncounterEffect(fight, fight.target, {damage:tactic.damage});
      if (fight.character.stamina && rollEncounterCheck(fight, tactic, roll)) {
        finish(fight, 'win', fight.config.alternateAttack.destination);
      } else finishRound(fight, roll);
      return fight;
    }
    if (fight.nextRoundPenalty) {
      fight.roundAttackPenalty = fight.nextRoundPenalty;
      delete fight.nextRoundPenalty;
    }
    combatHazard(fight, 'start', roll, spendHazardLuck);
    if (!fight.character.stamina) { settle(fight); return fight; }
    if (fight.nextAutomaticRound?.round === fight.round) {
      useExtraAttackRound(fight);
      const {damage} = fight.nextAutomaticRound;
      delete fight.nextAutomaticRound;
      fight.character.stamina = Math.max(0, fight.character.stamina - damage);
      fight.roundsLost++;
      fight.consecutiveLost++;
      fight.lastRoundWon = false;
      fight.events.push({kind:'automaticRound', direction:'incoming'}, {kind:'extraDamage', damage});
      finishRound(fight, roll);
      return fight;
    }
    if (fight.config.startLuckToContinue && !rollCombatLuck(fight,roll,{spend:false})) {
      finish(fight,'routed',fight.config.startLuckToContinue);return fight;
    }
    if (stopOnRoundStart(fight, roll)) return fight;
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
      fight.roundPlayerAttack = currentSkill(fight) + attackModifier(fight, items) + first + second;
    } else fight.roundPlayerAttack = null;
  }
  const targetIndex = fight.roundSequence.shift(), enemy = fight.enemies[targetIndex];
  const enchantment = fight.config.weaponProfile?.chargedDamage;
  if (enchantment && !fight.usedEnchantment && fight.character.enchantmentFights > 0 && enemy[enchantment.targetFlag]) {
    fight.character.enchantmentFights--;
    fight.usedEnchantment = true;
  }
  if (fight.round === 1 && fight.config.firstRoundOutcome) {
    const direction = fight.config.firstRoundOutcome;
    if (!['incoming','outgoing'].includes(direction)) throw new RangeError('Invalid opening round');
    fight.lastRoundWon = direction === 'outgoing';
    if (direction === 'incoming') { fight.roundsLost++; fight.consecutiveLost++; }
    fight.events.push({kind:'automaticRound',direction});
    if (direction === 'outgoing' && attackMisses(fight, roll)) return fight;
    fight.pending = woundFor(fight, direction, targetIndex, roll);
    return fight;
  }
  const firstEnemyDie=die(roll), secondEnemyDie=die(roll);
  let enemyDice = firstEnemyDie + secondEnemyDie;
  if (fight.config.extraEnemyDieUnless && !fight.character.items[fight.config.extraEnemyDieUnless]) {
    enemyDice = Math.max(firstEnemyDie,secondEnemyDie) + Math.max(Math.min(firstEnemyDie,secondEnemyDie),die(roll));
  }
  const breakable = fight.config.weaponBreakOnEnemyDouble;
  if (breakable && firstEnemyDie===secondEnemyDie && fight.character.items[breakable]) {
    fight.character.items[breakable]=false;
    fight.character.skill=Math.max(0,fight.character.skill-1);
    fight.events.push({kind:'weaponBreak'});
  }
  const opposed = fight.config.opposedTest;
  const enemyAttack = (opposed?.diceOnly ? 0 : enemy.skill) + enemyDice + enemyAttackModifier(fight);
  applyEnemyAttackEffects(fight, enemyAttack, firstEnemyDie + secondEnemyDie);
  if (!opposed) dispelWeaponGuard(fight, enemyAttack);
  let playerAttack = fight.roundPlayerAttack;
  if (playerAttack === null) {
    const first = die(roll), second = die(roll);
    fight.roundPlayerDouble = first === second;
    playerAttack = (opposed?.diceOnly ? 0 : currentSkill(fight)) + attackModifier(fight, items) + first + second;
  }
  const firstPlayerAttack = playerAttack;
  const firstPlayerDouble = fight.roundPlayerDouble;
  const second = !fight.config.simultaneous && useExtraAttackRound(fight) ? extraAttack(fight, items, roll) : null;
  if (second && second.score > playerAttack) {
    playerAttack = second.score;
    fight.roundPlayerDouble = second.double;
  }
  fight.lastRoundWon = playerAttack > enemyAttack;
  const direction = playerAttack > enemyAttack ? 'outgoing' : playerAttack < enemyAttack ? 'incoming' : null;
  fight.consecutiveLost = direction === 'incoming' ? fight.consecutiveLost + 1 : 0;
  if (direction === 'incoming') {
    fight.roundsLost++;
    if (fight.config.enemySkillGainOnHit) {
      enemy.skill += fight.config.enemySkillGainOnHit;
      fight.events.push({kind:'enemySkillGain',target:enemy.displayName || enemy.name,n:enemy.skill});
    }
  }
  fight.events.push({kind:'attack', enemy:enemy.displayName || enemy.name, playerAttack:firstPlayerAttack, enemyAttack});
  if (second) {
    fight.events.push({kind:'secondAttack', playerAttack:second.score, enemyAttack,
      enemy:enemy.displayName || enemy.name});
  }
  const lethalAttack = fight.config.enemyAttackEffect?.lethalOnExact;
  if (lethalAttack !== undefined && enemyAttack === lethalAttack) {
    fight.character.stamina = 0;
    finish(fight, 'loss', fight.config.loss ?? null);
    return fight;
  }
  if (!fight.character.stamina) { settle(fight); return fight; }
  if (direction === 'incoming' && (fight.config.stopOnIncoming || fight.config.immediateLossOnIncoming)) {
    finish(fight, 'loss', fight.config.stopOnIncoming ?? null);
    return fight;
  }
  if (direction === 'incoming' && fight.config.roundLossLimit && fight.roundsLost >= fight.config.roundLossLimit.count) {
    finish(fight, 'routed', fight.config.roundLossLimit.destination);
    return fight;
  }
  if (direction === 'outgoing' && fight.config.firstWinningRound) {
    finish(fight, 'routed', fight.config.firstWinningRound);
    return fight;
  }
  if (applyRoundDecision(fight, direction, roll)) return fight;
  if (direction === 'incoming' && fight.config.skillInPlaceOfStamina) {
    const loss = Math.min(fight.character.skill, fight.config.skillInPlaceOfStamina);
    fight.character.skill -= loss;
    fight.events.push({kind:'skillLoss', n:loss});
    finishRound(fight, roll);
    return fight;
  }
  if (opposed) {
    if (direction === 'outgoing' || direction === null && opposed.tieWins) {
      finish(fight, 'routed', opposed.success);
    } else if (direction === 'incoming' && fight.round >= (opposed.attempts ?? 1)) {
      finish(fight, 'routed', opposed.failure);
    }
    return fight;
  }
  if (direction === 'incoming' && applyIncomingRoundEffect(fight, targetIndex, roll)) return fight;
  const weaponBreak = fight.config.weaponBreakOnLossMargin;
  if (weaponBreak && !fight.brokenWeapon && enemyAttack - playerAttack >= weaponBreak.margin) {
    fight.brokenWeapon = true;
    fight.events.push({kind:'weaponBreak'});
  }
  if (direction === 'outgoing' && alternateAttack) {
    finish(fight, 'routed', fight.config.alternateAttack.destination);
    return fight;
  }
  if (direction === 'outgoing' && attackMisses(fight, roll)) return fight;
  const ally = fight.config.allySupport;
  if (ally && targetIndex === fight.roundPrimaryTarget && fight.character.items[ally.item] && fight.character.allyStamina > 0) {
    fight.allyHelped = true;
    allyAttack(fight, ally, enemy, enemyAttack, roll, false);
  }
  if (fight.config.countIncomingHits && direction === 'incoming') {
    fight.events.push({kind:'countedHit', n:fight.roundsLost});
    finishRound(fight, roll);
    return fight;
  }
  if (fight.config.nonWoundingRounds || (fight.config.noCounterattack && direction === 'incoming')) {
    if (fight.config.winsInARow) {
      fight.consecutiveWins = direction === 'outgoing' ? (fight.consecutiveWins ?? 0) + 1 : 0;
    }
    finishRound(fight, roll);
    return fight;
  }
  const forcedHit = fight.config.forcedEnemyHit;
  const enemyHitsAnyway = forcedHit && (forcedHit.exact === undefined
    ? enemyAttack >= forcedHit.minimum : enemyAttack === forcedHit.exact);
  if (enemyHitsAnyway) {
    const counter = woundFor(fight, 'incoming', targetIndex, roll, enemyAttack);
    if (!counter.immune) {
      counter.damage = forcedHit.damage ?? counter.damage;
      counter.failSkillPenalty = forcedHit.failSkillPenalty;
    }
    if (direction === 'outgoing') fight.counterWound = counter;
    else {
      if (direction !== 'incoming') fight.roundsLost++;
      fight.pending = counter;
      return fight;
    }
  }
  // In simultaneous combat, only the chosen target can be wounded. Other
  // opponents still attack against the same player Attack Strength.
  if (direction && !(direction === 'outgoing' && (!enemy.stamina || fight.config.unwoundable ||
        fight.config.itemRequiredToWound && !fight.character.items[fight.config.itemRequiredToWound] ||
        fight.config.simultaneous && !fight.config.strikeAllOpponents && targetIndex !== fight.roundPrimaryTarget))) {
    if (direction === 'outgoing' && second && Math.min(firstPlayerAttack, second.score) > enemyAttack) {
      fight.repeatPlayerWound = second.score > firstPlayerAttack ? firstPlayerDouble : second.double;
    }
    fight.pending = woundFor(fight, direction, targetIndex, roll, enemyAttack);
  }
  else if (fight.counterWound) {
    applyCounterWound(fight);
  } else {
    if (fight.config.winsInARow) fight.consecutiveWins = 0;
    finishRound(fight, roll);
  }
  return fight;
}
function applyCounterWound(fight) {
  fight.pending = fight.counterWound;
  delete fight.counterWound;
  fight.roundsLost++;
}

export function swordFavorDamage(fight) {
  return fight?.status === 'active' && fight.pending?.direction === 'outgoing' && !fight.pending.immune &&
    fight.config.weaponProfile?.sword && fight.character.swordFavors > 0 ? fight.config.swordFavorDamage ?? 0 : 0;
}

export function resolveWound(previous, useLuck = false, roll, {useSwordFavor = false} = {}) {
  requireFight(previous);
  if (!previous.pending || typeof useLuck !== 'boolean') throw new RangeError('No pending wound');
  const favorDamage = useSwordFavor ? swordFavorDamage(previous) : 0;
  if (useSwordFavor && (!favorDamage || useLuck)) throw new RangeError('Sword favor is unavailable');
  if (previous.pending.guarded && useLuck) throw new RangeError('The hit was already blocked');
  if (previous.pending.direction === 'bowMiss') return resolveBowMiss(previous, useLuck, roll);
  const fight = copy(previous); fight.events = [];
  const {direction, enemy, skillLoss, escaping, freeOpeningAttack} = fight.pending;
  let lucky = null;
  if (useLuck) {
    if (!fight.character.luck) throw new RangeError('No Luck remaining');
    lucky = rollCombatLuck(fight,roll,{modifier:fight.config.woundLuckModifier});
  }
  if (favorDamage) {
    fight.character.swordFavors--;
    fight.events.push({kind:'swordFavor', n:fight.character.swordFavors});
  }
  const damage = fight.pending.immune ? 0 : favorDamage ||
    damageWithLuck(direction, fight.pending.damage ?? (direction === 'outgoing' ? fight.config.outgoingDamage ?? 2 : 2), lucky);
  const target = direction === 'outgoing' ? fight.enemies[enemy] : fight.character;
  const previousStamina = target.stamina;
  target.stamina = Math.max(0, target.stamina - damage);
  if (direction === 'incoming' && !escaping && !fight.pending.immune) {
    if (fight.pending.charged) fight.incomingChargeSpent = true;
    else if (fight.config.winInjuryCheck?.requiresOrdinaryHit) fight.ordinaryHit = true;
    if (fight.config.markInjury && !fight.markedInjury) {
      fight.markedInjury = true;
      fight.events.push({kind:'markedInjury'});
    }
  }
  if (direction === 'outgoing' && fight.config.restoreDamageDealt) {
    const recovered = Math.min(fight.character.staminaInitial-fight.character.stamina,previousStamina-target.stamina);
    fight.character.stamina += recovered;
    if (recovered) fight.events.push({kind:'healed',n:recovered});
  }
  if (fight.config.winsInARow) {
    fight.consecutiveWins = direction === 'outgoing' && damage > 0 ? (fight.consecutiveWins ?? 0) + 1 : 0;
  }
  if (direction === 'outgoing' && damage > 0 && fight.poisonPerRound) target.poisoned = true;
  fight.events.push({kind:'damage', target:direction === 'outgoing' ? target.displayName || target.name : 'player', damage});
  const poison = fight.config.incomingPoison;
  if (poison && direction === 'incoming' && !escaping && !fight.pending.immune
      && fight.round <= (poison.lastRound ?? Infinity) && (poison.opponent === undefined || poison.opponent === enemy)) {
    applyPoison(fight, poison.damage, poison.protectionItem);
  }
  if (direction === 'incoming' && !escaping && !fight.pending.immune && applyIncomingCheck(fight, roll)) return fight;
  const phase = fight.config.enemyStaminaCounterattack;
  if (phase && direction === 'outgoing' && damage && !fight.staminaCounterattackUsed && target.stamina <= phase.threshold) {
    fight.staminaCounterattackUsed = true;
    if (target.stamina || previousStamina <= phase.threshold) {
      const extra = die(roll);
      fight.character.stamina = Math.max(0, fight.character.stamina - extra);
      fight.events.push({kind:'extraDamage', damage:extra});
    }
  }
  if (direction === 'incoming' && !escaping && !fight.pending.guarded && fight.config.incomingPresenceLoss) {
    const n = Math.min(integer(fight.character.presence, 0, 12), fight.config.incomingPresenceLoss);
    fight.character.presence -= n;
    fight.events.push({kind:'presenceLoss', n});
    if (!fight.character.presence) {
      fight.pending = null;
      finish(fight, 'loss', fight.config.loss ?? null);
      return fight;
    }
  }
  if (direction === 'incoming' && !escaping && target.stamina && fight.config.incomingExtraDamageDie) {
    const extra = die(roll);
    target.stamina = Math.max(0, target.stamina - extra);
    fight.events.push({kind:'extraDamage', damage:extra});
  }
  const delayedPenalty = fight.config.incomingRoundPenalty;
  if (direction === 'incoming' && !escaping && fight.round === delayedPenalty?.round) {
    fight.nextRoundPenalty = {round:fight.round + 1, modifier:delayedPenalty.modifier};
  }
  const failSkillPenalty = fight.pending.failSkillPenalty;
  if (failSkillPenalty && target.stamina && !rollEncounterCheck(fight, {stat:'skill'}, roll)) {
    fight.nextRoundPenalty = {round:fight.round + 1, modifier:failSkillPenalty};
  }
  if (fight.config.singleStrike) {
    fight.pending = null;
    if (target.stamina) finish(fight, 'routed', fight.config.singleStrike.onSurvival);
    else settle(fight);
    return fight;
  }
  const reaction = fight.config.enemyReaction;
  if (reaction && direction === 'outgoing' && target.stamina > 0 && damage > 0) {
    const total = rollDice(roll);
    if (total > target.stamina) {
      const second = die(roll);
      fight.pending = null;
      finish(fight, 'routed', second > target.stamina ? reaction.flee : reaction.grapple);
      return fight;
    }
  }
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
  if (direction === 'outgoing' && previousStamina && !target.stamina && fight.config.plagueAfterDefeat) {
    const result = die(roll);
    fight.events.push({kind:'plague',n:result});
    if (result===6) {
      fight.character.stamina=0;
      finish(fight,'loss');
      return fight;
    }
  }
  if (escaping) {
    finish(fight, fight.character.stamina ? 'escaped' : 'loss',
      fight.character.stamina ? fight.config.escape.destination : fight.config.loss ?? null);
    return fight;
  }
  if (direction === 'incoming' && fight.config.loseOnLostRound) {
    finish(fight, 'loss');
    return fight;
  }
  if (Object.hasOwn(fight,'repeatPlayerWound')) {
    const secondDouble = fight.repeatPlayerWound;
    delete fight.repeatPlayerWound;
    if (target.stamina && fight.character.stamina) {
      fight.roundPlayerDouble = secondDouble;
      fight.pending = woundFor(fight, 'outgoing', enemy, roll);
      return fight;
    }
  }
  if (freeOpeningAttack) settle(fight);
  else if (fight.counterWound) applyCounterWound(fight);
  else finishRound(fight, roll);
  return fight;
}
function canUseOpeningShot(fight) {
  return Boolean(fight?.status === 'active' && !fight.round && !fight.pending && fight.bow
    && fight.bow.shots < fight.config.bow.maxShots && fight.enemies[fight.target]?.stamina > 0);
}
export function canShootBow(fight) {
  return canUseOpeningShot(fight) && !fight.bow.stringBroken && fight.character.arrows > 0
    && (fight.config.bow.itemKeys ?? ['bow']).some(key => fight.character.items[key]);
}
export function canThrowBowAlternative(fight) {
  return canUseOpeningShot(fight) && Boolean(fight.character.items[fight.config.bow.alternativeItem]);
}
function settleBowShot(fight, hit, damageOnHit = 2, alternative = false) {
  const rule = fight.config.bow;
  if (hit) {
    const enemy = fight.enemies[fight.target];
    const damage = Math.min(enemy.stamina, damageOnHit);
    enemy.stamina -= damage;
    fight.events.push({kind:'damage', target:enemy.displayName || enemy.name, damage});
    if (rule.onHit && (!alternative || !enemy.stamina)) {
      finish(fight, 'routed', rule.onHit);
      return;
    }
  }
  settle(fight);
  if (rule.only && fight.status === 'active' && !canShootBow(fight) && !canThrowBowAlternative(fight)) {
    finish(fight, 'routed', rule.onExhausted);
  }
}
export function shootBow(previous, roll) {
  requireFight(previous);
  if (!canShootBow(previous)) throw new RangeError('Bow shot is unavailable');
  const fight = copy(previous); fight.events = [];
  fight.character.arrows--;
  if (fight.config.orderSelectable && !fight.bow.shots) fight.target = 0;
  fight.bow.shots++;
  const rule = fight.config.bow;
  const penalty = rule.penaltyItem && fight.character.items[rule.penaltyItem] && !fight.character.items[rule.exemptItem]
    ? rule.penalty : 0;
  const total = rollDice(roll) + penalty, hit = total <= currentSkill(fight);
  fight.events.push({kind:'bowShot', total, hit});
  if (!hit && fight.character.luck && !rule.noLuckRetry) {
    fight.pending = {direction:'bowMiss'};
  } else {
    settleBowShot(fight, hit);
  }
  return fight;
}
export function throwBowAlternative(previous, roll) {
  requireFight(previous);
  if (!canThrowBowAlternative(previous)) throw new RangeError('Alternative shot is unavailable');
  const fight = copy(previous); fight.events = [];
  fight.character.items[fight.config.bow.alternativeItem] = false;
  if (fight.config.orderSelectable && !fight.bow.shots) fight.target = 0;
  fight.bow.shots++;
  const total = rollDice(roll), hit = total <= currentSkill(fight);
  fight.events.push({kind:'bowAlternative', total, hit});
  settleBowShot(fight, hit, hit ? die(roll) : 0, true);
  return fight;
}
function resolveBowMiss(previous, useLuck, roll) {
  const fight = copy(previous); fight.events = [];
  fight.pending = null;
  if (useLuck && !fight.character.luck) throw new RangeError('No Luck remaining');
  const hit = useLuck && rollCombatLuck(fight, roll);
  if (useLuck && !hit) {
    fight.bow.stringBroken = true;
    fight.events.push({kind:'bowStringBreak'});
  }
  settleBowShot(fight, hit);
  return fight;
}
export function pendingWoundValues(fight) {
  if (!fight?.pending || fight.pending.direction === 'bowMiss') return {};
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
export function escapeFight(previous, roll) {
  requireFight(previous);
  if (!canEscape(previous)) throw new RangeError('Cannot escape');
  const fight = copy(previous); fight.events = [];
  const rule = fight.config.escape;
  let damage = rule.damage ?? 0;
  if (rule.randomHits) {
    const total = die(roll);
    damage += Math.ceil(total / (rule.randomHits.divisor ?? 1)) * rule.randomHits.damage;
    fight.events.push({kind:'encounterRoll', total});
  }
  fight.character.gold = rule.forfeitGold ? 0 : fight.character.gold - (rule.gold ?? 0);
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
  if (previous.round || previous.pending || !previous.config.bypass ||
      previous.config.bypass.requiredItem && !previous.character.items[previous.config.bypass.requiredItem]) throw new RangeError('Cannot bypass');
  const fight = copy(previous); fight.events = [];
  fight.character.nextFightPenalty = fight.nextFightPenalty;
  finish(fight, 'bypassed', fight.config.bypass.destination);
  return fight;
}
export function bindFight(previous) {
  requireFight(previous);
  const key = previous.config.chainBypassItem;
  if (!key || !previous.character.items[key] || previous.round || previous.pending) throw new RangeError('Chain is unavailable');
  const fight = copy(previous);
  fight.events = [];
  fight.character.items[key] = false;
  fight.character.nextFightPenalty = fight.nextFightPenalty;
  finish(fight, 'win', winningDestination(fight));
  return fight;
}
export function canUseProjectile(fight, item) {
  return Boolean(fight?.status === 'active' && !fight.pending
    && Number.isSafeInteger(item?.damage) && item.damage > 0 && fight.character.items[item.key]
    && (!item.usesStat || fight.character[item.usesStat])
    && (!item.sections || item.sections.includes(fight.config.section)));
}
export function useProjectile(previous, item, roll) {
  requireFight(previous);
  if (!canUseProjectile(previous, item)) throw new RangeError('Projectile is unavailable');
  const fight = copy(previous); fight.events = [];
  if (item.usesStat) fight.character[item.usesStat]--;
  else fight.character.items[item.key] = false;
  if (item.hitMinimum) {
    const n = die(roll), hit = n >= item.hitMinimum;
    fight.events.push({kind:'projectileRoll', n, hit});
    if (!hit) return fight;
  }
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
