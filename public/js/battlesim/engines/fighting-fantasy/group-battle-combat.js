// Combat rules and resolution; UI and persistence callbacks are injected.
function freshEncounterProgress(preset, enemy) {
  const progress = { enemyHits: 0, enemyAttackBoost: 0, stopped: false };
  if (preset.group) {
    progress.opponents = preset.group.opponents.map(opponent => ({
      name: opponent.name, skill: opponent.skill, stamina: opponent.stamina, staminaMax: opponent.stamina,
    }));
    progress.openingOpponent = { ...enemy };
    progress.roundLimit = preset.group.openingRounds || preset.roundLimit;
  }
  return progress;
}

export function canSwapGroupTarget(battle) {
  return battle.encounterRules?.group?.simultaneous && !battle.encounterProgress?.stopped
    && battle.player.stamina > 0 && !battle.pendingLuckQueue.length
    && battle.enemy.stamina > 0 && battle.encounterProgress?.opponents?.[0]?.stamina > 0;
}

export function applyGroupBattlePreset(battle, preset) {
  delete battle.encounterRules;
  delete battle.encounterProgress;
  if (!preset || typeof preset !== 'object') return;
  battle.encounterRules = preset;
  battle.encounterProgress = freshEncounterProgress(preset, battle.enemy);
  if (Number.isInteger(preset.attackModifier)) battle.player.attackModifier = preset.attackModifier;
  if (Number.isInteger(preset.enemyWoundDamage) && preset.enemyWoundDamage > 0) {
    battle.player.enemyWoundDamage = preset.enemyWoundDamage;
  }
}

export function createCombat(getContext) {
// BEGIN EXTRACTED RULES
function _emptySideEnemy() {
 return { name: '', skill: 0, staminaMax: 0 }; }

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

function _sideEnemyNameSafe(d, idx) {
  const { escapeHtml, t } = getContext();
 return escapeHtml((d.sideEnemies[idx] && d.sideEnemies[idx].name.trim()) || t('ui.extra_attacker_default', { n: idx + 1 })); }

function _enemyDefeated(d) {
 return d.enemy.staminaMax > 0 && d.enemy.stamina <= (d.player.enemyDefeatThreshold || 0); }

function _resetEncounterKnobs(d) {
  const { MAX_EXTRA_ATTACKERS, _emptySideEnemy } = getContext();

  d.player.attackModifier = 0;
  d.player.enemyWoundDamage = 2;
  d.player.playerWoundDamage = 2;
  d.player.enemyAutoWinFirstRound = false;
  d.player.enemyDefeatThreshold = 0;
  d.extraAttackers = 0;
  d.sideEnemies = Array.from({ length: MAX_EXTRA_ATTACKERS }, () => _emptySideEnemy());
}

function _finishGroupRound(d) {
  const { _appendLog, _enemyDefeated, _enemyNameSafe, _recordOutcome, SVG_SKULL, SVG_TROPHY, t } = getContext();
  const progress = d.encounterProgress;
  const { reserveRounds } = d.encounterRules.group;
  if (progress.stopped || d.pendingLuckQueue.length) return;
  if (d.player.stamina <= 0) {
    _appendLog(d, t('log.fallen', { skull: SVG_SKULL }));
    _recordOutcome(d, 'loss');
    progress.stopped = true;
  } else if (_enemyDefeated(d) && !progress.opponents.length && !reserveRounds) {
    _appendLog(d, t('log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) }));
    _recordOutcome(d, 'win');
    progress.stopped = true;
  } else if (_enemyDefeated(d) && progress.opponents.length
      && (reserveRounds || !progress.roundLimit || d.roundsThisBattle < progress.roundLimit)) {
    _appendLog(d, t('log.opponent_down', { enemy: _enemyNameSafe(d) }));
    d.enemy = progress.opponents.shift();
    if (reserveRounds) progress.roundLimit = d.roundsThisBattle + reserveRounds;
  } else if (progress.roundLimit && d.roundsThisBattle >= progress.roundLimit) {
    progress.stopped = true;
    _appendLog(d, t('status.encounter_complete'));
  }
}

function _swapGroupTarget() {
  const { _data, _renderAll, saveState } = getContext();
  const d = _data();
  if (!d || !canSwapGroupTarget(d)) return;
  const opponents = d.encounterProgress.opponents;
  [d.enemy, opponents[0]] = [opponents[0], d.enemy];
  saveState();
  _renderAll();
}

function _escapeGroup() {
  const { _data, _renderAll, _appendLog, saveState, t } = getContext();
  const d = _data();
  if (!d?.encounterProgress?.canEscape || d.encounterProgress.stopped || d.pendingLuckQueue.length) return;
  d.encounterProgress.stopped = true;
  _appendLog(d, t('log.escaped_group'));
  saveState();
  _renderAll();
}

function _runRound() {
  const { MAX_EXTRA_ATTACKERS, SIDE_WOUND_DMG, SVG_SKULL, SVG_TROPHY, _appendLog, _data, _enemyDefeated, _enemyNameSafe, _notReady, _recordOutcome, _renderAll, _roll2d6, _sideEnemyNameSafe, escapeHtml, saveState, t } = getContext();

  const d = _data();
  if (!d || _notReady(d) || d.player.stamina <= 0 || _enemyDefeated(d) || d.pendingLuckQueue.length
      || d.encounterProgress?.stopped) return;
  const isFirstRound = d.roundsThisBattle === 0;
  const rules = d.encounterRules || {};
  const progress = d.encounterProgress;
  const group = rules.group;
  const startingStamina = d.player.stamina;
  const restrained = rules.openingRestraint && !progress.escapedRestraint;
  if (isFirstRound && rules.mirrorPlayerSkill) {
    d.enemy.skill = d.player.skill;
    if (rules.mirrorPlayerStamina) {
      d.enemy.stamina = d.enemy.staminaMax = d.player.stamina;
    }
  }
  const enemyAttackBoost = progress?.enemyAttackBoost || 0;
  const automaticOpening = isFirstRound && d.player.enemyAutoWinFirstRound;
  let playerRoll;
  if (!automaticOpening) {
    const resumedRoll = progress?.resumedPlayerRoll;
    playerRoll = resumedRoll ?? _roll2d6();
    if (resumedRoll != null) delete progress.resumedPlayerRoll;
    if (rules.disarmOnDoubleOne && resumedRoll == null && playerRoll === 2) {
      if (d.player.luck > 0) {
        d.pendingLuckQueue.push({ kind: 'avoid-disarm', playerRoll });
      } else {
        progress.stopped = true;
        _appendLog(d, t('log.disarmed'));
      }
      saveState();
      _renderAll();
      return;
    }
  }
  if (progress) progress.enemyAttackBoost = 0;
  d.roundsThisBattle++;

  const enemyWoundDmg = Math.max(1, d.player.enemyWoundDamage || 2);
  const playerWoundDmg = Math.max(1, d.player.playerWoundDamage || 2);

  let playerWins = false, tie = false;
  if (automaticOpening) {
    playerWins = false;
    _appendLog(d, t('log.enemy_firststrike', { enemy: _enemyNameSafe(d) }));
  } else {
    const playerAS = playerRoll + d.player.skill + (d.player.attackModifier || 0);
    const enemyAS  = _roll2d6() + d.enemy.skill + enemyAttackBoost;
    _appendLog(d, t('log.round', { round: d.roundsThisBattle, playerAS, enemy: _enemyNameSafe(d), enemyAS }));
    if (playerAS === enemyAS) tie = true;
    else playerWins = playerAS > enemyAS;
  }

  if (tie) {
    _appendLog(d, t('log.both_avoided'));
  } else if (playerWins) {
    if (restrained) {
      progress.escapedRestraint = true;
      _appendLog(d, t('log.escaped_restraint'));
    } else if (rules.untouchable || (isFirstRound && rules.openingParryOnly)) {
      _appendLog(d, t('log.parry_only'));
    } else {
      d.enemy.stamina = Math.max(0, d.enemy.stamina - playerWoundDmg);
      _appendLog(d, t('log.you_wound', { enemy: _enemyNameSafe(d), n: playerWoundDmg, stamina: d.enemy.stamina, staminaMax: d.enemy.staminaMax }));
      if (!_enemyDefeated(d) && !rules.stopOnPlayerHit) d.pendingLuckQueue.push({ kind: 'player-hit' });
    }
  } else {
    d.player.stamina = Math.max(0, d.player.stamina - enemyWoundDmg);
    _appendLog(d, t('log.enemy_wounds', { enemy: _enemyNameSafe(d), n: enemyWoundDmg, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    if (progress) {
      progress.enemyHits++;
      progress.enemyAttackBoost = rules.nextEnemyAttackBoost || 0;
    }
    if (rules.enemyHitLuckLoss) d.player.luck = Math.max(0, d.player.luck - rules.enemyHitLuckLoss);
    if (d.player.stamina > 0 && !restrained && !rules.untouchable && !rules.stopOnEnemyHit
        && !(rules.enemyHitLimit && progress?.enemyHits >= rules.enemyHitLimit)) {
      d.pendingLuckQueue.push({ kind: 'enemy-hit' });
    }
  }

  // Each simultaneous attacker rolls independently. Only the chosen target can be wounded.
  const sides = group ? (group.simultaneous ? progress.opponents : []) : d.sideEnemies;
  const sideCount = group ? sides.length : Math.min(d.extraAttackers, MAX_EXTRA_ATTACKERS);
  for (let i = 0; i < sideCount && d.player.stamina > 0; i++) {
    const side = sides[i];
    if (!side || side.staminaMax <= 0) continue;
    const name = group ? escapeHtml(side.name) : _sideEnemyNameSafe(d, i);
    const sidePlayerAS = _roll2d6() + d.player.skill + (d.player.attackModifier || 0);
    const sideAS = _roll2d6() + side.skill;
    _appendLog(d, t('log.side_round', { enemy: name, playerAS: sidePlayerAS, enemyAS: sideAS }));
    if (sideAS > sidePlayerAS) {
      d.player.stamina = Math.max(0, d.player.stamina - SIDE_WOUND_DMG);
      _appendLog(d, t('log.side_wounds', { enemy: name, n: SIDE_WOUND_DMG, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
      if (d.player.stamina > 0) d.pendingLuckQueue.push({ kind: 'side-hit', idx: i, ...(group ? { name: side.name } : {}) });
    } else {
      _appendLog(d, t('log.side_fend', { enemy: name }));
    }
  }

  if (group) {
    progress.canEscape = Boolean(group.escapeWhenUnhurt && d.player.stamina === startingStamina);
    if (d.player.stamina <= 0) d.pendingLuckQueue = [];
    _finishGroupRound(d);
  } else if (_enemyDefeated(d)) {
    _appendLog(d, t('log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) }));
    _recordOutcome(d, 'win');
  } else if (d.player.stamina <= 0) {
    _appendLog(d, t('log.fallen', { skull: SVG_SKULL }));
    _recordOutcome(d, 'loss');
    d.pendingLuckQueue = [];
  } else if (progress && (
    (rules.roundLimit && d.roundsThisBattle >= rules.roundLimit)
    || (rules.stopOnPlayerHit && playerWins)
    || (rules.stopOnEnemyHit && !tie && !playerWins)
    || (rules.enemyHitLimit && progress.enemyHits >= rules.enemyHitLimit)
  )) {
    progress.stopped = true;
    _appendLog(d, t('status.encounter_complete'));
  }

  saveState();
  _renderAll();
}

function _testLuck() {
  const { SVG_SKULL, SVG_TROPHY, _appendLog, _data, _enemyDefeated, _enemyNameSafe, _recordOutcome, _renderAll, _roll2d6, _sideEnemyNameSafe, escapeHtml, saveState, t } = getContext();

  const d = _data();
  if (!d?.pendingLuckQueue.length || (d.player.luck <= 0 && d.pendingLuckQueue[0].kind !== 'avoid-disarm')) return;
  const event = d.pendingLuckQueue.shift();
  const roll  = _roll2d6();
  const lucky = roll <= d.player.luck;
  d.player.luck = Math.max(0, d.player.luck - 1);
  if (event.kind === 'avoid-disarm') {
    if (lucky) {
      d.encounterProgress.resumedPlayerRoll = event.playerRoll;
      _appendLog(d, t('log.avoided_disarm', { roll }));
      _runRound();
      return;
    }
    d.encounterProgress.stopped = true;
    _appendLog(d, t('log.disarmed'));
  } else if (event.kind === 'player-hit') {
    const extra = Math.max(1, d.player.playerWoundDamage || 2);
    if (lucky) {
      d.enemy.stamina = Math.max(0, d.enemy.stamina - extra);
      _appendLog(d, t('log.luck_player_hit_lucky', { roll, enemy: _enemyNameSafe(d), stamina: d.enemy.stamina, staminaMax: d.enemy.staminaMax }));
    } else {
      d.enemy.stamina = Math.min(d.enemy.staminaMax, d.enemy.stamina + 1);
      _appendLog(d, t('log.luck_player_hit_unlucky', { roll, enemy: _enemyNameSafe(d), stamina: d.enemy.stamina, staminaMax: d.enemy.staminaMax }));
    }
    if (!d.encounterRules?.group && _enemyDefeated(d)) { _appendLog(d, t('log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) })); _recordOutcome(d, 'win'); }
  } else {
    const source = event.name ? escapeHtml(event.name) : event.kind === 'side-hit' ? _sideEnemyNameSafe(d, event.idx) : _enemyNameSafe(d);
    if (lucky) {
      d.player.stamina = Math.min(d.player.staminaInitial, d.player.stamina + 1);
      _appendLog(d, t('log.luck_hit_lucky', { roll, source, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    } else {
      d.player.stamina = Math.max(0, d.player.stamina - 1);
      _appendLog(d, t('log.luck_hit_unlucky', { roll, source, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    }
    if (d.player.stamina <= 0) {
      d.pendingLuckQueue = [];
      if (!d.encounterRules?.group) {
        _appendLog(d, t('log.fallen', { skull: SVG_SKULL }));
        _recordOutcome(d, 'loss');
      }
    }
  }
  if (d.encounterRules?.group) _finishGroupRound(d);
  saveState();
  _renderAll();
}

function _skipLuck() {
  const { _data, _renderAll, saveState } = getContext();

  const d = _data();
  if (!d || !d.pendingLuckQueue.length || d.pendingLuckQueue[0].kind === 'avoid-disarm') return;
  d.pendingLuckQueue.shift();
  if (d.encounterRules?.group) _finishGroupRound(d);
  saveState();
  _renderAll();
}

function _resetBattle() {
  const { _appendLog, _data, _enemyNameSafe, _renderAll, saveState, t } = getContext();

  const d = _data();
  if (!d) return;
  if (d.encounterProgress?.openingOpponent) d.enemy = { ...d.encounterProgress.openingOpponent };
  d.enemy.stamina = d.enemy.staminaMax;
  d.player.stamina = d.player.staminaInitial;
  d.roundsThisBattle = 0;
  d.pendingLuckQueue = [];
  if (d.encounterProgress) {
    d.encounterProgress = freshEncounterProgress(d.encounterRules, d.enemy);
  }
  if (d.log.length) _appendLog(d, t('log.reset_sep'));
  _appendLog(d, t('log.reset', { enemy: _enemyNameSafe(d) }));
  saveState();
  _renderAll();
}

// END EXTRACTED RULES
  return { _emptySideEnemy, _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _sideEnemyNameSafe, _enemyDefeated, _resetEncounterKnobs, _runRound, _testLuck, _skipLuck, _resetBattle, _swapGroupTarget, _escapeGroup };
}
