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
  for (const key of ['regularBullets', 'silverBullets']) {
    if (character[key] !== undefined) integer(character[key]);
  }
  if (character.arrows !== undefined) integer(character.arrows, 0, 6);
  if (character.bolts !== undefined) integer(character.bolts, 0, 10000);
  if (character.powderCharges !== undefined) integer(character.powderCharges, 0, 6);
  if (character.sureLuckUses !== undefined) integer(character.sureLuckUses, 0, 3);
  if (character.metalGear !== undefined) integer(character.metalGear);
  if (character.allyStamina !== undefined) integer(character.allyStamina, 0);
  if (character.enchantmentFights !== undefined) integer(character.enchantmentFights, 0);
  if (character.ferocity !== undefined) integer(character.ferocity);
  if (character.presence !== undefined) integer(character.presence, 0, 12);
  if (character.honour !== undefined) integer(character.honour, -10000);
  if (character.faith !== undefined) integer(character.faith);
  if (character.will !== undefined) integer(character.will, 1);
  if (character.bloodPoints !== undefined) integer(character.bloodPoints, -10000);
  if (character.infection !== undefined) integer(character.infection);
  if (character.poison !== undefined) integer(character.poison);
  if (character.antidoteDoses !== undefined) integer(character.antidoteDoses, 0, 3);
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
  const rollTotal = count => Array.from({length:integer(count, 1, 3)}, () => die(roll))
    .reduce((sum, value) => sum + value, 0);
  const skill = defaults.fixedScores ? integer(defaults.fixedScores.skill, 1)
    : Math.ceil(die(roll) / integer(defaults.skillDieDivisor ?? 1, 1, 6)) + (bonuses.skill ?? 6);
  const stamina = defaults.fixedScores ? integer(defaults.fixedScores.stamina, 1) : rollTotal(defaults.staminaDice ?? 2) + (bonuses.stamina ?? 12);
  const luck = defaults.fixedScores ? integer(defaults.fixedScores.luck, 1) : die(roll) + (bonuses.luck ?? 6);
  const extraSkills = Object.fromEntries(Object.entries(defaults.skillOffsets ?? {})
    .map(([field, offset]) => [field, Math.max(0, skill + offset)]));
  return {skill, skillInitial:skill, stamina, staminaInitial:stamina, luck, luckInitial:luck,
    gold:defaults.rollGold ? rollTotal(defaults.rollGold.dice ?? 2) + defaults.rollGold.bonus : defaults.gold,
    provisions:defaults.provisions, potion:'skill', potionUses:1,
    attackModifier:0, nextFightPenalty:0, items:copy(defaults.startingItems ?? {}), ...(defaults.extraStats ?? {}), ...extraSkills,
    ...(defaults.rollStartingFerocity ? {ferocity:die(roll) + Math.ceil(stamina / 2)} : {}),
    ...(defaults.rollStartingPresence ? {presence:4 + Math.ceil(die(roll) / 2)} : {}),
    ...(defaults.startingFaithBonus !== undefined ? {faith:die(roll) + defaults.startingFaithBonus} : {}),
    ...(defaults.startingWeapon ? {items:{[defaults.startingWeapon]:true}} : {}),
    ...(defaults.profile ? {profile:defaults.profile} : {}),
    ...(defaults.noStartingPotion ? {potionUses:0} : {})};
}
function requireFight(fight) {
  if (!fight || fight.rulesVersion !== 1 || fight.status !== 'active') throw new RangeError('No active fight');
  validateCharacter(fight.character, true);
}
function equipFightWeapon(fight, items, weapon) {
  for (const item of items) {
    if (item.slot === 'weapon') fight.character.items[item.key] = item.key === weapon.key;
  }
  fight.config.weaponProfile = copy(weapon);
}
function addInfection(fight, amount) {
  fight.character.infection = (fight.character.infection ?? 0) + amount;
  fight.events.push({kind:'infectionGain', n:amount});
}
function addPoisonPoints(fight, count) {
  fight.character.poison = Math.min(10000, (fight.character.poison ?? 0) + integer(count, 1));
  fight.events.push({kind:'poisonPoints', n:count, total:fight.character.poison});
}
function fatalPoison(fight) {
  return fight.config.poisonLimit !== undefined && fight.character.poison >= fight.config.poisonLimit;
}
function finish(fight, status, destination = null) {
  if (status === 'win') {
    const poison = (fight.config.victoryPoisonPoints ?? 0) +
      (fight.poisonousBiteReceived ? fight.config.victoryPoisonPointsIfBitten ?? 0 : 0);
    if (poison) addPoisonPoints(fight, poison);
  }
  if (fatalPoison(fight)) {
    status = 'loss';
    destination = fight.config.loss ?? null;
  }
  const {config, character} = fight;
  if (Object.hasOwn(fight, 'priorDuelAllyStamina')) {
    if (fight.priorDuelAllyStamina === null) delete character.allyStamina;
    else character.allyStamina = fight.priorDuelAllyStamina;
    delete fight.priorDuelAllyStamina;
  }
  if (fight.temporaryWoundSkillLoss) {
    character.skill = Math.min(character.skillInitial, character.skill + fight.temporaryWoundSkillLoss);
    delete fight.temporaryWoundSkillLoss;
  }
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
  const injury = config.winStaminaCostOnHit;
  const injuryCost = fight.roundsLost && injury
    ? character.items[injury.item] ? injury.withItem : injury.damage
    : 0;
  const winCost = (config.winStaminaCost ?? 0) + injuryCost;
  if (status === 'win' && winCost) {
    const damage = Math.min(winCost, character.stamina);
    character.stamina -= damage;
    fight.events.push({kind:'extraDamage', damage});
    if (!character.stamina) {
      status = 'loss';
      destination = null;
    }
  }
  const winLuckRecovery = config.winLuckRecovery ?? (!fight.tookWound ? config.cleanWinLuckRecovery : 0);
  if (status === 'win' && (config.winStaminaRecovery || config.winStaminaRecoveryFromDefeated)) {
    const defeatedStamina = fight.enemies.reduce((total, enemy) =>
      total + (!enemy.stamina ? enemy.initialStamina : 0), 0);
    const recovery = config.winStaminaRecovery ??
      Math.floor(defeatedStamina / config.winStaminaRecoveryFromDefeated);
    const profile = config.winStaminaRecoveryProfile;
    const target = !profile || profile === character.profile ? character
      : fight.reserveForm?.profile === profile ? fight.reserveForm : null;
    const n = target ? Math.min(recovery, target.staminaInitial - target.stamina) : 0;
    if (target) target.stamina += n;
    if (target && target === fight.reserveForm) character.reserveStamina = target.stamina;
    if (n) fight.events.push({kind:'healed', n});
  }
  if (status === 'win' && config.winWillChange) changeWill(fight, config.winWillChange);
  if (status === 'win' && winLuckRecovery) {
    const n = Math.min(winLuckRecovery, character.luckInitial - character.luck);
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
  const injuryByDamage = config.winSkillCostByDamage;
  if (status === 'win' && injuryByDamage && fight.incomingDamageTaken >= injuryByDamage.minimum) {
    applyEncounterEffect(fight, 0, {skillLoss:injuryByDamage.amount});
  }
  if (status === 'win' && config.winFaithCost) {
    character.faith = Math.max(0, (character.faith ?? 0) - config.winFaithCost);
    fight.events.push({kind:'faithLoss', n:config.winFaithCost});
  }
  if (status === 'win' && config.winFaithRecovery) {
    character.faith = (character.faith ?? 0) + config.winFaithRecovery;
    fight.events.push({kind:'faithRecovery', n:config.winFaithRecovery});
  }
  if (status === 'win' && config.winInfection) addInfection(fight, config.winInfection);
  if (status === 'win' && character.items[config.winConsumesWeaponTrait]) {
    character.items[config.winConsumesWeaponTrait] = false;
    fight.events.push({kind:'weaponDisenchanted'});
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
  const attrition = fight.config.winByStaminaFraction;
  if (attrition && fight.character.stamina <= fight.startingStamina * attrition.fraction) return attrition.destination;
  const late = fight.config.lateWin;
  if (late && fight.round > late.afterRound) return late.destination;
  const hitRoute = fight.config.winByIncomingHits;
  if (hitRoute && fight.roundsLost >= hitRoute.minimum) return hitRoute.destination;
  const rule = fight.config.winByItem;
  return rule && fight.character.items[rule.key] ? rule.destination
    : fight.config.winByProfile?.[fight.character.profile] ?? fight.config.win;
}
function resolveLostForm(fight) {
  const {character, config} = fight;
  const rule = config.formReversion;
  const threshold = rule?.thresholds?.[character.profile];
  if (threshold === undefined) return false;
  const woundLimit = rule.wounds?.[character.profile];
  if (character.stamina > threshold && !(woundLimit && fight.formWounds >= woundLimit)) return false;
  const route = config.formLossDestinations?.[character.profile];
  if (route !== undefined) {
    finish(fight, 'routed', route);
    return true;
  }
  const reserve = fight.reserveForm;
  if (!reserve) {
    fight.events.push({kind:'formLost'});
    finish(fight, 'routed', null);
    return true;
  }
  const from = character.profile;
  for (const [modifier, byProfile] of [
    ['attackModifier', config.profileAttackModifiers], ['enemiesAttackModifier', config.profileEnemyModifiers],
  ]) {
    if (byProfile) config[modifier] = (config[modifier] ?? 0) - (byProfile[from] ?? 0) + (byProfile[reserve.profile] ?? 0);
  }
  Object.assign(character, reserve);
  if (config.reversionWeapon) {
    if (config.weaponProfile?.key) character.items[config.weaponProfile.key] = false;
    config.weaponProfile = copy(config.reversionWeapon);
    character.items[config.reversionWeapon.key] = true;
  }
  delete fight.reserveForm;
  delete fight.formWounds;
  delete fight.profileBleeding;
  fight.events.push({kind:'formReverted'});
  return false;
}
function settle(fight) {
  if (fight.pending) return;
  if (resolveLostForm(fight)) return;
  if (!fight.character.stamina || fatalPoison(fight)) { finish(fight, 'loss', fight.config.loss ?? null); return; }
  const rule = fight.config;
  if (fight.personalCombatStats && !fight.personalCombatStats.stamina) {
    finish(fight, 'loss', rule.loss ?? null);
    return;
  }
  if (rule.gearErosion && !fight.character[rule.gearErosion.stock]) {
    finish(fight, 'escaped', rule.win); return;
  }
  for (const [index, replacement] of (rule.opponentReplacements ?? []).entries()) {
    if (!replacement || fight.enemies[index]?.stamina !== 0 || fight.replacedOpponents?.includes(index)) continue;
    const [opponent] = validateOpponents([replacement],
      [{key:'skill',max:10000},{key:'stamina',min:1,max:10000}]);
    fight.enemies[index] = {...opponent, initialStamina:opponent.stamina};
    (fight.replacedOpponents ??= []).push(index);
  }
  const enemy = fight.enemies[fight.target];
  const opponentDeadline = rule.opponentRoundDeadline;
  if (opponentDeadline && !fight.roundSequence?.length && enemy?.stamina > 0 &&
      fight.opponentRounds?.[fight.target] >= opponentDeadline.round) {
    finish(fight, 'routed', opponentDeadline.destination);
    return;
  }
  if (rule.defeatsRequired && fight.enemies.filter(opponent => !opponent.stamina).length >= rule.defeatsRequired) {
    finish(fight, 'win', winningDestination(fight)); return;
  }
  if (rule.victoryTarget !== undefined && !fight.enemies[rule.victoryTarget].stamina) {
    finish(fight, 'win', winningDestination(fight)); return;
  }
  const surrendering = rule.surrenderOpponent === 'survivor' ? fight.enemies.find(opponent => opponent.stamina)
    : rule.surrenderOpponent === undefined ? enemy : fight.enemies[rule.surrenderOpponent];
  if (rule.enemySurrendersAt && surrendering?.stamina > 0 && surrendering.stamina <= rule.enemySurrendersAt &&
      (rule.surrenderOpponent === undefined || fight.enemies.every(opponent => opponent === surrendering || !opponent.stamina))) {
    finish(fight, 'routed', rule.enemySurrenderDestination); return;
  }
  if ((rule.winsInARow && fight.consecutiveWins >= rule.winsInARow) ||
      (rule.totalRoundWins && fight.totalRoundWins >= rule.totalRoundWins)) {
    finish(fight, rule.survivalOutcome ?? 'win', winningDestination(fight)); return;
  }
  if (rule.roundLossLimit?.afterWound && fight.roundsLost >= rule.roundLossLimit.count) {
    finish(fight, 'routed', rule.roundLossLimit.destination);
    return;
  }
  const damageLimit = rule.incomingDamageLimit;
  if (damageLimit && fight.incomingDamageTaken >= damageLimit.amount) {
    finish(fight, 'routed', damageLimit.destination); return;
  }
  const staminaStop = rule.stopAtPlayerStamina;
  if (staminaStop && (staminaStop.exact ? fight.character.stamina === staminaStop.value : fight.character.stamina <= staminaStop.value)) {
    finish(fight, 'routed', staminaStop.destination); return;
  }
  const thresholdEnemy = rule.thresholdOpponent === undefined ? fight.enemies[fight.target] : fight.enemies.at(rule.thresholdOpponent);
  if (rule.stopAtEnemyStamina !== undefined && thresholdEnemy?.stamina <= rule.stopAtEnemyStamina &&
      (rule.thresholdOpponent === undefined || rule.thresholdWithOtherOpponents ||
        fight.enemies.every(opponent => opponent === thresholdEnemy || !opponent.stamina))) {
    finish(fight, rule.thresholdOutcome ?? 'win', thresholdEnemy.stamina === 0 && rule.defeatDestination !== undefined
      ? rule.defeatDestination : winningDestination(fight)); return;
  }
  const lossStreak = rule.consecutiveLoss;
  const consecutiveLosses = lossStreak?.byRound ? fight.consecutiveRoundsLost : fight.consecutiveLost;
  if (lossStreak && consecutiveLosses >= lossStreak.count) {
    if (lossStreak.fatal) fight.character.stamina = 0;
    finish(fight, lossStreak.fatal ? 'loss' : 'routed', lossStreak.destination ?? null);
    return;
  }
  if (rule.surviveRounds && !fight.roundSequence?.length && fight.round >= rule.surviveRounds) {
    finish(fight, rule.survivalOutcome ?? 'win', rule.win); return;
  }
  if (!fight.enemies[fight.target]?.stamina) fight.target = fight.enemies.findIndex(enemy => enemy.stamina > 0);
  const deadline = rule.roundDeadline;
  const deadlineRound = deadline?.bySkill ? Math.max(0, fight.character.skill + (deadline.roundOffset ?? 0)) : deadline?.round;
  if (deadline && !fight.roundSequence?.length && fight.round >= deadlineRound
      && (fight.target >= 0 || !deadline.winOnFinalRound)) {
    finish(fight, deadline.loss ? 'loss' : 'routed', deadline.destination); return;
  }
  if (fight.target < 0) {
    const effect = rule.winProfileEffects?.[fight.character.profile];
    if (effect && !fight.winProfileEffectApplied) {
      fight.winProfileEffectApplied = true;
      applyEncounterEffect(fight, 0, effect);
      if (resolveLostForm(fight)) return;
      if (!fight.character.stamina) { finish(fight, 'loss', rule.loss ?? null); return; }
    }
    const destination = rule.cleanWin && !fight.roundsLost ? rule.cleanWin : winningDestination(fight);
    finish(fight, rule.victoryOutcome ?? 'win', destination);
  } else if (rule.stopAfterRounds && !fight.roundSequence?.length && fight.round >= rule.stopAfterRounds) {
    finish(fight, 'routed');
  }
}
export function startFight(character, entry, {applyEntry = true, opponents, items = [], combatRules} = {}, roll) {
  validateCharacter(character, true);
  if (typeof applyEntry !== 'boolean') throw new RangeError('Invalid entry setting');
  const config = copy(entry ?? {section:'0', label:'Custom fight', win:null});
  const combatant = config.alternateCombatant;
  let personalCombatStats;
  if (combatant) {
    const skill = integer(character[combatant.skillField]);
    const stamina = integer(character[combatant.staminaField], 1);
    const personalDamage = applyEntry ? combatant.personalEntryDamage ?? 0 : 0;
    personalCombatStats = {
      skill:Math.max(0, character.skill - (applyEntry ? combatant.personalEntrySkillLoss ?? 0 : 0)),
      skillInitial:character.skillInitial,
      stamina:Math.max(0, character.stamina - personalDamage), staminaInitial:character.staminaInitial,
      attackModifier:character.attackModifier, nextFightPenalty:character.nextFightPenalty,
    };
    character = {...character, skill, skillInitial:Math.max(skill, 1), stamina, staminaInitial:stamina,
      attackModifier:0, nextFightPenalty:0};
  }
  const support = combatRules?.combatSupport;
  if (support && character.items[support.item] && !combatant && !config.combatSupportIncluded) {
    config.attackModifier = (config.attackModifier ?? 0) + support.attackModifier;
    config.outgoingDamageModifier = (config.outgoingDamageModifier ?? 0) + support.outgoingDamage;
    config.incomingDamageReduction = (config.incomingDamageReduction ?? 0) + support.incomingReduction;
  }
  const damageItem = config.outgoingDamageItem;
  if (damageItem && character.items[damageItem.item]) {
    config.outgoingDamageModifier = (config.outgoingDamageModifier ?? 0) + damageItem.damage;
  }
  if (config.roundDeadline?.subtractSkillFrom !== undefined) {
    config.roundDeadline.round = Math.max(0, config.roundDeadline.subtractSkillFrom - character.skill);
  }
  if (combatRules?.openingActionsBySkill && !config.openingActions && !config.noOpeningActions) {
    config.openingActions = copy(combatRules.openingActionsBySkill);
    config.openingActionLimitBySkill = true;
    config.openingActionsPerOpponent = !config.simultaneous;
  }
  if (!config.openingActions && !config.noOpeningActions && combatRules?.openingActions) {
    config.openingActions = copy(combatRules.openingActions);
  }
  if (config.armourItem === undefined && combatRules?.armourItem) config.armourItem = combatRules.armourItem;
  if (config.joust) {
    const mountedSkill = character.items[config.joust.ride];
    const lanceSkill = character.items[config.joust.lance] && character.items[config.joust.lanceSkill];
    config.attackModifier = (config.attackModifier ?? 0) - Number(!mountedSkill) - Number(!lanceSkill);
  }
  if (config.sequentialWithItem && character.items[config.sequentialWithItem]) config.simultaneous = false;
  config.oddRoundGuardItem ??= combatRules?.oddRoundGuardItem;
  config.poisonLimit ??= combatRules?.poisonLimit;
  config.edgedArmourSave ??= combatRules?.edgedArmourSave;
  config.armourSaves ??= combatant ? undefined : combatRules?.armourSaves;
  if (config.skipEntryProfiles?.includes(character.profile)) applyEntry = false;
  if (config.profileAttackModifiers?.[character.profile]) {
    config.attackModifier = (config.attackModifier ?? 0) + config.profileAttackModifiers[character.profile];
  }
  if (config.profileEnemyModifiers?.[character.profile]) {
    config.enemiesAttackModifier = (config.enemiesAttackModifier ?? 0) + config.profileEnemyModifiers[character.profile];
  }
  config.extraAttackBestOnly ??= combatRules?.extraAttackBestOnly;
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
    const weaponOverride = config.weaponOverrides?.[config.weaponProfile?.key];
    if (weaponOverride) Object.assign(config.weaponProfile, weaponOverride);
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
  let supplied = config.reflectCharacter
    ? [{...entry.enemies[0], skill:character.skill, stamina:character.stamina}]
    : opponents ?? entry?.enemies;
  if (config.opponentSkillOffsets) supplied = supplied.map((enemy, index) => {
    const offset = config.opponentSkillOffsets[index];
    return offset === undefined || offset === null ? enemy : {...enemy, skill:Math.max(0, character.skill + offset)};
  });
  const enemies = validateOpponents(config.unwoundable || config.disarmTargets
    ? supplied?.map(enemy => ({...enemy,stamina:1})) : supplied,
    [{key:'skill',max:10000},{key:'stamina',min:1,max:10000}]).map(enemy => ({...enemy, initialStamina:enemy.stamina}));
  if (entry && (enemies.length > entry.enemies.length ||
      !entry.adjustableOpponentCount && enemies.length !== entry.enemies.length)) {
    throw new RangeError('Invalid preset group size');
  }
  const repeat = config.repeatFirstOpponent;
  let repeatRoll;
  if (config.omitFirstOpponentWithItem && character.items[config.omitFirstOpponentWithItem]) {
    enemies.shift();
    if (config.opponentEntryRounds) {
      config.opponentEntryRounds.shift();
      config.opponentEntryRounds[0] = 1;
    }
  }
  if (repeat) {
    const rolled = repeat.roll ? die(roll) : integer(character[repeat.field], 0, 100);
    if (repeat.roll) repeatRoll = rolled;
    const quantity = Math.min(98, Math.max(repeat.minimum ?? 0, rolled + (repeat.offset ?? 0) -
      (repeat.subtractSkill ? character.skill : 0) -
      (character.items[repeat.reduceWithItem] ? repeat.reduction : 0)));
    const first = enemies[0];
    enemies.splice(0, 1, ...Array.from({length:quantity}, (_, index) => ({
      ...first, displayName:quantity > 1 ? `${first.displayName} #${index + 1}` : first.displayName,
    })));
  }
  let count = enemies.length;
  if (config.randomOpponentCount && (!config.randomCountOptional || applyEntry)) {
    const face = die(roll);
    count = Array.isArray(config.randomOpponentCount)
      ? config.randomOpponentCount[face - 1] : face + (config.randomOpponentCountBonus ?? 0);
  }
  const fight = {rulesVersion:1, config, enemies:enemies.slice(0,count),
    character:copy(character), target:0, round:0,
    roundsLost:0, consecutiveLost:0, lastRoundWon:false, pending:null, events:[], status:'active', destination:null,
    nextFightPenalty:character.nextFightPenalty};
  if (personalCombatStats) fight.personalCombatStats = personalCombatStats;
  if (repeatRoll !== undefined) fight.events.push({kind:'encounterRoll', total:repeatRoll});
  if (combatRules?.formReversion) {
    config.formReversion = {
      ...combatRules.formReversion,
      ...config.formReversion,
    };
    config.reversionWeapon = copy(combatRules.reversionWeapon);
    const form = config.formReversion;
    if (form.thresholds[character.profile] !== undefined && character.reserveStamina > 0) {
      fight.reserveForm = {
        profile:form.profile,
        skill:integer(character.reserveSkill, 0, integer(character.reserveSkillInitial, 1)),
        skillInitial:character.reserveSkillInitial,
        stamina:integer(character.reserveStamina, 1, integer(character.reserveStaminaInitial, 1)),
        staminaInitial:character.reserveStaminaInitial,
      };
    }
  }
  if (combatRules?.profileIncomingDamageReduction) {
    config.profileIncomingDamageReduction ??= combatRules.profileIncomingDamageReduction;
  }
  if (config.surviveRoundsByDie) {
    const total = die(roll);
    config.surviveRounds = total + config.surviveRoundsByDie.bonus;
    fight.events.push({kind:'encounterRoll', total});
  }
  if (config.initialRoundMark) fight.roundMarks = {[config.initialRoundMark]:0};
  const roundAlly = combatRules?.roundAlly;
  if (roundAlly && !config.excludeRoundAlly && character.items[roundAlly.item] && character.allyStamina > 0) {
    if (fight.enemies.length === 2) {
      const opponent = fight.enemies.pop();
      fight.events.push({kind:'allyHandlesOpponent', ally:roundAlly.name, enemy:opponent.name});
    } else if (fight.enemies.length === 1) {
      config.roundAlly = copy(roundAlly);
    }
  }
  if (config.entryOpponentRoll && applyEntry && fight.enemies.length === 1) {
    const enemy = fight.enemies[0];
    const { staminaBonus, skillOnSix = 0 } = config.entryOpponentRoll;
    const rolled = die(roll);
    enemy.initialStamina = enemy.stamina = integer(staminaBonus, 0, 9994) + rolled;
    if (rolled === 6) enemy.skill = integer(enemy.skill + skillOnSix);
    fight.events.push({kind:'encounterRoll', total:rolled});
  }
  if (config.countCombat?.startingDieBonus !== undefined && applyEntry && fight.enemies.length === 1) {
    const enemy = fight.enemies[0];
    const rolled = die(roll);
    enemy.initialStamina = enemy.stamina = config.countCombat.startingDieBonus + rolled;
    fight.events.push({kind:'encounterRoll', total:rolled});
  }
  if (!fight.enemies.length || config.bypassProfiles?.includes(character.profile)) {
    finish(fight, 'bypassed', config.win);
    return fight;
  }
  if (config.openingActions?.length) {
    fight.openingActionsUsed = [];
    fight.engagedOpponents = [];
  }
  if (config.presenceStaminaDivisor) {
    const enemy = fight.enemies[0];
    enemy.stamina += Math.floor(integer(character.presence, 0, 12) / config.presenceStaminaDivisor);
    enemy.initialStamina = enemy.stamina;
  }
  if (applyEntry && config.bloodStaminaDivisor) {
    const enemy = fight.enemies[0];
    enemy.stamina = Math.max(0, Math.min(10000, enemy.stamina -
      Math.ceil(integer(character.bloodPoints, -10000) / config.bloodStaminaDivisor)));
    enemy.initialStamina = Math.max(1, enemy.stamina);
  }
  if (applyEntry && config.entryWeaponFaith && config.entryWeaponFaith.weapon === config.weaponProfile?.key) {
    const {minimum, higher, penalty, higherPenalty} = config.entryWeaponFaith;
    const faith = integer(character.faith, 0), enemy = fight.enemies[0];
    enemy.skill = Math.max(0, enemy.skill - (faith >= higher ? higherPenalty : faith >= minimum ? penalty : 0));
  }
  if (applyEntry && config.entryLuckItems?.length) {
    const n = Math.min(config.entryLuckItems.filter(item => character.items[item]).length,
      fight.character.luckInitial - fight.character.luck);
    fight.character.luck += n;
    if (n) fight.events.push({kind:'luckRecovery', n});
  }
  if (config.bow) fight.bow = {shots:0, stringBroken:false};
  if (config.roundAllyDrain) integer(fight.character.allyStamina);
  if (config.duel) {
    if (config.duel.resolution) fight.priorDuelAllyStamina = character.allyStamina ?? null;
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
  if (!config.defenceOnlyRounds && !config.nonWoundingRounds && !config.unwoundable) {
    config.companionAttack ??= combatRules?.companionAttack;
  }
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
  const protection = config.incomingDamageWithoutItem;
  if (protection?.consumeOnStart && fight.character.items[protection.key]) {
    fight.character.items[protection.key] = false;
    delete config.incomingDamageWithoutItem;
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
  if (applyEntry && config.openingOpponentRemoval) {
    const {item, withItem, byDie, canRemoveAll} = config.openingOpponentRemoval;
    const removed = Math.min(fight.enemies.length - (canRemoveAll ? 0 : 1),
      (character.items[item] ? withItem : 0) + byDie[die(roll) - 1]);
    fight.enemies = fight.enemies.slice(removed);
    fight.events.push({kind:'removedOpponents', n:removed});
    if (!fight.enemies.length) {
      finish(fight, 'bypassed', config.win);
      return fight;
    }
  }
  if (applyEntry && config.entry) {
    const provisions = config.entry.provisions ?? 0;
    if (provisions > fight.character.provisions) throw new RangeError('No provisions');
    fight.character.provisions -= provisions;
    const previousSkill = fight.character.skill;
    const previousLuck = fight.character.luck;
    const dice = typeof config.entry.dice === 'boolean' ? Number(config.entry.dice) : integer(config.entry.dice ?? 0, 0, 2);
    const rawDamage = dice === 2 ? rollDice(roll) : dice === 1 ? die(roll) : 0;
    const naturalSixSkillLoss = dice === 1 && rawDamage === 6 ? config.entry.skillLossOnSix ?? 0 : 0;
    const grouped = config.entry.hitsPerDie;
    const variableDamage = grouped ? Math.floor(rawDamage / grouped.divisor) * grouped.damage : rawDamage;
    const reduction = config.entry.staminaReduction;
    const protectedDamage = reduction && fight.character.items[reduction.item] ? reduction.amount : 0;
    const damage = Math.max(0, (config.entry.stamina ?? 0) + variableDamage - protectedDamage);
    fight.character.stamina = Math.max(0, fight.character.stamina - damage);
    fight.character.luck = Math.max(0, Math.min(fight.character.luckInitial, previousLuck - (config.entry.luck ?? 0)));
    fight.character.skill = Math.max(0, Math.min(fight.character.skillInitial,
      fight.character.skill + (config.entry.skillChange ?? 0) - naturalSixSkillLoss));
    fight.events.push({kind:'entry', damage, luck:previousLuck-fight.character.luck,skillChange:fight.character.skill-previousSkill});
    if (config.entry.willChange) changeWill(fight, config.entry.willChange);
    if (config.entry.poisonDamage) applyPoison(fight, config.entry.poisonDamage, config.entry.protectionItem);
    if (config.entry.poisonPoints) addPoisonPoints(fight, config.entry.poisonPoints);
  }
  if (applyEntry && config.entryEnemyStaminaGain) {
    const enemy = fight.enemies[fight.target];
    const n = Math.min(integer(config.entryEnemyStaminaGain, 1), 10000 - enemy.stamina);
    enemy.stamina += n;
    enemy.initialStamina = enemy.stamina;
    if (n) fight.events.push({kind:'enemyStaminaRecovered',target:enemy.displayName || enemy.name,n});
  }
  if (applyEntry && config.entryEffect) applyEncounterEffect(fight, fight.target, config.entryEffect);
  if (applyEntry && config.entryEffectsByDie) {
    const total = die(roll);
    fight.events.push({kind:'encounterRoll', total});
    applyEncounterEffect(fight, fight.target, config.entryEffectsByDie[total - 1]);
  }
  if (applyEntry && config.entryCheck && fight.character.stamina) {
    const check = config.entryCheck;
    const passed = rollEncounterCheck(fight, check, roll);
    applyEncounterEffect(fight, fight.target, passed ? check.pass : check.fail);
    if (passed && check.bypass) {
      finish(fight, 'bypassed', config.win);
      return fight;
    }
    if (!passed) {
      if (check.failStatus === 'loss') {
        fight.character.stamina = 0;
        finish(fight, 'loss', config.loss ?? null);
        return fight;
      }
      config.attackModifier = (config.attackModifier ?? 0) + (check.failAttackModifier ?? 0);
      config.firstRoundModifier = (config.firstRoundModifier ?? 0) + (check.failFirstRoundModifier ?? 0);
      if (check.failDefenceOnlyRounds) config.defenceOnlyRounds = check.failDefenceOnlyRounds;
      if (check.failOpeningPenalty) {
        config.openingModifier = (config.openingModifier ?? 0) + check.failOpeningPenalty.modifier;
        config.openingRounds = check.failOpeningPenalty.rounds;
      }
    }
  }
  if (config.fightInfection && fight.character.stamina) addInfection(fight, config.fightInfection);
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
  if (config.winByStaminaFraction) fight.startingStamina = fight.character.stamina;
  settle(fight);
  if (fight.status === 'active' && config.freeOpeningAttackItem && fight.character.items[config.freeOpeningAttackItem]) {
    fight.pending = {...woundFor(fight, 'outgoing', fight.target, roll), freeOpeningAttack:true};
  }
  return fight;
}
function eligibleFightOpponents(fight, round) {
  const alone = fight.config.advanceWhenAlone && fight.enemies.filter(opponent => opponent.stamina).length === 1;
  const waveSize = fight.config.opponentWaveSize;
  const firstAlive = waveSize ? fight.enemies.findIndex(opponent => opponent.stamina) : -1;
  const waveEnd = firstAlive >= 0 ? (Math.floor(firstAlive / waveSize) + 1) * waveSize : Infinity;
  return fight.enemies.flatMap((enemy, index) => {
    const requiredMark = fight.config.opponentEntryMarks?.[index];
    if (requiredMark && !(fight.roundMarks?.[requiredMark] < round)) return [];
    return enemy.stamina && index < waveEnd &&
      (alone || round >= (fight.config.opponentEntryRounds?.[index] ?? 1)) ? [index] : [];
  });
}
export function fightReserveChoices(fight, round = fight.round + 1) {
  if (!fight.config.selectableReserve) return [];
  const available = eligibleFightOpponents(fight, round);
  return available.length > 2 ? available : [];
}
export function activeFightOpponents(fight, round = fight.round + 1) {
  const reserves = fightReserveChoices(fight, round);
  const reserve = reserves.includes(fight.reserve) ? fight.reserve : reserves.at(-1);
  return eligibleFightOpponents(fight, round).filter(index => index !== reserve)
    .slice(0, fight.config.activeOpponents ?? fight.enemies.length);
}
export function selectFightReserve(previous, reserve) {
  requireFight(previous);
  if (previous.pending || previous.roundSequence?.length || !fightReserveChoices(previous).includes(reserve)) {
    throw new RangeError('Cannot change opponents during this attack');
  }
  const fight = copy(previous);
  fight.reserve = reserve;
  if (fight.target === reserve) [fight.target] = activeFightOpponents(fight);
  fight.events = [];
  return fight;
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
  const livingOpponent = config.attackModifierWhileOpponentAlive;
  if (livingOpponent && fight.enemies[livingOpponent.index]?.stamina > 0) {
    modifier += livingOpponent.modifier;
  }
  modifier += fight.roundTacticModifier ?? 0;
  modifier += fight.enemyRollAttackModifier ?? 0;
  const penalty = fight.roundAttackPenalty;
  if (penalty && round >= penalty.round && round <= (penalty.throughRound ?? penalty.round)) {
    modifier += penalty.modifier;
  }
  if (round === 1) modifier += config.firstRoundModifier ?? 0;
  const untilWins = config.attackModifierUntilWins;
  if (untilWins && (fight.totalRoundWins ?? 0) < untilWins.wins) modifier += untilWins.modifier;
  if (round <= (config.openingRounds ?? 0)) modifier += config.openingModifier ?? 0;
  if (config.lateAttackModifier && round >= config.lateAttackModifier.firstRound) modifier += config.lateAttackModifier.modifier;
  if (config.recurringAttackModifier) {
    const { every, modifier: step } = config.recurringAttackModifier;
    modifier += Math.floor((round - 1) / every) * step;
  }
  if (fight.roundsLost >= (config.afterEnemyHits?.hits ?? Infinity)) modifier += config.afterEnemyHits.attackModifier ?? 0;
  // Weapon alternatives never stack. Encounter-specific weapon rules replace
  // the selected weapon's normal modifier rather than counting it twice.
  const selected = items.filter(item => character.items[item.key] && (!item.onlySection || item.onlySection === config.section)
    && !(config.weaponsDisabled && item.slot === 'weapon') &&
    !(config.alternateCombatant && item.slot !== 'weapon'));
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
    if (fight.enemies[fight.target]?.dragonkind) modifier += profile.dragonkindAttackBonus ?? 0;
  }
  for (const rule of config.itemModifiers ?? []) {
    const applies = rule.unlessAnyItems
      ? !rule.unlessAnyItems.some(key => character.items[key])
      : rule.unlessItem ? !character.items[rule.key] : character.items[rule.key];
    if (applies) modifier += rule.openingRounds && round <= rule.openingRounds ? rule.opening : rule.modifier;
  }
  return modifier;
}
function combatHazard(fight, timing, roll, spendLuck = false) {
  const hazard = fight.config.roundHazard;
  const afterHits = fight.config.afterEnemyHits;
  let damage = timing === 'start' && fight.round > fight.bleeding?.startedRound ? fight.bleeding.damage : 0;
  const profileBleeding = fight.profileBleeding;
  if (timing === 'start' && fight.round > profileBleeding?.startedRound) damage += profileBleeding.damage;
  if (hazard?.timing === timing && fight.round >= (hazard.firstRound ?? 1) &&
      fight.round <= (hazard.lastRound ?? Infinity) &&
      (hazard.whileOpponentAlive === undefined || fight.enemies[hazard.whileOpponentAlive]?.stamina > 0) &&
      fight.round % (hazard.every ?? 1) === 0 &&
      (!hazard.afterNonlethalWin || fight.lastRoundWon && fight.enemies.some(enemy => enemy.stamina))) {
    let result = hazard.rollAtLeast || hazard.rollAtMost || hazard.evenOnly ? die(roll) : 1;
    if (hazard.bonusItem && fight.character.items[hazard.bonusItem.key]) result += hazard.bonusItem.modifier;
    if (spendLuck && hazard.luckBonus && fight.character.luck) {
      fight.character.luck--;
      result += hazard.luckBonus;
    }
    if (result >= (hazard.rollAtLeast ?? 1) && result <= (hazard.rollAtMost ?? 6) &&
        (!hazard.evenOnly || result % 2 === 0)) damage += hazard.damage;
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
  if (fight.config.consecutiveLoss?.byRound) {
    const requiredHits = fight.config.consecutiveLoss.hitsPerRound;
    const lostComparison = requiredHits
      ? fight.roundWoundedBy?.length >= requiredHits
      : fight.roundsLost > fight.lossesBeforeRound;
    fight.consecutiveRoundsLost = lostComparison ? (fight.consecutiveRoundsLost ?? 0) + 1 : 0;
    delete fight.roundWoundedBy;
  }
  const willDrain = fight.config.roundWillDrain;
  if (willDrain && fight.round % willDrain.every === 0) changeWill(fight, -willDrain.amount);
  combatHazard(fight, 'end', roll);
  const reserveAttack = fight.roundReserveAttack;
  delete fight.roundReserveAttack;
  if (reserveAttack && fight.character.stamina) {
    const enemy = fight.enemies[reserveAttack.index];
    const enemyAttack = enemy.skill + rollDice(roll) + enemyAttackModifier(fight, enemy);
    const {playerAttack, damage} = reserveAttack;
    fight.events.push({kind:'attack', enemy:enemy.displayName || enemy.name, playerAttack, enemyAttack});
    if (enemyAttack > playerAttack) {
      applyEncounterEffect(fight, reserveAttack.index, {damage});
    }
  }
  if (fight.config.bystanderDrain) {
    const others = fight.enemies.filter((enemy, index) => enemy.stamina && index !== fight.roundPrimaryTarget);
    const damage = Math.min(fight.character.stamina, others.length * fight.config.bystanderDrain);
    if (damage) {
      fight.character.stamina -= damage;
      fight.events.push({kind:'extraDamage', damage});
    }
  }
  const allyDrain = fight.config.roundAllyDrain;
  if (allyDrain && fight.character.stamina) {
    const damage = Math.min(fight.character.allyStamina, integer(allyDrain.damage, 1));
    fight.character.allyStamina -= damage;
    if (damage) fight.events.push({kind:'damage', target:allyDrain.name, damage});
    if (!fight.character.allyStamina) {
      finish(fight, 'routed', allyDrain.destination);
      return;
    }
  }
  const recovery = fight.config.enemyRoundRecovery;
  for (const enemy of fight.enemies) {
    if (recovery && enemy.stamina && fight.character.stamina) {
      const n = Math.min(integer(recovery, 1), 10000 - enemy.stamina);
      enemy.stamina += n;
      enemy.initialStamina = Math.max(enemy.initialStamina, enemy.stamina);
      if (n) fight.events.push({kind:'enemyStaminaRecovered', target:enemy.displayName || enemy.name, n});
    }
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
  const winCheck = fight.config.winCheck;
  if (winCheck && fight.character.stamina && fight.enemies.every(enemy => !enemy.stamina)) {
    const passed = rollEncounterCheck(fight, winCheck, roll);
    applyEncounterEffect(fight, fight.target, passed ? winCheck.pass : winCheck.fail);
    finish(fight, fight.character.stamina ? 'win' : 'loss',
      fight.character.stamina ? passed ? winCheck.passed : winCheck.failed : fight.config.loss ?? null);
    return;
  }
  const winPoison = fight.config.winPoison;
  if (winPoison && fight.character.stamina && fight.ordinaryHit &&
      fight.enemies.every(enemy => !enemy.stamina)) {
    const total = rollDice(roll) + die(roll);
    fight.events.push({kind:'encounterRoll', total});
    if (total >= fight.character.stamina) applyPoison(fight, die(roll) + winPoison.damageBonus);
  }
  if (fight.bleedingDeadlineRound === fight.round &&
      fight.enemies.some(enemy => enemy.stamina > (fight.config.stopAtEnemyStamina ?? 0))) {
    fight.character.stamina = 0;
  }
  if (fight.alternateAttackDeadline === fight.round && fight.character.stamina &&
      fight.enemies.some(enemy => enemy.stamina)) {
    finish(fight, 'routed', fight.config.alternateAttack.onTimeout);
    return;
  }
  const winRoll = fight.config.winRoll;
  if (winRoll && (!winRoll.requiresWound || fight.tookWound) && fight.character.stamina
      && fight.enemies.every(enemy => !enemy.stamina)) {
    const total = die(roll);
    fight.events.push({kind:'encounterRoll', total});
    finish(fight, 'win', total <= winRoll.rollAtMost ? winRoll.passed : winRoll.failed);
    return;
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
export function canTestCombatLuck(character) {
  return Boolean(character?.luck || character?.sureLuckUses);
}
function rollCombatLuck(fight, roll, {modifier=0, spend=true} = {}) {
  if (fight.character.sureLuckUses > 0) {
    if (spend) fight.character.sureLuckUses--;
    fight.events.push({kind:'sureLuck', remaining:fight.character.sureLuckUses});
    return true;
  }
  const total = rollDice(roll) + modifier, lucky = total <= fight.character.luck;
  if (spend) fight.character.luck = Math.max(0,fight.character.luck-1);
  fight.events.push({kind:'luck',total,lucky});
  return lucky;
}

function stopOnRoundStart(fight, roll) {
  const hazard = fight.config.openingRoundEffect;
  const firstHazardRound = hazard?.firstRound ?? 1;
  if (hazard && (!hazard.requiredItem || fight.character.items[hazard.requiredItem]) &&
      fight.round >= firstHazardRound && fight.round <= (hazard.lastRound ?? Infinity) &&
      (fight.round - firstHazardRound) % (hazard.interval ?? 1) === 0) {
    let effect = hazard.effect;
    if (!effect) {
      const total = (hazard.skill === undefined ? die(roll) : rollDice(roll)) +
        (hazard.profileModifiers?.[fight.character.profile] ?? 0);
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
  if (check.stat === 'luck' && fight.character.sureLuckUses > 0) return rollCombatLuck(fight, roll);
  const enemy = fight.enemies[fight.target];
  const score = check.stat === 'enemySkill' ? enemy.skill : fight.character[check.stat];
  const rolled = check.stat === 'honour' ? die(roll) + score
    : check.dice === 1 ? die(roll) : rollDice(roll) + (check.dice === 3 ? die(roll) : 0);
  const total = rolled + (check.modifier ?? 0);
  const passed = check.stat === 'honour' ? total >= check.minimum
    : check.parity ? (total % 2 === 0) === (check.parity === 'even')
    : check.atLeastStat ? total >= score : total <= score;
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

function changeWill(fight, delta) {
  const before = integer(fight.character.will, 1);
  fight.character.will = Math.max(1, Math.min(10000, before + delta));
  const change = fight.character.will - before;
  if (change) fight.events.push({kind:change > 0 ? 'willGain' : 'willLoss', n:Math.abs(change)});
}

function applyEncounterEffect(fight, index, effect) {
  if (!effect) return;
  const enemy = fight.enemies[index], character = fight.character;
  const name = enemy.displayName || enemy.name;
  if (effect.enemySkill) {
    enemy.skill = Math.max(0, enemy.skill + effect.enemySkill);
    fight.events.push({kind:effect.enemySkill < 0 ? 'enemySkillChanged' : 'enemySkillGain',target:name,n:enemy.skill});
  }
  if (effect.enemyHeal) {
    const maximum = effect.extendEnemyStamina ? 10000 : enemy.initialStamina;
    const recovered = Math.min(effect.enemyHeal, maximum - enemy.stamina);
    enemy.stamina += recovered;
    enemy.initialStamina = Math.max(enemy.initialStamina, enemy.stamina);
    if (recovered) fight.events.push({kind:'enemyStaminaRecovered',target:name,n:recovered});
  }
  if (effect.luckLoss && character.luck) {
    const n = Math.min(effect.luckLoss, character.luck);
    character.luck -= n;
    fight.events.push({kind:'luckLoss',n});
  }
  if (effect.skillLoss && character.skill) {
    const n = Math.min(effect.skillLoss, character.skill);
    character.skill -= n;
    fight.events.push({kind:'skillLoss', n});
  }
  if (effect.attackModifier) {
    fight.config.attackModifier = (fight.config.attackModifier ?? 0) + effect.attackModifier;
  }
  if (effect.nextRoundAttackModifier) {
    fight.nextRoundPenalty = {round:fight.round + 1, modifier:effect.nextRoundAttackModifier};
  }
  if (effect.nextRoundUndefended) {
    fight.nextAutomaticRound = {round:fight.round + 1, useIncomingEffects:true};
  }
  if (effect.restoreLuck) {
    const n = Math.min(effect.restoreLuck, character.luckInitial - character.luck);
    character.luck += n;
    if (n) fight.events.push({kind:'luckRecovery', n});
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
  if (effect.heal) {
    const recovered = effect.extendStamina ? effect.heal :
      Math.min(effect.heal, character.staminaInitial - character.stamina);
    character.stamina += recovered;
    character.staminaInitial = Math.max(character.staminaInitial, character.stamina);
    if (recovered) fight.events.push({kind:'healed',n:recovered});
  }
  for (const [stat, loss] of Object.entries(effect.initialStatLoss ?? {})) {
    if (!['skill','stamina','luck'].includes(stat)) throw new RangeError('Invalid stat drain');
    const initial = stat + 'Initial';
    character[initial] = Math.max(1, character[initial] - integer(loss, 1));
    const amount = Math.min(character[stat], loss);
    character[stat] = Math.min(character[stat] - amount, character[initial]);
    if (amount) fight.events.push(stat === 'stamina' ? {kind:'extraDamage',damage:amount} : {kind:stat+'Loss',n:amount});
  }
  if (effect.poison) applyPoison(fight, effect.poison.damage, effect.poison.protectionItem);
  if (effect.infection) addInfection(fight, effect.infection);
}

function applyIncomingRoundEffect(fight, index, roll) {
  const doublesDestination = fight.config.incomingDoublesDestination;
  if (doublesDestination !== undefined) {
    const first = die(roll), second = die(roll);
    fight.events.push({kind:'encounterRoll', total:first + second});
    if (first === second) {
      finish(fight, 'routed', doublesDestination);
      return true;
    }
  }
  const table = fight.config.opponentIncomingRoundEffects?.[index] ?? fight.config.incomingRoundEffects;
  const rounds = fight.config.incomingEffectsByRound;
  if (!table && !rounds) return false;
  let total = table ? die(roll) : fight.round;
  let effect = table ? table[total - 1] : rounds[Math.min(total, rounds.length) - 1];
  if (table) fight.events.push({kind:'encounterRoll', total});
  while (table && effect?.onceMark && Object.hasOwn(fight.roundMarks ?? {}, effect.onceMark)) {
    total = die(roll);
    effect = table[total - 1];
    fight.events.push({kind:'encounterRoll', total});
  }
  const reroll = effect?.rerollUnlessRoundMark;
  if (reroll && (fight.roundMarks?.[reroll] ?? -Infinity) < fight.round - 1) {
    const result = die(roll);
    effect = table[result - 1];
    fight.events.push({kind:'encounterRoll', total:result});
  }
  if (effect?.skillCheck) {
    const {pass, fail} = effect.skillCheck;
    effect = rollEncounterCheck(fight, {stat:'skill'}, roll) ? pass : fail;
  }
  if (effect?.destination !== undefined) {
    finish(fight, 'routed', effect.destination);
    return true;
  }
  if (effect?.roundMark) (fight.roundMarks ??= {})[effect.roundMark] = fight.round;
  if (effect?.onceMark) (fight.roundMarks ??= {})[effect.onceMark] = fight.round;
  if (effect?.interlude) fight.events.push({kind:'combatInterlude', destination:effect.interlude});
  if (effect?.damageDie) {
    const damage = die(roll);
    fight.events.push({kind:'encounterRoll', total:damage});
    effect = {...effect, damage};
  }
  if (effect?.wound !== undefined || effect?.rolledWound) fight.pending = {
    direction:'incoming', enemy:index, damage:effect.rolledWound ? die(roll) : effect.wound,
    ...(effect.afterWound && {afterWound:effect.afterWound}),
    ...(effect.nextAttackPenalty && {nextAttackPenalty:effect.nextAttackPenalty}),
    ...(effect.avoidWithLuck && {avoidWithLuck:true}),
    ...(effect.trackWound && {trackWound:true}),
  };
  else if (effect?.disarmSkillLoss && fight.disarmedByOpponent) {
    fight.pending = {direction:'incoming', enemy:index, damage:fight.config.incomingDamage ?? 2};
  } else {
    if (effect?.disarmSkillLoss) {
      fight.disarmedByOpponent = true;
      const n = Math.min(fight.character.skill, effect.disarmSkillLoss);
      fight.character.skill -= n;
      fight.temporaryWoundSkillLoss = (fight.temporaryWoundSkillLoss ?? 0) + n;
      if (fight.config.weaponProfile) fight.config.weaponProfile = {key:'none',woundDamage:2};
      if (n) fight.events.push({kind:'skillLoss', n});
    }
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

function opponentHitState(fight, index) {
  return ((fight.opponentHitStates ??= {})[index] ??= {total:0, streak:0});
}

function applyOpponentHoldDamage(fight, index, state, rule) {
  applyEncounterEffect(fight, index, {damage:state.holdDamage});
  state.holdDamage += rule.holdDamageStep ?? 0;
}

function continueOpponentHold(fight, index, direction) {
  const rule = fight.config.hitResponses?.[index];
  if (!rule || direction === 'incoming') return;
  const state = opponentHitState(fight, index);
  state.streak = 0;
  if (direction === 'outgoing') delete state.holdDamage;
  else if (state.holdDamage) applyOpponentHoldDamage(fight, index, state, rule);
}

function applyOpponentHitResponse(fight, index, roll, wounded) {
  const rule = fight.config.hitResponses?.[index];
  if (!rule || !fight.character.stamina) return;
  const state = opponentHitState(fight, index);
  state.total++;
  state.streak++;
  if (state.total === 1) applyEncounterEffect(fight, index, rule.firstHitEffect);
  applyEncounterEffect(fight, index, rule.eachHitEffect);
  if (rule.woundEffect && wounded) {
    state.wounds = (state.wounds ?? 0) + 1;
    if (state.wounds % (rule.woundEffect.every ?? 1) === 0) {
      applyEncounterEffect(fight, index, rule.woundEffect);
    }
  }
  if (rule.skillLossAt === state.total) {
    const n = Math.min(fight.character.skill, rule.skillLoss);
    fight.character.skill -= n;
    fight.events.push({kind:'skillLoss', n});
  }
  if (!state.holdDamage && rule.holdAfter === state.streak) {
    state.holdDamage = rule.holdInitialDamage ?? die(roll);
    if (rule.holdInterlude) fight.events.push({kind:'combatInterlude', destination:rule.holdInterlude});
  }
  if (state.holdDamage) applyOpponentHoldDamage(fight, index, state, rule);
  if (state.extraNextHit) {
    applyEncounterEffect(fight, index, {damage:rule.extraNextHit});
    state.extraNextHit = false;
    state.streak = 0;
  } else if (rule.extraNextHit && rule.streak === state.streak) state.extraNextHit = true;
  if (rule.freeHit && rule.streak === state.streak) {
    fight.nextAutomaticRound = {round:fight.round + 1, damage:rule.freeHit};
    state.streak = 0;
  }
  if (rule.rollAtLeast !== undefined && fight.character.stamina) {
    const total = die(roll);
    fight.events.push({kind:'encounterRoll', total});
    if (total >= rule.rollAtLeast) {
      if (rule.spellbound) fight.nextAutomaticRound = {round:fight.round + 1, damage:2, wound:true};
      if (rule.destination) finish(fight, 'loss', rule.destination);
    }
  }
}

function applyRolledHitEffects(fight, index, { dice = 1, dieEffects }, roll) {
  for (let count = 0; count < dice; count++) {
    const total = die(roll);
    fight.events.push({kind:'encounterRoll', total});
    applyEncounterEffect(fight, index, dieEffects[total - 1]);
  }
}

function encounterWoundDamage(fight, direction, damage, lucky) {
  if (direction === 'outgoing' && lucky === true && fight.config.luckyOutgoingDamage !== undefined) {
    return fight.config.luckyOutgoingDamage;
  }
  if (direction === 'outgoing' && lucky === false && fight.config.unluckyOutgoingDamage !== undefined) {
    return fight.config.unluckyOutgoingDamage;
  }
  const wound = damageWithLuck(direction, damage, lucky);
  const defense = direction === 'incoming' ? fight.config.incomingDamageReduction ?? 0 : 0;
  const {armourItem, armourRequirement} = fight.config;
  if (direction !== 'incoming' || !armourItem || !fight.character.items[armourItem] ||
      armourRequirement && !fight.character.items[armourRequirement]) return Math.max(0, wound - defense);
  return Math.max(0, wound - 1 - defense);
}

export function characterAfterFight(fight) {
  const {character,config,personalCombatStats} = fight;
  if (!personalCombatStats) return copy(character);
  const {skillField,staminaField} = config.alternateCombatant;
  return {...copy(character),...personalCombatStats,[skillField]:character.skill,[staminaField]:character.stamina};
}

function woundFor(fight, direction, targetIndex, roll, enemyAttack) {
  const enemy = fight.enemies[targetIndex], profile = fight.config.weaponProfile;
  const guard = fight.config.weaponGuard;
  if (direction === 'incoming' && fight.round % 2 === 1 && fight.character.items[fight.config.oddRoundGuardItem]) {
    fight.events.push({kind:'guardedHit', enemy:enemy.displayName || enemy.name});
    return {direction, enemy:targetIndex, damage:0, immune:true, guarded:true};
  }
  if (direction === 'incoming' && guard && fight.character.items[guard.item] &&
      enemy.weaponAttack && !fight.guardedOpponents?.includes(targetIndex)) {
    (fight.guardedOpponents ??= []).push(targetIndex);
    fight.events.push({kind:'guardedHit', enemy:enemy.displayName || enemy.name});
    return {direction, enemy:targetIndex, damage:0, immune:true, guarded:true};
  }
  let damage = direction === 'outgoing' ? fight.config.outgoingDamage ?? 2 : integer(fight.config.incomingDamage ?? 2, 1);
  if (direction === 'incoming') {
    damage = fight.config.opponentOpeningDamage?.[targetIndex]?.[fight.round - 1]
      ?? fight.config.openingIncomingDamage?.[fight.round - 1]
      ?? fight.config.opponentIncomingDamage?.[targetIndex]
      ?? fight.config.incomingDamageByProfile?.[fight.character.profile]
      ?? fight.config.incomingDamageByWeapon?.[profile?.key ?? 'none'] ?? damage;
    const consecutive = fight.config.incomingDamageOnStreak;
    if (consecutive && fight.consecutiveLost === consecutive.count) damage = consecutive.damage;
    const strongHit = fight.config.enemyAttackWound;
    if (strongHit && (strongHit.exact === undefined ? enemyAttack >= strongHit.minimum : enemyAttack === strongHit.exact)) {
      damage = strongHit.damage;
    }
    const unprotected = fight.config.incomingDamageWithoutItem;
    if (unprotected && !fight.character.items[unprotected.key]) damage = unprotected.damage;
  }
  const charge = fight.config.incomingCharge;
  const charged = direction === 'incoming' && charge && !fight.incomingChargeSpent && fight.round <= charge.lastRound;
  if (charged) damage = charge.damage;
  if (direction === 'outgoing' && profile) {
    damage = enemy.stone ? profile.stoneDamage ?? profile.woundDamage : enemy.demon ? profile.demonDamage ?? profile.woundDamage : profile.woundDamage;
    if (enemy.wereCreature && profile.wereDamage !== undefined) damage = profile.wereDamage;
    if (enemy.undead && profile.undeadDamage !== undefined) damage = profile.undeadDamage;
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
  if (direction === 'outgoing' && fight.config.outgoingDamageWithoutMagic !== undefined && !profile?.magical) {
    damage = fight.config.outgoingDamageWithoutMagic;
  }
  if (direction === 'outgoing' && profile?.blade && !profile.magical &&
      fight.config.outgoingDamageForMundaneBlade !== undefined) {
    damage = fight.config.outgoingDamageForMundaneBlade;
  }
  if (direction === 'outgoing' && enemy.dragonkind) damage += profile?.dragonkindDamageBonus ?? 0;
  if (direction === 'outgoing' && fight.config.outgoingDamageModifier) {
    damage = Math.max(0, damage + fight.config.outgoingDamageModifier);
  }
  const immune = direction === 'outgoing' && enemy.requiresMagic && !profile?.magical;
  const variance = fight.config.woundVariance?.[direction];
  let skillLoss, nextAttackPenalty, criticalWound, poisonDamage;
  if (direction === 'incoming') {
    skillLoss = fight.config.openingIncomingSkillLoss?.[fight.round - 1];
    const fangPhase = fight.config.fangPhase;
    if (fangPhase && enemy.stamina <= fangPhase.threshold) {
      const face = die(roll);
      if (face === 5) damage = fangPhase.damageOnFive;
      if (face === 6 && fight.bleedingDeadlineRound === undefined) {
        fight.bleedingDeadlineRound = fight.round + fangPhase.bleedingRounds;
        fight.events.push({kind:'bleedingDeadline', rounds:fangPhase.bleedingRounds});
      }
    } else if (fight.config.incomingDamageByDie) {
      const index = die(roll) - 1;
      damage = fight.config.incomingDamageByDie[index];
      skillLoss = fight.config.incomingSkillLossByDie?.[index] ?? skillLoss;
      nextAttackPenalty = fight.config.incomingAttackPenaltyByDie?.[index];
      criticalWound = index + 1 === fight.config.incomingShockRoll;
      poisonDamage = fight.config.incomingPoisonByDie?.[index];
    }
  }
  if (!immune && damage > 0 && variance && fight.round >= (variance.firstRound ?? 1) &&
      (!variance.exceptWeapon || profile?.key !== variance.exceptWeapon) &&
      !(variance.exceptMagicWeapon && profile?.magical) &&
      !fight.character.items[variance.exceptItem]) {
    const result = die(roll);
    if ((!variance.rollOdd || result % 2) &&
        result >= (variance.rollAtLeast ?? 1) && result <= (variance.rollAtMost ?? 6)) {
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
  const ally = fight.config.roundAlly;
  let allyWound = false;
  if (direction === 'incoming' && !immune && damage && ally && fight.character.allyStamina > 0) {
    const total = die(roll);
    allyWound = total >= 4;
    fight.events.push({kind:'encounterRoll', total});
  }
  return {direction, enemy:targetIndex, damage, immune:immune || damage === 0, ...(allyWound ? {allyWound:true} : {}),
    ...(skillLoss ? {skillLoss} : {}), ...(charged ? {charged:true} : {}),
    ...(nextAttackPenalty ? {nextAttackPenalty} : {}), ...(criticalWound ? {criticalWound:true} : {}),
    ...(poisonDamage ? {poisonDamage} : {})};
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
  const phase = fight.config.skillPenaltyAtEnemyStamina;
  const penalty = phase && fight.enemies[phase.opponent ?? 0]?.stamina <= phase.threshold ? phase.penalty : 0;
  return Math.max(0, fight.character.skill - (fight.config.skillPenalty ?? 0) - penalty);
}

function extraAttack(fight, items, roll) {
  const first = die(roll), second = die(roll);
  return {score:currentSkill(fight) + attackModifier(fight, items) + first + second, double:first === second};
}

function enemyAttackModifier(fight, enemy) {
  const opening = fight.config.openingEnemyModifier;
  const phase = fight.config.fangPhase;
  const fangModifier = phase && enemy.stamina <= phase.threshold ? phase.attackModifier : 0;
  const phaseModifier = fight.config.enemyAttackAtStamina;
  const staminaModifier = phaseModifier && enemy.stamina <= phaseModifier.threshold ? phaseModifier.modifier : 0;
  return (fight.config.enemiesAttackModifier ?? 0) + (opening && fight.round <= opening.rounds ? opening.modifier : 0) + fangModifier + staminaModifier;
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

function followEnemyDiceRoute(fight, opponent, dice) {
  const rule = fight.config.enemyDiceRoute;
  if (!rule || (rule.opponent !== undefined && rule.opponent !== opponent) || dice < rule.minimum) return false;
  fight.events.push({kind:'encounterRoll', total:dice});
  if (rule.loss) fight.character.stamina = 0;
  finish(fight, rule.loss ? 'loss' : 'routed', rule.destination);
  return true;
}

function highestAttackRound(fight, items, roll, spendHazardLuck) {
  fight.round++;
  if (fight.config.consecutiveLoss?.byRound) fight.lossesBeforeRound = fight.roundsLost;
  combatHazard(fight, 'start', roll, spendHazardLuck);
  if (!fight.character.stamina) { settle(fight); return fight; }
  if (stopOnRoundStart(fight, roll)) return fight;
  const opponents = activeFightOpponents(fight, fight.round);
  if (!opponents.length) { finishRound(fight, roll); return fight; }
  fight.roundPrimaryTarget = fight.target;
  const first = die(roll), second = die(roll);
  fight.roundPlayerDouble = first === second;
  const firstAttack = currentSkill(fight) + attackModifier(fight, items) + first + second;
  const bonusAttack = useExtraAttackRound(fight) ? extraAttack(fight, items, roll) : null;
  const playerAttack = Math.max(firstAttack, bonusAttack?.score ?? -Infinity);
  if (bonusAttack && bonusAttack.score > firstAttack) fight.roundPlayerDouble = bonusAttack.double;
  let bestAttack = playerAttack, bestEnemyAttack = -Infinity, winningOpponent = null, tied = false;
  let woundingAttack = playerAttack, woundingOpponent = null;
  for (const index of opponents) {
    const enemy = fight.enemies[index], enemyDice = rollDice(roll);
    if (followEnemyDiceRoute(fight, index, enemyDice)) return fight;
    const enemyAttack = enemy.skill + enemyDice + enemyAttackModifier(fight, enemy);
    fight.events.push({kind:'attack', enemy:enemy.displayName || enemy.name, playerAttack:firstAttack, enemyAttack});
    dispelWeaponGuard(fight, enemyAttack);
    bestEnemyAttack = Math.max(bestEnemyAttack, enemyAttack);
    if (enemyAttack > woundingAttack && fight.round > (fight.config.opponentNonWoundingRounds?.[index] ?? 0)) {
      woundingAttack = enemyAttack;
      woundingOpponent = index;
    }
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
  const tiedRound = tied && (winningOpponent === null || !fight.config.anyHigherEnemyWins);
  const direction = tiedRound ? null : winningOpponent === null ? 'outgoing' : woundingOpponent === null ? null : 'incoming';
  fight.lastRoundWon = direction === 'outgoing';
  fight.consecutiveLost = direction === 'incoming' ? fight.consecutiveLost + 1 : 0;
  if (direction === 'incoming') fight.roundsLost++;
  if (direction === 'incoming' && applyIncomingRoundEffect(fight, woundingOpponent, roll)) return fight;
  if (direction) {
    if (direction === 'outgoing' && bonusAttack && !fight.config.extraAttackBestOnly &&
        Math.min(firstAttack, bonusAttack.score) > bestEnemyAttack) {
      fight.repeatPlayerWound = bonusAttack.score > firstAttack ? first === second : bonusAttack.double;
    }
    fight.pending = woundFor(fight, direction, woundingOpponent ?? fight.target, roll, direction === 'incoming' ? woundingAttack : bestEnemyAttack);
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

function countCombatRound(fight, roll) {
  const rule = fight.config.countCombat;
  const enemy = fight.enemies[fight.target];
  fight.round++;
  if (fight.round > 1 && rule.damagePerSurvivorBeforeRound) {
    applyEncounterEffect(fight, fight.target, {damage: enemy.stamina * rule.damagePerSurvivorBeforeRound});
    settle(fight);
    if (fight.status !== 'active') return fight;
  }
  const total = rule.dice === 2 ? rollDice(roll) : die(roll);
  fight.events.push({kind: 'encounterRoll', total});
  applyEncounterEffect(fight, fight.target, {
    enemyDamage: total + (rule.addSkill ? currentSkill(fight) : 0),
  });
  if (enemy.stamina && rule.damageIfAnySurvive) {
    applyEncounterEffect(fight, fight.target, {damage: rule.damageIfAnySurvive});
  }
  if (enemy.stamina && fight.character.stamina && fight.round === rule.routeAfterRounds?.rounds) {
    finish(fight, 'routed', rule.routeAfterRounds.destination);
  } else {
    settle(fight);
  }
  return fight;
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
  if (fight.config.countCombat) return countCombatRound(fight, roll);
  if (fight.config.bow?.only) {
    finish(fight, 'routed', fight.bow.shots ? fight.config.bow.onExhausted : fight.config.bow.onSkip ?? fight.config.bow.onExhausted);
    return fight;
  }
  if (fight.allyDueling) {
    fight.round++;
    const ally = fight.config.duel;
    const enemy = fight.enemies[fight.target];
    allyAttack(fight, ally, enemy, enemy.skill + rollDice(roll), roll, true);
    if (ally.resolution && (!fight.character.allyStamina || !enemy.stamina)) {
      const won = !enemy.stamina;
      fight.allyDueling = false;
      if (won) applyEncounterEffect(fight, fight.target, {restoreLuck:ally.resolution.winLuck});
      finish(fight, 'routed', (won ? ally.resolution.win : ally.resolution.loss) ?? null);
    } else if (ally.observerDestination !== undefined && (!fight.character.allyStamina || !enemy.stamina)) {
      fight.allyDueling = false;
      finish(fight, 'routed', ally.observerDestination);
    } else if (!fight.character.allyStamina) {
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
    if (fight.config.consecutiveLoss?.byRound) fight.lossesBeforeRound = fight.roundsLost;
    if (fight.config.opponentRoundDeadline || fight.config.firstOpponentRoundPenalty) {
      const rounds = fight.opponentRounds ??= {};
      rounds[fight.target] = (rounds[fight.target] ?? 0) + 1;
    }
    fight.roundTacticModifier = alternateAttack ? fight.config.alternateAttack.modifier ?? 0 : 0;
    if (alternateAttack) {
      fight.alternateAttackUsed = true;
      const {attemptRounds} = fight.config.alternateAttack;
      if (attemptRounds) fight.alternateAttackDeadline ??= fight.round + attemptRounds - 1;
    }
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
      const {damage, wound, useIncomingEffects} = fight.nextAutomaticRound;
      delete fight.nextAutomaticRound;
      fight.roundsLost++;
      fight.consecutiveLost++;
      fight.lastRoundWon = false;
      fight.events.push({kind:'automaticRound', direction:'incoming'});
      if (useIncomingEffects && applyIncomingRoundEffect(fight, fight.target, roll)) return fight;
      if (wound) {
        fight.pending = {direction:'incoming', enemy:fight.target, damage, automatic:true};
        return fight;
      }
      applyEncounterEffect(fight, fight.target, {damage});
      finishRound(fight, roll);
      return fight;
    }
    if (fight.config.startLuckToContinue && !rollCombatLuck(fight,roll,{spend:false})) {
      finish(fight,'routed',fight.config.startLuckToContinue);return fight;
    }
    if (stopOnRoundStart(fight, roll)) return fight;
    if (fight.config.roundSkillCheck) {
      fight.failedRoundSkill = !rollEncounterCheck(fight, {stat:'skill'}, roll);
    }
    if (fight.config.simultaneous) {
      fight.roundSequence = activeFightOpponents(fight, fight.round);
      if (!fight.roundSequence.length) { finishRound(fight, roll); return fight; }
      if (!fight.roundSequence.includes(fight.target)) fight.target = fight.roundSequence[0];
    } else {
      fight.roundSequence = Array(integer(fight.config.attacksPerRound ?? 1, 1, 2)).fill(fight.target);
    }
    fight.roundPrimaryTarget = fight.target;
    if (fight.config.sharedPlayerAttack || fight.config.simultaneous && !fight.config.independentPlayerAttacks) {
      const first = die(roll), second = die(roll);
      fight.roundPlayerDouble = first === second;
      fight.roundPlayerAttack = currentSkill(fight) + attackModifier(fight, items) + first + second;
    } else fight.roundPlayerAttack = null;
  }
  const targetIndex = fight.roundSequence.shift(), enemy = fight.enemies[targetIndex];
  if (fight.engagedOpponents && !fight.engagedOpponents.includes(targetIndex)) {
    fight.engagedOpponents.push(targetIndex);
  }
  const enchantment = fight.config.weaponProfile?.chargedDamage;
  if (enchantment && !fight.usedEnchantment && fight.character.enchantmentFights > 0 && enemy[enchantment.targetFlag]) {
    fight.character.enchantmentFights--;
    fight.usedEnchantment = true;
  }
  const automatic = fight.failedRoundSkill ? 'incoming' : fight.round === 1 && fight.config.firstRoundOutcome;
  if (automatic) {
    const direction = automatic;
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
  if (followEnemyDiceRoute(fight, targetIndex, firstEnemyDie + secondEnemyDie)) return fight;
  const enemyAttack = (opposed?.diceOnly ? 0 : enemy.skill) + enemyDice + enemyAttackModifier(fight, enemy);
  const interlude = fight.config.enemyAttackEffect?.interludeOnExact;
  if (interlude && enemyAttack === interlude.score) {
    fight.events.push({kind:'combatInterlude', destination:interlude.destination});
    applyEncounterEffect(fight, targetIndex, {damage:interlude.stamina});
    addPoisonPoints(fight, interlude.poisonPoints);
    fight.roundSequence = [];
    finishRound(fight, roll);
    return fight;
  }
  const bite = fight.config.enemyAttackEffect?.bleedOnExact;
  if (bite && enemyAttack === bite.score) {
    const fatal = fight.bleeding || fight.character.items[bite.marksItem];
    fight.events.push({kind:'combatInterlude', destination:bite.destination});
    if (fatal) {
      fight.character.stamina = 0;
      finish(fight, 'loss', bite.destination);
    } else {
      if (bite.marksItem) fight.character.items[bite.marksItem] = true;
      fight.bleeding = {startedRound:fight.round, damage:bite.damage};
      fight.lastRoundWon = false;
      finishRound(fight, roll);
    }
    return fight;
  }
  applyEnemyAttackEffects(fight, enemyAttack, firstEnemyDie + secondEnemyDie);
  if (!opposed) dispelWeaponGuard(fight, enemyAttack);
  let playerAttack = fight.roundPlayerAttack;
  if (playerAttack === null) {
    const first = die(roll), second = die(roll);
    fight.roundPlayerDouble = first === second;
    if (fight.config.playerWinDiceTotal) fight.roundPlayerDiceTotal = first + second;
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
  if (fight.config.totalRoundWins || fight.config.attackModifierUntilWins || fight.config.escape?.afterConsecutiveWins) {
    fight.consecutiveWins = direction === 'outgoing' ? (fight.consecutiveWins ?? 0) + 1 : 0;
    if (direction === 'outgoing') fight.totalRoundWins = (fight.totalRoundWins ?? 0) + 1;
  }
  fight.consecutiveLost = direction === 'incoming' ? fight.consecutiveLost + 1 : 0;
  if (direction === 'incoming') {
    fight.roundsLost++;
    if (fight.config.enemySkillGainOnHit) {
      enemy.skill += fight.config.enemySkillGainOnHit;
      fight.events.push({kind:'enemySkillGain',target:enemy.displayName || enemy.name,n:enemy.skill});
    }
  }
  fight.events.push({kind:'attack', enemy:enemy.displayName || enemy.name, playerAttack:firstPlayerAttack, enemyAttack});
  const reserve = fight.config.reserveAttack;
  if (reserve && targetIndex === fight.roundPrimaryTarget && targetIndex < reserve.index &&
      fight.enemies[reserve.index]?.stamina && fight.round % reserve.every === 0) {
    fight.roundReserveAttack = {...reserve, playerAttack};
  }
  if (second) {
    fight.events.push({kind:'secondAttack', playerAttack:second.score, enemyAttack,
      enemy:enemy.displayName || enemy.name});
  }
  const attackEffect = fight.config.enemyAttackEffect;
  const winningInterlude = attackEffect?.winningInterlude;
  if (direction === 'incoming' && winningInterlude && enemyAttack >= winningInterlude.minimum) {
    fight.events.push({kind:'combatInterlude', destination:winningInterlude.destination});
    applyEncounterEffect(fight, targetIndex, winningInterlude);
    finishRound(fight, roll);
    return fight;
  }
  if (enemyAttack === attackEffect?.lethalOnExact &&
      (!attackEffect.lethalOnlyOnHit || direction === 'incoming')) {
    fight.character.stamina = 0;
    finish(fight, 'loss', fight.config.loss ?? null);
    return fight;
  }
  const knockout = fight.config.enemyAttackEffect?.routeOnExact;
  if (knockout && enemyAttack === knockout.score) {
    finish(fight, 'routed', knockout.destination);
    return fight;
  }
  if (!fight.character.stamina) { settle(fight); return fight; }
  const doubles = fight.config.playerDoubleRoute;
  if (fight.config.playerDoubleAttackPenalty && fight.roundPlayerDouble && !fight.playerWeaponBroken) {
    fight.playerWeaponBroken = true;
    fight.config.attackModifier = (fight.config.attackModifier ?? 0) + fight.config.playerDoubleAttackPenalty;
    fight.events.push({kind:'weaponBreak'});
  }
  const winningRoll = direction === 'outgoing' && fight.roundPlayerDiceTotal === fight.config.playerWinDiceTotal && fight.config.playerWinDiceTotal;
  if (winningRoll || fight.config.playerDoubleWin && fight.roundPlayerDouble) {
    enemy.stamina = 0;
    finish(fight, 'win', winningDestination(fight));
    return fight;
  }
  if (doubles && fight.round >= (doubles.firstRound ?? 1) && fight.roundPlayerDouble) {
    if (doubles.damageDie) applyEncounterEffect(fight, targetIndex, {damage:die(roll)});
    if (fight.character.stamina) finish(fight, 'routed', doubles.destination);
    else settle(fight);
    return fight;
  }
  const armourEater = fight.config.armourEater;
  if (armourEater && !fight.armourEaterReleased && (direction || fight.armourEaterAttached)) {
    const firstContact = !fight.armourEaterAttached;
    if (direction === 'outgoing') {
      fight.armourEaterReleased = true;
      if (firstContact) {
        enemy.stamina = 0;
        finish(fight, 'win', winningDestination(fight));
        return fight;
      }
    } else {
      fight.armourEaterAttached = true;
      const item = armourEater.find(key => fight.character.items[key]);
      if (item) {
        fight.character.items[item] = false;
        fight.events.push({kind:'armourLost', item});
      }
      if (firstContact) {
        finishRound(fight, roll);
        return fight;
      }
    }
  }
  const joust = fight.config.joust;
  let knockedDown = false;
  if (joust && !fight.joustDecided && direction) {
    if (direction === 'incoming') {
      fight.joustLosses = (fight.joustLosses ?? 0) + 1;
      if (fight.joustLosses === 2) {
        fight.joustDecided = true;
        fight.config.attackModifier -= 2;
        knockedDown = true;
      }
    } else if (fight.character.items[joust.lance]) {
      fight.joustWins = (fight.joustWins ?? 0) + 1;
      if (fight.joustWins === 2) {
        fight.joustDecided = true;
        fight.config.attackModifier += 2;
      }
    }
  }
  continueOpponentHold(fight, targetIndex, direction);
  if (!fight.character.stamina) { settle(fight); return fight; }
  if (direction === 'incoming' && (fight.config.stopOnIncoming || fight.config.immediateLossOnIncoming)) {
    finish(fight, 'loss', fight.config.stopOnIncoming ?? null);
    return fight;
  }
  const roundLossLimit = fight.config.roundLossLimit;
  if (direction === 'incoming' && roundLossLimit && !roundLossLimit.afterWound && fight.roundsLost >= roundLossLimit.count) {
    finish(fight, 'routed', fight.config.roundLossLimit.destination);
    return fight;
  }
  const replacement = fight.config.firstIncomingHitReplacement;
  if (direction === 'incoming' && replacement && !fight.replacedIncomingHit) {
    fight.replacedIncomingHit = true;
    applyEncounterEffect(fight, targetIndex, replacement);
    if (replacement.attackModifier) fight.events.push({kind:'openingAttackModifier',modifier:replacement.attackModifier});
    finishRound(fight, roll);
    return fight;
  }
  const margin = fight.config.outgoingMarginRoute;
  if (margin && playerAttack - enemyAttack >= margin.minimum) {
    finish(fight, 'routed', margin.destination);
    return fight;
  }
  const free = fight.config.breakFreeAfterWins;
  if (free && !fight.brokeFree) {
    fight.freeWinStreak = direction === 'outgoing' ? (fight.freeWinStreak ?? 0) + 1 : 0;
    if (fight.freeWinStreak >= free) {
      fight.brokeFree = true;
      fight.events.push({kind:'brokeFree'});
    }
    if (direction === 'outgoing') {
      finishRound(fight, roll);
      return fight;
    }
  }
  const streak = fight.config.opponentWinsToDefeat;
  if (streak) {
    const winStreaks = fight.opponentWinStreaks ??= {};
    winStreaks[targetIndex] = direction === 'outgoing' ? (winStreaks[targetIndex] ?? 0) + 1 : 0;
    if (winStreaks[targetIndex] >= streak) {
      const damage = enemy.stamina;
      enemy.stamina = 0;
      fight.events.push({kind:'damage',target:enemy.displayName || enemy.name,damage});
      finishRound(fight, roll);
      return fight;
    }
  }
  const firstWinLuck = fight.config.firstWinningRoundLuck;
  if (direction === 'outgoing' && firstWinLuck) {
    const lucky = rollCombatLuck(fight, roll);
    finish(fight, lucky ? 'escaped' : 'routed', lucky ? firstWinLuck.lucky : firstWinLuck.unlucky);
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
  if (direction === 'incoming' && fight.config.gearErosion) {
    const {stock, skillLoss} = fight.config.gearErosion;
    fight.character[stock]--;
    fight.events.push({kind:'gearLost', remaining:fight.character[stock]});
    applyEncounterEffect(fight, targetIndex, {skillLoss});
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
  if (direction === 'incoming' && fight.config.infectionInsteadOfDamage) {
    addInfection(fight, fight.config.infectionInsteadOfDamage);
    finishRound(fight, roll);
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
  const fixedAlly = fight.config.roundAlly && fight.character.allyStamina > 0
    ? fight.config.roundAlly : fight.config.fixedAllyAttack;
  if (fixedAlly && targetIndex === fight.roundPrimaryTarget &&
      fight.round >= (fixedAlly.firstRound ?? 1) &&
      (!fixedAlly.item || fight.character.items[fixedAlly.item])) {
    allyAttack(fight, fixedAlly, enemy, enemyAttack, roll, false);
  }
  if (fight.config.countIncomingHits && direction === 'incoming') {
    fight.events.push({kind:'countedHit', n:fight.roundsLost});
    finishRound(fight, roll);
    return fight;
  }
  if (fight.config.nonWoundingRounds || (direction === 'incoming' &&
      (fight.config.noCounterattack || fight.round > (fight.config.noCounterattackAfter ?? Infinity)))) {
    if (fight.config.winsInARow) {
      fight.consecutiveWins = direction === 'outgoing' ? (fight.consecutiveWins ?? 0) + 1 : 0;
    }
    finishRound(fight, roll);
    return fight;
  }
  if (direction === 'outgoing' && fight.round === 1 && fight.config.firstRoundWinDefends) {
    if (fight.config.winsInARow && !fight.config.totalRoundWins) fight.consecutiveWins = 1;
    fight.events.push({kind:'brokeFree'});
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
  if (fight.config.secondEnemyAttack) {
    const secondAttack = enemy.skill + enemyAttackModifier(fight, enemy) + rollDice(roll);
    fight.events.push({kind:'enemySecondAttack', enemy:enemy.displayName || enemy.name, playerAttack, enemyAttack:secondAttack});
    if (secondAttack > playerAttack) {
      fight.counterWound = woundFor(fight, 'incoming', targetIndex, roll, secondAttack);
    }
  }
  const disarmHits = fight.config.disarmTargets;
  if (disarmHits && direction === 'outgoing' &&
      (!fight.config.simultaneous || targetIndex === fight.roundPrimaryTarget)) {
    enemy.disarmWins = (enemy.disarmWins ?? 0) + 1;
    if (enemy.disarmWins >= disarmHits) enemy.stamina = 0;
    fight.events.push({kind:'disarmProgress', name:enemy.displayName || enemy.name,
      n:enemy.disarmWins, max:disarmHits});
    finishRound(fight, roll);
    return fight;
  }
  // In simultaneous combat, only the chosen target can be wounded unless
  // the encounter permits a multi-strike.
  if (direction && !(direction === 'outgoing' && (!enemy.stamina || fight.config.unwoundable ||
        fight.config.defenceOnlyRounds >= fight.round ||
        fight.config.oneWoundingAttack && !fight.roundSequence.length ||
        fight.config.itemRequiredToWound && !fight.character.items[fight.config.itemRequiredToWound] ||
        fight.config.simultaneous && !fight.config.strikeAllOpponents && targetIndex !== fight.roundPrimaryTarget))) {
    if (direction === 'outgoing' && second && !fight.config.extraAttackBestOnly &&
        Math.min(firstPlayerAttack, second.score) > enemyAttack) {
      fight.repeatPlayerWound = second.score > firstPlayerAttack ? firstPlayerDouble : second.double;
    }
    fight.pending = woundFor(fight, direction, targetIndex, roll, enemyAttack);
    if (knockedDown) fight.pending.damage = 4;
  }
  else if (fight.counterWound) {
    applyCounterWound(fight);
  } else {
    if (fight.config.winsInARow && !fight.config.totalRoundWins) {
      fight.consecutiveWins = fight.config.unwoundable && direction === 'outgoing' ? (fight.consecutiveWins ?? 0) + 1 : 0;
    }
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

export function canUseAntidote(fight) {
  const damage = fight?.config.antidoteWoundDamage;
  return fight?.status === 'active' && fight.pending?.direction === 'incoming' &&
    !fight.pending.immune && fight.pending.damage > damage && fight.character.antidoteDoses > 0;
}

export function useAntidote(previous) {
  if (!canUseAntidote(previous)) throw new RangeError('No wound can be treated');
  const fight = copy(previous);
  fight.character.antidoteDoses--;
  fight.pending.damage = fight.config.antidoteWoundDamage;
  fight.events = [{kind:'antidoteUsed', remaining:fight.character.antidoteDoses}];
  return fight;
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
  if (fight.pending.allyWound) {
    if (useLuck) throw new RangeError('Luck cannot change an ally’s wound');
    const damage = Math.min(fight.character.allyStamina, fight.pending.damage);
    fight.character.allyStamina -= damage;
    fight.events.push({kind:'damage', target:fight.config.roundAlly.name, damage});
    if (!fight.character.allyStamina) fight.events.push({kind:'allyFallen', ally:fight.config.roundAlly.name});
    fight.pending = null;
    finishRound(fight, roll);
    return fight;
  }
  let lucky = null;
  if (useLuck) {
    if (!canTestCombatLuck(fight.character)) throw new RangeError('No Luck remaining');
    lucky = rollCombatLuck(fight,roll,{modifier:fight.config.woundLuckModifier});
  }
  if (favorDamage) {
    fight.character.swordFavors--;
    fight.events.push({kind:'swordFavor', n:fight.character.swordFavors});
  }
  let damage = fight.pending.immune ? 0 : favorDamage ||
    (fight.pending.avoidWithLuck
      ? lucky ? 0 : fight.pending.damage
      : encounterWoundDamage(fight, direction, fight.pending.damage ?? (direction === 'outgoing' ? fight.config.outgoingDamage ?? 2 : 2), lucky));
  if (direction === 'incoming') {
    damage = Math.max(0, damage - (fight.config.profileIncomingDamageReduction?.[fight.character.profile] ?? 0));
  }
  const scales = fight.config.edgedArmourSave;
  if (direction === 'incoming' && damage && scales && fight.character.items[scales.item] &&
      fight.enemies[enemy].edgedWeapon) {
    const total = die(roll);
    fight.events.push({kind:'encounterRoll', total});
    if (total >= scales.minimum) damage--;
  }
  if (direction === 'incoming' && damage && fight.config.armourSaves) {
    const worn = new Set();
    for (const protection of fight.config.armourSaves) {
      if (!damage || worn.has(protection.slot) || !fight.character.items[protection.item]) continue;
      worn.add(protection.slot);
      const total = die(roll);
      fight.events.push({kind:'encounterRoll', total});
      if (total >= (protection.minimum ?? 1) && total <= (protection.maximum ?? 6)) damage--;
    }
  }
  const target = direction === 'outgoing' ? fight.enemies[enemy] : fight.character;
  const previousStamina = target.stamina;
  target.stamina = Math.max(0, target.stamina - damage);
  if (direction === 'outgoing' && damage && fight.config.outgoingEnemySkillLoss) {
    applyEncounterEffect(fight, enemy, {enemySkill: -fight.config.outgoingEnemySkillLoss});
  }
  if (fight.pending.trackWound) {
    fight.trackedWoundDamage = (fight.trackedWoundDamage ?? 0) + previousStamina - target.stamina;
  }
  if (direction === 'outgoing' && !fight.pending.immune && fight.config.targetHitsToDefeat) {
    target.hitsTaken = (target.hitsTaken ?? 0) + 1;
    target.stamina = target.hitsTaken >= fight.config.targetHitsToDefeat ? 0 : Math.max(1, target.stamina);
  }
  if (direction === 'incoming' && !escaping && target.stamina < previousStamina) {
    fight.tookWound = true;
    const form = fight.character.profile;
    if (fight.config.formReversion?.wounds?.[form]) fight.formWounds = (fight.formWounds ?? 0) + 1;
    if (!fight.profileBleeding && fight.config.incomingProfileBleeding?.[form]) {
      fight.profileBleeding = {startedRound:fight.round, damage:fight.config.incomingProfileBleeding[form]};
    }
    if (fight.config.consecutiveLoss?.hitsPerRound) {
      const woundedBy = fight.roundWoundedBy ??= [];
      if (!woundedBy.includes(enemy)) woundedBy.push(enemy);
    }
    if (fight.enemies[enemy].poisonousBite) fight.poisonousBiteReceived = true;
  }
  if (direction === 'incoming' && !escaping && (fight.config.incomingDamageLimit || fight.config.winSkillCostByDamage)) {
    fight.incomingDamageTaken = (fight.incomingDamageTaken ?? 0) + previousStamina - target.stamina;
  }
  if (direction === 'incoming' && !escaping && !fight.pending.immune) {
    const {incomingHonourCost, consecutiveIncomingDamage} = fight.config;
    if (incomingHonourCost) {
      const n = Math.min(fight.character.honour ?? 0, incomingHonourCost);
      fight.character.honour = Math.max(0, (fight.character.honour ?? 0) - incomingHonourCost);
      if (n > 0) fight.events.push({kind:'honourLoss', n});
      if (!fight.character.honour) {
        fight.pending = null;
        finish(fight, 'loss', fight.config.loss ?? null);
        return fight;
      }
    }
    if (fight.character.stamina && consecutiveIncomingDamage && fight.consecutiveLost >= consecutiveIncomingDamage.count &&
        (consecutiveIncomingDamage.requiresOpponentAlive === undefined ||
         fight.enemies[consecutiveIncomingDamage.requiresOpponentAlive]?.stamina > 0)) {
      fight.consecutiveLost = 0;
    const { fixedDamage, damage, onlyOdd } = consecutiveIncomingDamage;
      if (fixedDamage !== undefined) {
        applyEncounterEffect(fight, enemy, {damage:fixedDamage});
      } else {
        const rolled = die(roll);
        fight.events.push({kind:'encounterRoll', total:rolled});
        if (!onlyOdd || rolled % 2) applyEncounterEffect(fight, enemy, {damage:damage ?? rolled});
      }
    }
    const affliction = fight.config.incomingAffliction;
    if (affliction && fight.character.stamina) {
      const rolled = die(roll);
      fight.events.push({kind:'encounterRoll', total:rolled});
      if (rolled === affliction.fatalOn) {
        fight.character.stamina = 0;
      } else {
        const n = Math.min(fight.character.skill, affliction.skillLossByDie?.[rolled - 1] ?? 0);
        fight.character.skill -= n;
        if (n) fight.events.push({kind:'skillLoss', n});
      }
    }
    const afterWound = fight.pending.afterWound;
    if (afterWound?.effect) applyEncounterEffect(fight, enemy, afterWound.effect);
    const nextRound = afterWound?.nextRoundDamage;
    if (nextRound && fight.character.stamina) {
      fight.nextAutomaticRound = {round:fight.round + 1, damage:nextRound};
    }
    const poison = fight.config.opponentPoisonDamage?.[enemy]?.[fight.round - 1]
      ?? fight.config.openingPoisonDamage?.[fight.round - 1]
      ?? fight.config.poisonDamageByOpponent?.[enemy] ?? fight.pending.poisonDamage;
    if (poison && damage > 0) applyPoison(fight, poison, fight.config.poisonProtectionItem);
    if (fight.pending.charged) fight.incomingChargeSpent = true;
    else if (fight.config.winInjuryCheck?.requiresOrdinaryHit || fight.config.winPoison) fight.ordinaryHit = true;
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
  if (fight.config.winsInARow && !fight.config.totalRoundWins) {
    fight.consecutiveWins = direction === 'outgoing' && damage > 0 ? (fight.consecutiveWins ?? 0) + 1 : 0;
  }
  if (direction === 'outgoing' && damage > 0 && fight.poisonPerRound) target.poisoned = true;
  fight.events.push({kind:'damage', target:direction === 'outgoing' ? target.displayName || target.name : 'player', damage});
  const recoil = fight.config.weaponHitRecoil;
  if (direction === 'outgoing' && damage && recoil && recoil.weapon === fight.config.weaponProfile?.key) {
    applyEncounterEffect(fight, enemy, {damage:recoil.damage});
  }
  if (direction === 'outgoing' && damage && !freeOpeningAttack && fight.config.wonRoundAction) {
    const previousWin = fight.wonRound;
    const wins = previousWin?.round === fight.round - 1 ? previousWin.wins + 1 : 1;
    fight.wonRound = {round:fight.round, enemy, wins};
  }
  if (fight.pending.criticalWound && !escaping && target.stamina) {
    const total = rollDice(roll);
    fight.events.push({kind:'encounterRoll', total});
    if (total > target.stamina) target.stamina = 0;
  }
  if (direction === 'incoming' && !escaping && target.stamina && !fight.pending.immune) {
    const woundLimit = fight.config.incomingWoundLimit;
    if (woundLimit && damage > 0 && !fight.character.items[woundLimit.unlessItem]) {
      fight.incomingWounds = (fight.incomingWounds ?? 0) + 1;
      if (woundLimit.marksItem) fight.character.items[woundLimit.marksItem] = true;
      if (fight.incomingWounds >= woundLimit.count) {
        if (woundLimit.destination) {
          fight.pending = null;
          finish(fight, 'routed', woundLimit.destination);
          return fight;
        }
        fight.character.stamina = 0;
        fight.pending = null;
        finish(fight, 'loss', fight.config.loss ?? null);
        return fight;
      }
    }
    const routedByPoison = fight.config.incomingPoisonCheck;
    if (routedByPoison) {
      const total = rollDice(roll);
      const passed = total > (fight.character.poison ?? 0);
      fight.events.push({kind:'encounterCheck', stat:'poison', total, passed});
      if (!passed) {
        fight.pending = null;
        finish(fight, 'routed', routedByPoison.destination);
        return fight;
      }
    }
    const gain = fight.config.incomingPoisonPoints;
    if (gain && (!gain.once || !fight.incomingPoisonPointsApplied) &&
        (gain.opponent === undefined || gain.opponent === enemy)) {
      const total = gain.minimumRoll ? die(roll) : null;
      if (total !== null) fight.events.push({kind:'encounterRoll', total});
      if (total === null || total >= gain.minimumRoll) {
        if (gain.staminaCost) applyEncounterEffect(fight, enemy, {damage:gain.staminaCost});
        addPoisonPoints(fight, gain.amount);
        fight.incomingPoisonPointsApplied = true;
      }
    }
    if (!fight.character.stamina || fatalPoison(fight)) {
      fight.pending = null;
      if (!fight.character.stamina && fight.reserveForm) finishRound(fight, roll);
      else settle(fight);
      return fight;
    }
    if (fight.config.incomingDieResults) {
      const total = die(roll);
      fight.events.push({kind:'encounterRoll', total});
      const effect = fight.config.incomingDieResults[total];
      if (effect) applyEncounterEffect(fight, enemy, effect);
      if (effect?.destination && fight.character.stamina) {
        fight.pending = null;
        finish(fight, 'routed', effect.destination);
        return fight;
      }
    }
  }
  const poison = fight.config.incomingPoison;
  if (poison && direction === 'incoming' && !escaping && !fight.pending.immune
      && fight.round <= (poison.lastRound ?? Infinity) && (poison.opponent === undefined || poison.opponent === enemy)) {
    applyPoison(fight, poison.damage, poison.protectionItem);
  }
  if (direction === 'incoming' && !escaping && !fight.pending.immune && applyIncomingCheck(fight, roll)) return fight;
  if (direction === 'incoming' && !escaping && !fight.pending.immune && !fight.pending.automatic) {
    applyOpponentHitResponse(fight, enemy, roll, target.stamina < previousStamina);
    if (fight.status !== 'active') { fight.pending = null; return fight; }
  }
  if (direction === 'outgoing' && fight.config.retaliationOnHit) {
    applyEncounterEffect(fight, enemy, {damage:fight.config.retaliationOnHit});
  }
  if (direction === 'outgoing' && !fight.pending.immune) {
    const response = fight.config.outgoingHitResponse;
    if (response && (!response.metalWeapon || fight.config.weaponProfile?.metal)) {
      applyEncounterEffect(fight, enemy, response.effect);
      if (response.dieEffects) {
        applyRolledHitEffects(fight, enemy, response, roll);
      }
    }
    const defeat = fight.config.opponentDefeatResponse;
    if (defeat?.opponent === enemy && previousStamina && !target.stamina &&
        fight.enemies[defeat.target]?.stamina) {
      applyRolledHitEffects(fight, defeat.target, defeat, roll);
    }
  }
  const weaponHit = fight.config.weaponHitEffect;
  if (direction === 'outgoing' && damage > 0 && weaponHit?.weapons.includes(fight.config.weaponProfile?.key)) {
    const rolled = weaponHit.face === undefined ? null : die(roll);
    if (rolled !== null) fight.events.push({kind:'encounterRoll', total:rolled});
    if (rolled === null || rolled === weaponHit.face) {
      const effect = weaponHit.defeatEnemy ? {enemyDamage:target.stamina} : weaponHit.effect;
      applyEncounterEffect(fight, enemy, effect);
    }
  }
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
  const firstOpponentRound = fight.config.firstOpponentRoundPenalty;
  if (direction === 'incoming' && !escaping && !fight.pending.immune && firstOpponentRound &&
      fight.opponentRounds?.[enemy] === 1 && !fight.character.items[firstOpponentRound.unlessItem]) {
    fight.nextRoundPenalty = {round:fight.round + 1, modifier:firstOpponentRound.modifier};
  }
  const woundPenalty = fight.pending.nextAttackPenalty;
  if (direction === 'incoming' && !escaping && !fight.pending.immune && woundPenalty) {
    fight.nextRoundPenalty = {
      round:fight.round + 1,
      throughRound:fight.round + woundPenalty.rounds,
      modifier:woundPenalty.modifier,
    };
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
    if (fight.config.temporaryWoundSkillLoss) {
      fight.temporaryWoundSkillLoss = (fight.temporaryWoundSkillLoss ?? 0) + loss;
    }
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
  if (direction === 'outgoing' && previousStamina && !target.stamina &&
      fight.config.firstDefeatLuckPenalty && !fight.defeatLuckChecked && fight.enemies.some(opponent => opponent.stamina)) {
    fight.defeatLuckChecked = true;
    if (!rollCombatLuck(fight, roll)) {
      fight.config.attackModifier = (fight.config.attackModifier ?? 0) + fight.config.firstDefeatLuckPenalty;
    }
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
  else if (fight.counterWound && fight.character.stamina) applyCounterWound(fight);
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
  if (useLuck && !canTestCombatLuck(fight.character)) throw new RangeError('No Luck remaining');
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
  return {damage, lucky:encounterWoundDamage(fight, direction, damage, true), unlucky:encounterWoundDamage(fight, direction, damage, false)};
}
export function availableWonRoundAction(fight) {
  const action = fight?.config.wonRoundAction;
  const win = fight?.wonRound;
  if (!action || fight.status !== 'active' || fight.pending || fight.roundSequence?.length ||
      win?.round !== fight.round || win.used || win.wins < (action.wins ?? 1) ||
      (action.item && !fight.character.items[action.item]) || !fight.enemies[win.enemy]?.stamina) return null;
  return action;
}
export function useWonRoundAction(previous, roll) {
  const action = availableWonRoundAction(previous);
  if (!action) throw new RangeError('Combat action is unavailable');
  const fight = copy(previous);
  const target = fight.wonRound.enemy;
  fight.wonRound.used = true;
  fight.events = [];
  let success = true;
  if (action.check === 'skill') success = rollEncounterCheck(fight, {stat:'skill'}, roll);
  if (action.check === 'doubles') {
    const first = die(roll), second = die(roll);
    success = first === second;
    fight.events.push({kind:'doublesCheck', first, second, success});
  }
  if (success) {
    if (action.reference) fight.events.push({kind:'combatReference', destination:action.reference});
    const enemyDamage = action.defeat ? fight.enemies[target].stamina : action.damage;
    applyEncounterEffect(fight, target, {enemyDamage, restoreLuck:action.restoreLuck});
  }
  settle(fight);
  return fight;
}
export function fightWeaponChoices(fight, items) {
  const rule = fight?.config.weaponSwitch;
  if (!rule || fight.status !== 'active' || !fight.round || fight.pending || fight.roundSequence?.length ||
      !rule.from.includes(fight.config.weaponProfile?.key ?? 'none')) return [];
  return items.filter(item => item.slot === 'weapon' && rule.to.includes(item.key) &&
    (!rule.ownership?.[item.key] || fight.character.items[rule.ownership[item.key]]));
}
export function switchFightWeapon(previous, items, key, roll) {
  const weapon = fightWeaponChoices(previous, items).find(item => item.key === key);
  if (!weapon) throw new RangeError('Combat weapon switch is unavailable');
  const fight = copy(previous);
  const {damage, perOpponent} = fight.config.weaponSwitch;
  fight.events = [{kind:'weaponSwitched', weapon:weapon.label}];
  fight.round++;
  fight.roundPrimaryTarget = fight.target;
  fight.lossesBeforeRound = fight.roundsLost;
  fight.roundsLost++;
  if (!fight.config.consecutiveLoss?.byRound) fight.consecutiveLost++;
  equipFightWeapon(fight, items, weapon);
  const wounds = perOpponent ? activeFightOpponents(fight, fight.round).length : 1;
  applyEncounterEffect(fight, fight.target, {damage:damage * wounds});
  finishRound(fight, roll);
  return fight;
}
export function canEscape(fight) {
  const rule = fight?.config.escape;
  return Boolean(fight?.status === 'active' && !fight.pending && rule && fight.round >= (rule.afterRounds ?? 0)
    && fight.target >= (rule.afterEnemies ?? 0) && fight.character.gold >= (rule.gold ?? 0)
    && (!rule.afterConsecutiveWins || fight.consecutiveWins >= rule.afterConsecutiveWins)
    && (!rule.requiredItem || fight.character.items[rule.requiredItem])
    && (!rule.beforeFirstRound || !fight.round) && !fight.failedEscapeCheck
    && (!rule.afterWinningRound || fight.lastRoundWon));
}
export function escapeFight(previous, roll) {
  requireFight(previous);
  if (!canEscape(previous)) throw new RangeError('Cannot escape');
  const fight = copy(previous); fight.events = [];
  const rule = fight.config.escape;
  if (rule.luckCheck && !rollCombatLuck(fight, roll)) {
    fight.failedEscapeCheck = true;
    applyEncounterEffect(fight, fight.target, {damage:rule.luckCheck.failureDamage});
    settle(fight);
    return fight;
  }
  if (rule.costsRound) fight.round++;
  if (rule.luckCost) {
    const n = Math.min(fight.character.luck, rule.luckCost);
    fight.character.luck -= n;
    if (n) fight.events.push({kind:'luckLoss', n});
  }
  if (rule.forfeitIncomingRound) {
    fight.round++;
    if (!applyIncomingRoundEffect(fight, fight.target, roll)) {
      fight.pending = woundFor(fight, 'incoming', fight.target, roll);
    }
    if (fight.pending) {
      fight.pending.escaping = true;
      return fight;
    }
    if (fight.status !== 'active') return fight;
  }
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
  const rule = previous.config.bypass;
  if (previous.round || previous.pending || !rule ||
      rule.requiredItem && ![rule.requiredItem, rule.alternativeItem].some(item => item && previous.character.items[item])) {
    throw new RangeError('Cannot bypass');
  }
  const fight = copy(previous); fight.events = [];
  if (fight.config.bypass.consumeItem) fight.character.items[fight.config.bypass.requiredItem] = false;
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

function openingActionLimit(fight) {
  if (!fight.config.openingActionLimitBySkill) return fight.config.openingActionLimit ?? Infinity;
  const difference = fight.character.skill - fight.enemies[fight.target].skill;
  return difference < 0 ? 0 : Math.max(1, difference);
}

export function availableOpeningActions(fight) {
  if (fight?.status !== 'active' || fight.pending || fight.roundSequence?.length ||
      !fight.enemies[fight.target]?.stamina || fight.engagedOpponents?.includes(fight.target) ||
      (fight.round && !fight.config.openingActionsPerOpponent)) return [];
  const scope = fight.config.openingActionsPerOpponent ? fight.target : 0;
  const used = fight.openingActionsUsed?.[scope] ?? [];
  if (used.length >= openingActionLimit(fight)) return [];
  return (fight.config.openingActions ?? []).filter(action =>
    (!action.item || fight.character.items[action.item]) &&
    (!action.unlessItem || !fight.character.items[action.unlessItem]) &&
    (!action.mundaneOnly || !fight.enemies[fight.target].magical) &&
    (!action.stock || fight.character[action.stock] > 0) &&
    (!action.equipWeapon || action.equipWeapon !== fight.config.weaponProfile?.key) &&
    (action.repeatable || !used.includes(action.group ?? 'opening')));
}

export function useOpeningAction(previous, key, roll, items = []) {
  const action = availableOpeningActions(previous).find(option => option.key === key);
  if (!action) throw new RangeError('Opening action is unavailable');
  const fight = copy(previous);
  fight.events = [];
  const scope = fight.config.openingActionsPerOpponent ? fight.target : 0;
  (fight.openingActionsUsed[scope] ??= []).push(action.group ?? 'opening');
  const limit = openingActionLimit(fight);
  if (Number.isFinite(limit)) {
    fight.events.push({kind:'openingActionsRemaining',n:limit-fight.openingActionsUsed[scope].length});
  }
  if (action.stock) fight.character[action.stock]--;
  if (action.consumeItem) fight.character.items[action.item] = false;
  if (action.equipWeapon) {
    const weapon = items.find(item => item.slot === 'weapon' && item.key === action.equipWeapon);
    if (!weapon) throw new RangeError('Combat weapon is unavailable');
    equipFightWeapon(fight, items, weapon);
    fight.events.push({kind:'openingWeapon', weapon:weapon.label});
  }
  for (const [stat, restored] of Object.entries(action.restoreStats ?? {})) {
    if (!['skill','stamina'].includes(stat)) throw new RangeError('Unknown recovery stat');
    const n = Math.min(integer(restored, 1), fight.character[stat + 'Initial'] - fight.character[stat]);
    fight.character[stat] += n;
    if (n) fight.events.push({kind:stat === 'stamina' ? 'healed' : 'skillRecovery', n});
  }
  if (action.skillBonus) {
    const {skill,skillInitial} = fight.character;
    const added = integer(action.skillBonus, 1);
    const temporary = (fight.temporaryStats ??= {});
    temporary.skill ??= {current:skill,initial:skillInitial,added:0};
    temporary.skill.added += added;
    fight.character.skill += added;
    fight.character.skillInitial = Math.max(skillInitial, fight.character.skill);
  }
  if (action.outgoingDamageModifier) {
    fight.config.outgoingDamageModifier = (fight.config.outgoingDamageModifier ?? 0) + action.outgoingDamageModifier;
  }
  if (action.attackModifier) {
    fight.config.attackModifier = (fight.config.attackModifier ?? 0) + action.attackModifier;
    fight.events.push({kind:'openingAttackModifier', modifier:action.attackModifier});
  }
  if (action.restoreLuck) {
    const n = Math.min(action.restoreLuck, fight.character.luckInitial - fight.character.luck);
    fight.character.luck += n;
    if (n) fight.events.push({kind:'luckRecovery', n});
  }
  const target = fight.enemies[fight.target];
  if (action.skillCheck || action.trainedItem) {
    const total = rollDice(roll) + (action.trainedItem && !fight.character.items[action.trainedItem] ? 2 : 0);
    const hit = total <= currentSkill(fight);
    fight.events.push({kind:'projectileRoll', n:total, hit});
    if (!hit) return fight;
  }
  if (action.hitDieAtMost) {
    const total = die(roll);
    const hit = total <= action.hitDieAtMost;
    fight.events.push({kind:'projectileRoll', n:total, hit});
    if (!hit) return fight;
  }
  if ((!target.requiresMagic && !target.requiresMagicForOpening) || action.magical) {
    const killRoll = action.killOnDie && die(roll);
    if (killRoll) fight.events.push({kind:'encounterRoll', total:killRoll});
    const defeat = action.defeatTarget || killRoll && killRoll === action.killOnDie;
    const traitDamage = action.damageByTrait && target[action.damageByTrait.trait]
      ? action.damageByTrait.damage : action.damage;
    if (action.damageDice || traitDamage || defeat) {
      const damage = defeat ? target.stamina
        : Math.min(target.stamina, action.damageDice ? die(roll) : traitDamage);
      target.stamina -= damage;
      fight.events.push({kind:'damage', target:target.displayName || target.name, damage});
    }
    if (action.enemySkillLoss) {
      target.skill = Math.max(0, target.skill - action.enemySkillLoss);
      fight.events.push({kind:'enemySkillChanged',target:target.displayName || target.name,n:target.skill});
    }
  }
  if (action.bypassOnDefeat && !fight.enemies.some(enemy => enemy.stamina)) {
    finish(fight, 'bypassed', winningDestination(fight));
    return fight;
  }
  settle(fight);
  return fight;
}

export function canSendCombatCompanion(fight) {
  const companion = fight?.config.companionAttack;
  return Boolean(fight?.status === 'active' && fight.round > 0 && !fight.pending &&
    !fight.roundSequence?.length && !fight.companionAttacked && companion &&
    fight.character.items[companion.item] && fight.character.allyStamina && fight.enemies[fight.target]?.stamina);
}

export function sendCombatCompanion(previous, roll) {
  if (!canSendCombatCompanion(previous)) throw new RangeError('Combat companion is unavailable');
  const fight = copy(previous);
  fight.events = [];
  fight.companionAttacked = true;
  const enemy = fight.enemies[fight.target];
  const enemyAttack = enemy.skill + rollDice(roll);
  allyAttack(fight, fight.config.companionAttack, enemy, enemyAttack, roll, true);
  settle(fight);
  return fight;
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
    if (rules.provisionProfiles && !rules.provisionProfiles.includes(character.profile)) {
      throw new RangeError('This form cannot eat provisions');
    }
    if (!character.provisions) throw new RangeError('No provisions');
    const alternate = rules.provisionModifier;
    const amount = alternate && character.items[alternate.item] ? alternate.healing : 4;
    character.provisions--;
    character.stamina = Math.min(character.staminaInitial, character.stamina + amount);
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
  const fight = {character:copy(previous), events:[]};
  const lucky = rollCombatLuck(fight, roll);
  return {character:fight.character, total:fight.events[0].total, lucky,
    ...(fight.events[0].kind === 'sureLuck' && {sureLuck:true})};
}
