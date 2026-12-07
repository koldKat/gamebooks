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

function _secondName(d) {
  const { t } = getContext();
 return d.secondEnemy.name.trim() || t('battlesim237.ui.second_default'); }

function _secondNameSafe(d) {
  const { _secondName, escapeHtml } = getContext();
 return escapeHtml(_secondName(d)); }

function _resetEncounterKnobs(d) {

  // New encounters opt in; loading or resetting a saved fight does not.
  d.correctedCombatRules = true;
  delete d.encounter;
  d.player.attackModifier = 0;
  d.player.yourDamage = 2;
  d.player.enemyDamage = 2;
  d.secondEnemy.active = false;
  d.secondEnemy.name = '';
  d.secondEnemy.skill = 0;
  d.secondEnemy.stamina = 0;
  d.secondEnemy.staminaMax = 0;
  d.secondEnemy.target = 'enemy';
}

function _useEncounter(d, row) {
  const { _resetEncounterKnobs } = getContext();
  _resetEncounterKnobs(d);
  const preset = row.stats?.masterOfChaos;
  const rules = preset?.rules;
  const stamina = row.hp ?? (rules?.subdueConsecutive ? 1 : 0);
  Object.assign(d.enemy, { name: row.name, skill: row.attack ?? 0, stamina, staminaMax: stamina });
  d.roundsThisBattle = 0;
  d.pendingLuckQueue = [];
  if (!rules) return;
  d.encounter = { section: preset.section, rules, hits: 0, consecutive: 0 };
  d.player.attackModifier = rules.attackModifier ?? 0;
  if (rules.pair) {
    const { name, skill, stamina: partnerStamina } = rules.pair;
    Object.assign(d.secondEnemy, { active: true, name, skill, stamina: partnerStamina, staminaMax: partnerStamina });
  }
}

function _continueAt(d, section) {
  const { _appendLog, t } = getContext();
  d.encounter.destination = section;
  d.pendingLuckQueue = [];
  _appendLog(d, t('battlesim237.status.continue', { section }));
}

function _encounterRoundHazard(d) {
  const { _appendLog, _roll1d6, t } = getContext();
  const encounter = d.encounter;
  const selected = encounter?.rules.options?.find(option => option.key === encounter.option);
  if (d.roundsThisBattle === 1 && selected?.initialDamage) {
    d.player.stamina = Math.max(0, d.player.stamina - selected.initialDamage);
    _appendLog(d, t('battlesim237.log.round_damage', { n: selected.initialDamage, stamina: d.player.stamina }));
  }
  const rule = d.encounter?.rules.roundRoll;
  if (!rule || _roll1d6() > rule.max) return;
  d.player.stamina = Math.max(0, d.player.stamina - rule.damage);
  _appendLog(d, t('battlesim237.log.round_damage', { n: rule.damage, stamina: d.player.stamina }));
}

function _bothAlive(d) {

  return d.player.stamina > 0 && (d.enemy.stamina > 0 || (d.secondEnemy.active && d.secondEnemy.stamina > 0));
}

function _runRound() {
  const { _appendLog, _bothAlive, _checkBattleEnd, _data, _encounterRoundHazard, _enemyNameSafe, _notReady, _renderAll, _roll2d6, _runThreeWayRound, _secondNameSafe, _singleStrike, saveState, t } = getContext();

  const d = _data();
  if (!d || _notReady(d) || !_bothAlive(d) || d.pendingLuckQueue.length || d.encounter?.finished || d.encounter?.destination) return;
  if (d.encounter?.rules.options?.length && !d.encounter.option) return;
  d.roundsThisBattle++;
  _encounterRoundHazard(d);

  if (d.player.stamina <= 0) {
    _checkBattleEnd(d);
    saveState();
    _renderAll();
    return;
  }
  if (d.encounter?.rules.ally || (d.encounter?.rules.mode !== 'sequential' && d.secondEnemy.active && d.secondEnemy.stamina > 0 && d.enemy.stamina > 0)) {
    _runThreeWayRound(d);
  } else {
    // Use single-enemy combat after one paired enemy falls or for sequential fights.
    const target = d.enemy.stamina > 0 ? d.enemy : d.secondEnemy;
    const targetName = d.enemy.stamina > 0 ? _enemyNameSafe(d) : _secondNameSafe(d);
    const playerAS = _roll2d6() + d.player.skill + (d.player.attackModifier || 0);
    const enemyAS  = _roll2d6() + target.skill;
    _appendLog(d, t('battlesim237.log.round', { round: d.roundsThisBattle, playerAS, enemy: targetName, enemyAS }));
    _singleStrike(d, target, targetName, playerAS, enemyAS);
  }

  _checkBattleEnd(d);
  saveState();
  _renderAll();
}

function _singleStrike(d, target, name, playerAS, enemyAS) {
  const { _appendLog, _roll1d6, _continueAt, t } = getContext();
  const encounter = d.encounter;
  const rules = encounter?.rules;
  if (rules?.subdueConsecutive) {
    encounter.consecutive = playerAS > enemyAS ? encounter.consecutive + 1 : 0;
    if (encounter.consecutive >= rules.subdueConsecutive) target.stamina = 0;
    if (playerAS > enemyAS) _appendLog(d, t('battlesim237.log.subdue', { n: encounter.consecutive, total: rules.subdueConsecutive }));
    if (playerAS > enemyAS) return;
  }
  if (playerAS === enemyAS) {
    _appendLog(d, t('battlesim237.log.both_avoided'));
    return;
  }
  if (playerAS > enemyAS) {
    const dmg = d.player.yourDamage;
    target.stamina = Math.max(0, target.stamina - dmg);
    _appendLog(d, t('battlesim237.log.you_wound', { enemy: name, n: dmg, stamina: target.stamina, staminaMax: target.staminaMax }));
    if (rules?.firstPlayerHit) {
      _continueAt(d, rules.firstPlayerHit);
      return;
    }
    if (target.stamina > 0) d.pendingLuckQueue.push({ kind: 'player-hit', on: target === d.enemy ? 'enemy' : 'second' });
    return;
  }
  if (rules?.enemyWinsSection || (rules?.firstEnemyWinSection && d.roundsThisBattle === 1)) {
    _continueAt(d, rules.enemyWinsSection || rules.firstEnemyWinSection);
    return;
  }
  let dmg = d.player.enemyDamage;
  if (rules?.openingHits && encounter.hits < rules.openingHits.count) dmg = rules.openingHits.damage;
  if (rules?.enemyRoll) {
    const roll = _roll1d6();
    const { min = 1, max, damage, otherwiseSection } = rules.enemyRoll;
    if (roll >= min && roll <= max) dmg = damage;
    else if (otherwiseSection) {
      _continueAt(d, otherwiseSection);
      return;
    }
  }
  if (encounter) encounter.hits++;
  d.player.stamina = Math.max(0, d.player.stamina - dmg);
  _appendLog(d, t('battlesim237.log.enemy_wounds', { enemy: name, n: dmg, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
  if (d.player.stamina > 0) d.pendingLuckQueue.push({ kind: 'enemy-hit' });
}

function _runThreeWayRound(d) {
  const { _appendLog, _enemyNameSafe, _roll2d6, _secondNameSafe, _singleStrike, t } = getContext();

  const playerAS = _roll2d6() + d.player.skill + (d.player.attackModifier || 0);
  const enemy1AS = _roll2d6() + d.enemy.skill;
  const ally = d.encounter?.rules.ally;
  const enemy2AS = _roll2d6() + (ally?.skill ?? d.secondEnemy.skill);
  _appendLog(d, t('battlesim237.log.round_three', {
    round: d.roundsThisBattle, playerAS,
    e1: _enemyNameSafe(d), e1AS: enemy1AS,
    e2: ally ? t('battlesim237.ui.ally') : _secondNameSafe(d), e2AS: enemy2AS,
  }));

  const highest = Math.max(playerAS, enemy1AS, enemy2AS);
  if (d.correctedCombatRules && [playerAS, enemy1AS, enemy2AS].filter(as => as === highest).length > 1) {
    _appendLog(d, t('battlesim237.log.highest_tied'));
    return;
  }
  if (ally) {
    if (enemy2AS === highest) {
      d.enemy.stamina = Math.max(0, d.enemy.stamina - 2);
      _appendLog(d, t('battlesim237.log.ally_hits', { enemy: _enemyNameSafe(d), stamina: d.enemy.stamina }));
    } else {
      _singleStrike(d, d.enemy, _enemyNameSafe(d), playerAS, enemy1AS);
    }
    return;
  }
  if (playerAS >= enemy1AS && playerAS >= enemy2AS) {
    const target = d.secondEnemy.target === 'second' ? d.secondEnemy : d.enemy;
    const targetName = d.secondEnemy.target === 'second' ? _secondNameSafe(d) : _enemyNameSafe(d);
    const dmg = d.player.yourDamage;
    target.stamina = Math.max(0, target.stamina - dmg);
    _appendLog(d, t('battlesim237.log.you_wound', { enemy: targetName, n: dmg, stamina: target.stamina, staminaMax: target.staminaMax }));
    if (target.stamina > 0) d.pendingLuckQueue.push({ kind: 'player-hit', on: d.secondEnemy.target === 'second' ? 'second' : 'enemy' });
  } else if (enemy1AS > enemy2AS) {
    const dmg = d.player.enemyDamage;
    d.player.stamina = Math.max(0, d.player.stamina - dmg);
    _appendLog(d, t('battlesim237.log.enemy_wounds', { enemy: _enemyNameSafe(d), n: dmg, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    if (d.player.stamina > 0) d.pendingLuckQueue.push({ kind: 'enemy-hit' });
  } else {
    const dmg = d.player.enemyDamage;
    d.player.stamina = Math.max(0, d.player.stamina - dmg);
    _appendLog(d, t('battlesim237.log.enemy_wounds', { enemy: _secondNameSafe(d), n: dmg, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    if (d.player.stamina > 0) d.pendingLuckQueue.push({ kind: 'enemy-hit' });
  }
}

function _checkBattleEnd(d) {
  const { SVG_SKULL, SVG_TROPHY, _appendLog, _continueAt, _enemyNameSafe, _recordOutcome, _secondNameSafe, t } = getContext();

  const encounter = d.encounter;
  if (encounter?.destination || encounter?.finished) return;
  const stop = encounter?.rules.stop;
  if (stop && d.player.stamina > 0 && !d.pendingLuckQueue.length &&
      ((stop.enemy != null && d.enemy.stamina <= stop.enemy && (!stop.enemyAlive || d.enemy.stamina > 0)) ||
       (stop.player != null && d.player.stamina <= stop.player))) {
    _continueAt(d, stop.section);
    return;
  }

  if (d.enemy.stamina <= 0 && (!d.secondEnemy.active || d.secondEnemy.stamina <= 0)) {
    _appendLog(d, t('battlesim237.log.defeated', { trophy: SVG_TROPHY, enemy: d.secondEnemy.active ? `${_enemyNameSafe(d)} & ${_secondNameSafe(d)}` : _enemyNameSafe(d) }));
    _recordOutcome(d, 'win');
    if (encounter) encounter.finished = true;
  } else if (d.player.stamina <= 0) {
    _appendLog(d, t('battlesim237.log.fallen', { skull: SVG_SKULL }));
    _recordOutcome(d, 'loss');
    if (encounter) encounter.finished = true;
    d.pendingLuckQueue = [];
  }
}

function _testLuck() {
  const { _appendLog, _checkBattleEnd, _data, _enemyNameSafe, _renderAll, _roll2d6, _secondNameSafe, saveState, t } = getContext();

  const d = _data();
  if (!d || !d.pendingLuckQueue.length || d.player.luck <= 0) return;
  const event = d.pendingLuckQueue.shift();
  const roll  = _roll2d6();
  const lucky = roll <= d.player.luck;
  d.player.luck = Math.max(0, d.player.luck - 1);
  if (event.kind === 'player-hit') {
    const target = event.on === 'second' ? d.secondEnemy : d.enemy;
    const targetName = event.on === 'second' ? _secondNameSafe(d) : _enemyNameSafe(d);
    if (lucky) {
      target.stamina = Math.max(0, target.stamina - (d.correctedCombatRules ? 2 : 1));
      _appendLog(d, t('battlesim237.log.luck_player_hit_lucky', { roll, enemy: targetName, stamina: target.stamina, staminaMax: target.staminaMax }));
    } else {
      target.stamina = Math.min(target.staminaMax, target.stamina + 1);
      _appendLog(d, t('battlesim237.log.luck_player_hit_unlucky', { roll, enemy: targetName, stamina: target.stamina, staminaMax: target.staminaMax }));
    }
  } else {
    if (lucky) {
      d.player.stamina = Math.min(d.player.staminaInitial, d.player.stamina + 1);
      _appendLog(d, t('battlesim237.log.luck_hit_lucky', { roll, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    } else {
      d.player.stamina = Math.max(0, d.player.stamina - 1);
      _appendLog(d, t('battlesim237.log.luck_hit_unlucky', { roll, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
    }
  }
  _checkBattleEnd(d);
  saveState();
  _renderAll();
}

function _skipLuck() {
  const { _checkBattleEnd, _data, _renderAll, saveState } = getContext();

  const d = _data();
  if (!d || !d.pendingLuckQueue.length) return;
  d.pendingLuckQueue.shift();
  if (d.encounter) _checkBattleEnd(d);
  saveState();
  _renderAll();
}

function _resetBattle() {
  const { _appendLog, _data, _enemyNameSafe, _renderAll, saveState, t } = getContext();

  const d = _data();
  if (!d) return;
  d.enemy.stamina = d.enemy.staminaMax;
  if (d.secondEnemy.active) d.secondEnemy.stamina = d.secondEnemy.staminaMax;
  d.player.stamina = d.player.staminaInitial;
  d.roundsThisBattle = 0;
  d.pendingLuckQueue = [];
  if (d.encounter) {
    const { section, rules } = d.encounter;
    d.encounter = { section, rules, hits: 0, consecutive: 0, option: d.encounter.option };
  }
  if (d.log.length) _appendLog(d, t('battlesim237.log.reset_sep'));
  _appendLog(d, t('battlesim237.log.reset', { enemy: _enemyNameSafe(d) }));
  saveState();
  _renderAll();
}

// END EXTRACTED RULES
  return { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _secondName, _secondNameSafe, _resetEncounterKnobs, _useEncounter, _bothAlive, _runRound, _runThreeWayRound, _checkBattleEnd, _testLuck, _skipLuck, _resetBattle, _encounterRoundHazard, _continueAt, _singleStrike };
}
