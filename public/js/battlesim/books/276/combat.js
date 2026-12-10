// Combat rules and resolution; UI and persistence callbacks are injected.
export function createCombat(getContext) {
// BEGIN EXTRACTED RULES
function _ratioCol(ratio) {

  if (ratio <= -11) return 0;
  if (ratio <= -9) return 1;
  if (ratio <= -7) return 2;
  if (ratio <= -5) return 3;
  if (ratio <= -3) return 4;
  if (ratio <= -1) return 5;
  if (ratio === 0) return 6;
  if (ratio <= 2) return 7;
  if (ratio <= 4) return 8;
  if (ratio <= 6) return 9;
  if (ratio <= 8) return 10;
  if (ratio <= 10) return 11;
  return 12;
}

function _pickRow(pick) {
 return pick === 0 ? 9 : pick - 1; }

function _pick10() {
 return Math.floor(Math.random() * 10); }

function _enemyName(d) {
  const { t } = getContext();
 return d.enemy.name.trim() || t('battlesim.default_enemy'); }

function _enemyNameSafe(d) {
  const { _enemyName, escapeHtml } = getContext();
 return escapeHtml(_enemyName(d)); }

function _effectiveSkill(d) {
  const rules = d.enemy.rules ?? {};
  const openingModifier = d.roundsThisBattle < (rules.openingRounds ?? 0) ? rules.openingSkillModifier : 0;
  const delayedModifier = rules.delayedSkillModifier;
  const delayedBonus = delayedModifier && d.roundsThisBattle + 1 >= delayedModifier.round
    ? delayedModifier.value : 0;
  const weaponBonus = d.roundsThisBattle < (rules.unarmedRounds ?? 0) ? 0 : d.weaponBonus;
  return d.combatSkill + d.attackModifier + weaponBonus + (rules.skillModifier ?? 0) + (openingModifier ?? 0) + delayedBonus;
}

function canResolve(d) {
  return Boolean(d && d.rolled && d.endurance > 0 && d.enemy.endurance > 0 && !d.encounterResolved);
}

function canEvade(d) {
  if (!canResolve(d) || d.enemy.rules?.canEvade !== true) return false;
  const { earliestEvasionRound = 0, latestEvasionRound = Infinity } = d.enemy.rules;
  return d.roundsThisBattle >= earliestEvasionRound && d.roundsThisBattle < latestEvasionRound;
}

function finishEvasion(d) {
  const { _appendLog, _checkBattleEnd, _renderAll, saveState, t } = getContext();
  d.encounterResolved = true;
  if (d.endurance > 0) _appendLog(d, t('battlesim276.log.evaded'));
  else _checkBattleEnd(d);
  saveState();
  _renderAll();
}

function _runRound() {
  const d = getContext()._data();
  if (canResolve(d)) resolveRound(d, false);
}

function _evade() {
  const d = getContext()._data();
  if (!canEvade(d)) return;
  if (d.roundsThisBattle === 0) finishEvasion(d);
  else resolveRound(d, true);
}

function resolveRound(d, evading) {
  const { COMBAT_TABLE, _appendLog, _checkBattleEnd, _enemyNameSafe, _pick10, _pickRow, _ratioCol, _recordOutcome, _renderAll, saveState, t } = getContext();
  d.ratio = _effectiveSkill(d) - d.enemy.skill;
  d.roundsThisBattle++;

  const pick = _pick10();
  const col = _ratioCol(d.ratio);
  const [rolledEnemyLoss, rolledPlayerLoss] = COMBAT_TABLE[_pickRow(pick)][col];
  const rules = d.enemy.rules ?? {};
  const enemyLoss = evading || d.roundsThisBattle <= (rules.preventEnemyLossRounds ?? 0) ? 0 : rolledEnemyLoss;
  const playerLoss = d.roundsThisBattle <= (rules.preventPlayerLossRounds ?? 0) ? 0 : rolledPlayerLoss;
  _appendLog(d, t('battlesim276.log.round', { round: d.roundsThisBattle, ratio: d.ratio, pick }));

  if (!evading && rules.singleExchange === 'compareEnduranceLosses') {
    const enemyDamage = enemyLoss === 'K' ? Infinity : enemyLoss;
    const playerDamage = playerLoss === 'K' ? Infinity : playerLoss;
    d.encounterResolved = true;
    if (enemyDamage > playerDamage) {
      d.endurance = Math.max(0, d.endurance - playerDamage);
      d.enemy.endurance = 0;
      _appendLog(d, t('battlesim276.log.snake_win', { endurance: d.endurance }));
      _recordOutcome(d, d.endurance > 0 ? 'win' : 'loss');
    } else if (playerDamage > enemyDamage) {
      _appendLog(d, t('battlesim276.log.snake_bite'));
      _recordOutcome(d, 'loss');
    } else {
      _appendLog(d, t('battlesim276.log.snake_tie'));
    }
  } else {
    d.enemy.endurance = enemyLoss === 'K' ? 0 : Math.max(0, d.enemy.endurance - enemyLoss);
    d.endurance = playerLoss === 'K' ? 0 : Math.max(0, d.endurance - playerLoss);
    _appendLog(d, t('battlesim276.log.result', {
      enemy: _enemyNameSafe(d),
      enemyLoss: enemyLoss === 'K' ? t('battlesim276.log.k_word') : enemyLoss,
      enemyEndurance: d.enemy.endurance, enemyEnduranceMax: d.enemy.enduranceMax,
      playerLoss: playerLoss === 'K' ? t('battlesim276.log.k_word') : playerLoss,
      endurance: d.endurance, enduranceMax: d.enduranceInitial,
    }));
    if (!evading) {
      if (d.endurance > 0 && d.enemy.endurance > 0 && d.roundsThisBattle === rules.roundLimit) {
        d.encounterResolved = true;
        _appendLog(d, t('battlesim276.log.round_limit', { round: rules.roundLimit }));
      } else {
        _checkBattleEnd(d);
      }
    }
  }
  d.ratio = _effectiveSkill(d) - d.enemy.skill;
  if (evading) {
    finishEvasion(d);
    return;
  }
  saveState();
  _renderAll();
}

function _checkBattleEnd(d) {
  const { SVG_SKULL, SVG_TROPHY, _appendLog, _enemyNameSafe, _recordOutcome, t } = getContext();

  if (d.endurance <= 0) {
    _appendLog(d, t('battlesim276.log.fallen', { skull: SVG_SKULL }));
    _recordOutcome(d, 'loss');
  } else if (d.enemy.endurance <= 0 && d.enemy.nextEnemy) {
    _appendLog(d, t('battlesim276.log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) }));
    d.enemy = { ...d.enemy.nextEnemy };
    _appendLog(d, t('battlesim276.log.next_enemy', { enemy: _enemyNameSafe(d) }));
  } else if (d.enemy.endurance <= 0) {
    _appendLog(d, t('battlesim276.log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) }));
    _recordOutcome(d, 'win');
  }
}

function _resetBattle() {
  const { _appendLog, _data, _enemyNameSafe, _renderAll, saveState, t } = getContext();

  const d = _data();
  if (!d) return;
  d.roundsThisBattle = 0;
  d.encounterResolved = false;
  if (d.startingEnemy) d.enemy = { ...d.startingEnemy };
  d.enemy.endurance = d.enemy.enduranceMax;
  d.endurance = d.enduranceInitial;
  d.ratio = _effectiveSkill(d) - d.enemy.skill;
  if (d.log.length) _appendLog(d, t('battlesim276.log.reset_sep'));
  _appendLog(d, t('battlesim276.log.reset', { enemy: _enemyNameSafe(d) }));
  saveState();
  _renderAll();
}

// END EXTRACTED RULES
  return { _ratioCol, _pickRow, _pick10, _enemyName, _enemyNameSafe, _effectiveSkill, _runRound, _evade, _checkBattleEnd, _resetBattle, canEvade };
}
