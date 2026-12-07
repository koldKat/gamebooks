import { applyGroupBattlePreset, canSwapGroupTarget } from '../../engines/fighting-fantasy/group-battle-combat.js';

// Combat rules and resolution; UI and persistence callbacks are injected.
export function createCombat(getContext) {
// BEGIN EXTRACTED RULES
function _roll2d6() {
 return 2 + Math.floor(Math.random() * 6) + Math.floor(Math.random() * 6); }

function _roll1d6() {
 return 1 + Math.floor(Math.random() * 6); }

function _enemyName(d) {
  const { t } = getContext();
 return d.enemy.name.trim() || t('battlesim.default_enemy'); }

function _enemyNameSafe(d) {
  const { _enemyName, escapeHtml } = getContext();
 return escapeHtml(_enemyName(d)); }

function _effectiveSkill(d) {

  let skill = d.player.skill;
  if (d.temporaryHeroism) skill += d.heroismSkillBonus || 0;
  if (d.player.demonSlayingSword) skill += 4;
  return skill;
}

function _resetEncounterKnobs(d) {

  d.player.attackModifier = 0;
  d.player.thickArmour = false;
  d.player.myurrFight = false;
  d.player.heroismUsedThisFight = false;
  // Adopt the corrected rule only when starting a new encounter.
  d.temporaryHeroism = true;
  d.heroismSkillBonus = 0;
  d.consecutiveServantHits = true;
  d.lastServantHit = null;
  delete d.encounterRules;
  delete d.encounterProgress;
}

function _useEncounter(d, row) {
  const { _resetEncounterKnobs } = getContext();

  const heroism = d.heroismSkillBonus;
  const potionUsed = d.player.heroismUsedThisFight;
  _resetEncounterKnobs(d);
  const rules = row.stats?.deadOfNight;
  if (!rules) return;
  const resolved = rules.group?.variable ? { ...rules, group: { ...rules.group, opponents: [] } } : rules;
  applyGroupBattlePreset(d, resolved);
  d.encounterProgress.openingOpponent = { ...d.enemy };
  d.player.thickArmour = !!rules.armoured;
  d.player.myurrFight = !!rules.myurr;
  if (row.continuesFight) {
    d.heroismSkillBonus = heroism;
    d.player.heroismUsedThisFight = potionUsed;
  }
  if (rules.attackModifier) d.player.attackModifier = rules.attackModifier;
}

function _setGroupSize(size) {
  const { _data, _renderAll, saveState } = getContext();

  const d = _data();
  const group = d?.encounterRules?.group;
  if (!group?.variable || d.roundsThisBattle || !Number.isInteger(size) || size < 1 || size > group.variable) return;
  group.opponents = Array.from({ length: size - 1 }, (_, index) => ({
    name: `${d.encounterProgress.openingOpponent.name} #${index + 2}`,
    skill: d.enemy.skill,
    stamina: d.enemy.staminaMax,
  }));
  applyGroupBattlePreset(d, d.encounterRules);
  saveState();
  _renderAll();
}

function _settleEncounter(d) {
  const { SVG_SKULL, SVG_TROPHY, _appendLog, _enemyNameSafe, _recordOutcome, t } = getContext();

  const progress = d.encounterProgress;
  if (!progress || progress.stopped || d.pendingLuckQueue.length) return;
  const rules = d.encounterRules;
  if (d.player.stamina <= 0) {
    progress.stopped = true;
    _appendLog(d, t('battlesim236.log.fallen', { skull: SVG_SKULL }));
    _recordOutcome(d, 'loss');
    return;
  }
  const defeated = d.enemy.stamina <= (rules.defeatAt ?? 0);
  const destination = progress.specialExit || (rules.roundLimit && d.roundsThisBattle >= rules.roundLimit ? rules.win : null);
  if (destination) {
    progress.stopped = true;
    progress.destination = destination;
    _appendLog(d, t('battlesim236.status.continue', { section: destination }));
    if (progress.wonByMargin) _recordOutcome(d, 'win');
    else if (d.temporaryHeroism && !rules.nextPhase) d.heroismSkillBonus = 0;
  } else if (defeated && progress.opponents?.length) {
    _appendLog(d, t('battlesim236.log.opponent_down', { enemy: _enemyNameSafe(d) }));
    d.enemy = progress.opponents.shift();
  } else if (defeated) {
    progress.stopped = true;
    progress.destination = rules.win;
    _appendLog(d, t('battlesim236.log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) }));
    _recordOutcome(d, 'win');
  }
}

function _swapGroupTarget() {
  const { _data, _renderAll, saveState } = getContext();

  const d = _data();
  if (!d || !canSwapGroupTarget(d)) return;
  const remaining = d.encounterProgress.opponents;
  remaining.push(d.enemy);
  d.enemy = remaining.shift();
  saveState();
  _renderAll();
}

function _runRound() {
  const { MYURR_RULES, SERVANT_NAME_RULES, SVG_SKULL, SVG_TROPHY, _appendLog, _data, _effectiveSkill, _enemyNameSafe, _notReady, _recordOutcome, _renderAll, _roll1d6, _roll2d6, _settleEncounter, escapeHtml, saveState, t } = getContext();

  const d = _data();
  if (!d || _notReady(d) || d.player.stamina <= 0 || d.enemy.stamina <= 0 || d.pendingLuckQueue.length
      || d.encounterProgress?.stopped || d.encounterProgress?.waterDamage > 0) return;
  d.roundsThisBattle++;

  const rules = d.encounterRules;
  const progress = d.encounterProgress;
  const playerAS = _roll2d6() + _effectiveSkill(d) + (d.player.attackModifier || 0);
  const enemyAS  = _roll2d6() + d.enemy.skill;
  _appendLog(d, t('battlesim236.log.round', { round: d.roundsThisBattle, playerAS, enemy: _enemyNameSafe(d), enemyAS }));
  if (rules?.marginWin && playerAS - enemyAS >= rules.marginWin) {
    progress.specialExit = rules.win;
    progress.wonByMargin = true;
  } else if (rules?.marginLoss && enemyAS - playerAS >= rules.marginLoss) {
    progress.specialExit = rules.loss;
  } else if (playerAS === enemyAS) {
    _appendLog(d, t('battlesim236.log.both_avoided'));
  } else if (playerAS > enemyAS) {
    // Myurr can only be wounded by a magical weapon (the Demon-Slaying sword).
    if (d.player.myurrFight && !d.player.demonSlayingSword) {
      _appendLog(d, t('battlesim236.log.no_effect', { enemy: _enemyNameSafe(d) }));
    } else {
      const dmg = d.player.thickArmour ? 1 : 2;
      d.enemy.stamina = Math.max(0, d.enemy.stamina - dmg);
      _appendLog(d, t('battlesim236.log.you_wound', { enemy: _enemyNameSafe(d), n: dmg, stamina: d.enemy.stamina, staminaMax: d.enemy.staminaMax }));
      if (d.consecutiveServantHits && (rules ? rules.consecutiveHits : SERVANT_NAME_RULES.some(rule => rule.test(d.enemy.name)))) {
        if (d.lastServantHit?.enemy === d.enemy.name && d.lastServantHit.round === d.roundsThisBattle - 1) {
          d.enemy.stamina = 0;
          _appendLog(d, t('battlesim236.log.servant_destroyed', { enemy: _enemyNameSafe(d) }));
        }
        d.lastServantHit = { enemy: d.enemy.name, round: d.roundsThisBattle };
      }
      if (d.enemy.stamina > 0) d.pendingLuckQueue.push({ kind: 'player-hit' });
    }
  } else {
    d.player.stamina = Math.max(0, d.player.stamina - 2);
    _appendLog(d, t('battlesim236.log.enemy_wounds', { enemy: _enemyNameSafe(d), n: 2, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    if (d.player.stamina > 0) d.pendingLuckQueue.push({ kind: 'enemy-hit' });
  }

  // Myurr's four arms let him attack twice per round; only the player's own
  // single attack (handled above) can ever wound him back.
  for (let attack = 0; attack < MYURR_RULES.extraAttacks && d.player.myurrFight && d.player.stamina > 0 && d.enemy.stamina > 0; attack++) {
    const playerAS2 = _roll2d6() + _effectiveSkill(d) + (d.player.attackModifier || 0);
    const enemyAS2  = _roll2d6() + d.enemy.skill;
    _appendLog(d, t('battlesim236.log.myurr_second', { playerAS: playerAS2, enemyAS: enemyAS2 }));
    if (enemyAS2 > playerAS2) {
      d.player.stamina = Math.max(0, d.player.stamina - 2);
      _appendLog(d, t('battlesim236.log.enemy_wounds', { enemy: _enemyNameSafe(d), n: 2, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
      if (d.player.stamina > 0) d.pendingLuckQueue.push({ kind: 'enemy-hit' });
    } else {
      _appendLog(d, t('battlesim236.log.both_avoided'));
    }
  }

  if (rules?.group?.simultaneous) {
    for (const opponent of progress.opponents) {
      if (d.player.stamina <= 0) break;
      const enemy = escapeHtml(opponent.name);
      const defence = _roll2d6() + _effectiveSkill(d) + (d.player.attackModifier || 0);
      const attack = _roll2d6() + opponent.skill;
      _appendLog(d, t('battlesim236.log.side_attack', { enemy, playerAS: defence, enemyAS: attack }));
      if (attack <= defence) continue;
      d.player.stamina = Math.max(0, d.player.stamina - 2);
      _appendLog(d, t('battlesim236.log.enemy_wounds',
        { enemy, n: 2, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
      if (d.player.stamina) d.pendingLuckQueue.push({ kind: 'enemy-hit', enemy: opponent.name });
    }
  }

  if (rules?.captureOn && d.player.stamina > 0 && _roll1d6() === rules.captureOn) {
    d.player.stamina = 0;
    _appendLog(d, t('battlesim236.log.captured'));
  }
  if (progress) {
    if (d.player.stamina <= 0) d.pendingLuckQueue = [];
    _settleEncounter(d);
  } else if (d.enemy.stamina <= 0) {
    _appendLog(d, t('battlesim236.log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) }));
    _recordOutcome(d, 'win');
  } else if (d.player.stamina <= 0) {
    _appendLog(d, t('battlesim236.log.fallen', { skull: SVG_SKULL }));
    _recordOutcome(d, 'loss');
    d.pendingLuckQueue = [];
  }

  saveState();
  _renderAll();
}

function _testLuck() {
  const { SVG_SKULL, SVG_TROPHY, _appendLog, _data, _enemyNameSafe, _recordOutcome, _renderAll, _roll2d6, _settleEncounter, escapeHtml, saveState, t } = getContext();

  const d = _data();
  if (!d || !d.pendingLuckQueue.length || d.player.luck <= 0) return;
  const event = d.pendingLuckQueue.shift();
  const roll  = _roll2d6();
  const lucky = roll <= d.player.luck;
  d.player.luck = Math.max(0, d.player.luck - 1);
  if (event.kind === 'player-hit') {
    const bonus = d.player.thickArmour ? 1 : 2;
    if (lucky) {
      d.enemy.stamina = Math.max(0, d.enemy.stamina - bonus);
      _appendLog(d, t('battlesim236.log.luck_player_hit_lucky', { roll, enemy: _enemyNameSafe(d), stamina: d.enemy.stamina, staminaMax: d.enemy.staminaMax }));
    } else {
      d.enemy.stamina = Math.min(d.enemy.staminaMax, d.enemy.stamina + 1);
      _appendLog(d, t('battlesim236.log.luck_player_hit_unlucky', { roll, enemy: _enemyNameSafe(d), stamina: d.enemy.stamina, staminaMax: d.enemy.staminaMax }));
    }
    if (!d.encounterProgress && d.enemy.stamina <= 0) { _appendLog(d, t('battlesim236.log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) })); _recordOutcome(d, 'win'); }
  } else {
    const enemy = event.enemy ? escapeHtml(event.enemy) : _enemyNameSafe(d);
    if (lucky) {
      d.player.stamina = Math.min(d.player.staminaInitial, d.player.stamina + 1);
      _appendLog(d, t('battlesim236.log.luck_hit_lucky', { roll, enemy, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    } else {
      d.player.stamina = Math.max(0, d.player.stamina - 1);
      _appendLog(d, t('battlesim236.log.luck_hit_unlucky', { roll, enemy, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    }
    if (d.player.stamina <= 0) {
      if (!d.encounterProgress) {
        _appendLog(d, t('battlesim236.log.fallen', { skull: SVG_SKULL }));
        _recordOutcome(d, 'loss');
      }
      d.pendingLuckQueue = [];
    }
  }
  _settleEncounter(d);
  saveState();
  _renderAll();
}

function _skipLuck() {
  const { _data, _renderAll, _settleEncounter, saveState } = getContext();

  const d = _data();
  if (!d || !d.pendingLuckQueue.length) return;
  d.pendingLuckQueue.shift();
  _settleEncounter(d);
  saveState();
  _renderAll();
}

function _useHolyWater() {
  const { SVG_TROPHY, _appendLog, _data, _effectiveSkill, _enemyNameSafe, _notReady, _recordOutcome, _renderAll, _roll1d6, _roll2d6, _settleEncounter, saveState, t } = getContext();

  const d = _data();
  if (!d || _notReady(d) || !(d.player.holyWater > 0) ||
      d.pendingLuckQueue.length || d.player.stamina <= 0 || d.enemy.stamina <= 0) return;

  const preparation = d.encounterRules?.preparationWater;
  if (preparation && !d.roundsThisBattle && !d.encounterProgress.stopped) {
    const progress = d.encounterProgress;
    if (preparation === 'first') {
      if (progress.preparationUsed) return;
      progress.preparationUsed = true;
      d.enemy.stamina = 0;
      _settleEncounter(d);
      _appendLog(d, t('battlesim236.log.holy_water_first'));
    } else {
      const damage = _roll1d6();
      progress.waterDamage = (progress.waterDamage || 0) + damage;
      _appendLog(d, t('battlesim236.log.holy_water_prepare', { damage }));
    }
    d.player.holyWater--;
    saveState();
    _renderAll();
    return;
  }
  if (!d.player.myurrFight || d.encounterProgress?.stopped) return;
  d.player.holyWater--;
  d.roundsThisBattle++;
  const roll = _roll2d6();
  const damage = roll <= _effectiveSkill(d) ? _roll1d6() : 0;
  d.enemy.stamina = Math.max(0, d.enemy.stamina - damage);
  _appendLog(d, t(damage ? 'battlesim236.log.holy_water_hit' : 'battlesim236.log.holy_water_miss',
    { roll, damage, enemy: _enemyNameSafe(d) }));
  if (d.encounterProgress) {
    _settleEncounter(d);
  } else if (d.enemy.stamina === 0) {
    _appendLog(d, t('battlesim236.log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) }));
    _recordOutcome(d, 'win');
  }
  saveState();
  _renderAll();
}

function _allocateHolyWater(index) {
  const { _data, _renderAll, _settleEncounter, saveState } = getContext();

  const d = _data();
  const progress = d?.encounterProgress;
  if (!progress?.waterDamage || d.roundsThisBattle || progress.stopped) return;
  const opponent = index === 0 ? d.enemy : progress.opponents[index - 1];
  if (!opponent || opponent.stamina <= 0) return;
  opponent.stamina--;
  progress.waterDamage--;
  if (index && !opponent.stamina) progress.opponents.splice(index - 1, 1);
  if (!d.enemy.stamina) _settleEncounter(d);
  if (progress.stopped) progress.waterDamage = 0;
  saveState();
  _renderAll();
}

function _resetBattle() {
  const { _appendLog, _data, _enemyNameSafe, _renderAll, saveState, t } = getContext();

  const d = _data();
  if (!d) return;
  if (d.encounterRules) {
    d.enemy = { ...d.encounterProgress.openingOpponent };
    applyGroupBattlePreset(d, d.encounterRules);
    d.encounterProgress.openingOpponent = { ...d.enemy };
  }
  d.enemy.stamina = d.enemy.staminaMax;
  d.player.stamina = d.player.staminaInitial;
  d.roundsThisBattle = 0;
  d.pendingLuckQueue = [];
  d.consecutiveServantHits = true;
  d.lastServantHit = null;
  if (d.log.length) _appendLog(d, t('battlesim236.log.reset_sep'));
  _appendLog(d, t('battlesim236.log.reset', { enemy: _enemyNameSafe(d) }));
  saveState();
  _renderAll();
}

// END EXTRACTED RULES
  return { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _effectiveSkill, _resetEncounterKnobs, _useEncounter, _setGroupSize, _settleEncounter, _swapGroupTarget, _runRound, _testLuck, _skipLuck, _useHolyWater, _allocateHolyWater, _resetBattle };
}
