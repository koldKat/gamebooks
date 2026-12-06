// Combat rules and resolution; UI and persistence callbacks are injected.
export function createCombat(getContext) {
// BEGIN EXTRACTED RULES
function _roll2d6() {
 return 2 + Math.floor(Math.random() * 6) + Math.floor(Math.random() * 6); }

function _roll1d6() {
 return 1 + Math.floor(Math.random() * 6); }

function _activeSide(d) {
  const ship = d.mode === 'ship';
  const primary = ship ? d.enemyShip : d.enemy;
  const group = ship ? d.shipGroup : d.personGroup;
  const targetKey = ship ? 'shipTarget' : 'personTarget';
  const foeHp = ship ? 'shields' : 'stamina';
  const foeHpMax = ship ? 'shieldsMax' : 'staminaMax';
  const foes = [primary, ...(group || [])].filter(actor => actor[foeHpMax] > 0);
  const livingFoes = foes.filter(actor => !_isDefeated(d, actor, foeHp));
  const selected = d.mode !== 'handtohand' ? foes[d[targetKey]] : null;
  const foe = livingFoes.includes(selected) ? selected : livingFoes[0] || primary;
  return {
    self: ship ? d.ship : d.player, foe, foes, livingFoes, targetKey,
    selfAtk: ship ? 'weaponsStrength' : 'skill', foeAtk: ship ? 'weaponsStrength' : 'skill',
    selfHp: foeHp, foeHp, foeHpMax, roundsKey: ship ? 'roundsShip' : 'roundsPerson',
    dmg: ship ? 1 : d.mode === 'blaster' ? (d.automaticBlaster ? 6 : 4) : 2,
  };
}

function _selfMaxHp(d, side) {

  return d.mode === 'ship' ? d.ship.shieldsInitial : d.player.staminaInitial;
}

function _isDefeated(d, actor, hp) {
  return d.mode === 'ship' && d.shipCombatRulesVersion === 2
    ? actor.destroyed === true : actor[hp] <= 0;
}

function _startShipFight(d) {
  d.shipCombatRulesVersion = 2;
  d.ship.destroyed = false;
  d.enemyShip.destroyed = false;
  for (const foe of d.shipGroup || []) foe.destroyed = false;
  d.roundsShip = 0;
}

function _damageShip(d, ship, damage, instant = false) {
  if (d.shipCombatRulesVersion === 2 && (instant || ship.shields <= 0)) ship.destroyed = true;
  ship.shields = Math.max(0, ship.shields - damage);
}

function _foeName(d, foe = _activeSide(d).foe) {
  const { t } = getContext();

  return foe.name.trim() || t('battlesim.default_enemy');
}

function _foeNameSafe(d, foe) {
  const { _foeName, escapeHtml } = getContext();
 return escapeHtml(_foeName(d, foe)); }

function _runRound(missileIndex = null) {
  const { _activeSide, _appendLog, _checkOutcome, _data, _foeNameSafe, _notReady, _renderAll, _roll2d6, _selfMaxHp, saveState, t } = getContext();

  const d = _data();
  if (!d || _notReady(d)) return;
  const side = _activeSide(d);
  if (!side.livingFoes.length || _isDefeated(d, side.self, side.selfHp)) return;
  const missileTarget = missileIndex === null ? null : side.foes[missileIndex];
  if (missileIndex !== null && (d.mode !== 'ship' || d.ship.smartMissiles <= 0 || !side.livingFoes.includes(missileTarget)
      || (side.livingFoes.length > 1 && missileTarget === side.foe))) return;
  if (missileTarget) _launchMissile(d, missileTarget);
  d[side.roundsKey]++;

  if (d.mode === 'handtohand') {
    const enemy = _foeNameSafe(d, side.foe);
    const playerAS = _roll2d6() + side.self[side.selfAtk];
    const enemyAS  = _roll2d6() + side.foe[side.foeAtk];
    _appendLog(d, t('battlesim211.log.round', { round: d[side.roundsKey], playerAS, enemy, enemyAS }));
    if (playerAS === enemyAS) {
      _appendLog(d, t('battlesim211.log.both_avoided'));
    } else if (playerAS > enemyAS) {
      side.foe[side.foeHp] = Math.max(0, side.foe[side.foeHp] - side.dmg);
      _appendLog(d, t('battlesim211.log.you_wound', { enemy, dmg: side.dmg, hp: side.foe[side.foeHp], hpMax: side.foe[side.foeHpMax] }));
    } else {
      const before = side.self[side.selfHp];
      side.self[side.selfHp] = Math.max(0, side.self[side.selfHp] - side.dmg);
      if (d.personDamageTemporary) {
        d.personTemporaryDamage = (d.personTemporaryDamage ?? 0) + before - side.self[side.selfHp];
      }
      _appendLog(d, t('battlesim211.log.enemy_wounds', { enemy, dmg: side.dmg, hp: side.self[side.selfHp], hpMax: _selfMaxHp(d, side) }));
    }
  } else {
    // Blaster / Ship: independent rolls, not opposed - you roll against your
    // own stat, then (if the foe survived) they roll against theirs.
    const label = t(d.mode === 'ship' ? 'battlesim211.ui.shields' : 'battlesim211.ui.stamina');
    const atkLabel = side.selfAtk === 'weaponsStrength' ? t('battlesim211.ui.weapons_strength') : t('battlesim211.ui.skill');
    if (side.foe !== missileTarget) {
      const selfRoll = _roll2d6();
      if (selfRoll < side.self[side.selfAtk]) {
        if (d.mode === 'ship') _damageShip(d, side.foe, side.dmg);
        else side.foe[side.foeHp] = Math.max(0, side.foe[side.foeHp] - side.dmg);
        _appendLog(d, t('battlesim211.log.self_roll_hit', { round: d[side.roundsKey], roll: selfRoll, atkLabel, atk: side.self[side.selfAtk], enemy: _foeNameSafe(d, side.foe), label, hp: side.foe[side.foeHp], hpMax: side.foe[side.foeHpMax] }));
      } else {
        _appendLog(d, t('battlesim211.log.self_roll_miss', { round: d[side.roundsKey], roll: selfRoll, atkLabel, atk: side.self[side.selfAtk] }));
      }
    }
    for (const foe of side.livingFoes) {
      if (_isDefeated(d, foe, side.foeHp)) continue;
      const enemy = _foeNameSafe(d, foe);
      const foeRoll = _roll2d6();
      if (foeRoll < foe[side.foeAtk]) {
        if (d.mode === 'ship') _damageShip(d, side.self, side.dmg);
        else side.self[side.selfHp] = Math.max(0, side.self[side.selfHp] - (foe.blasterDamage ?? 4));
        _appendLog(d, t('battlesim211.log.foe_roll_hit', { enemy, roll: foeRoll, atkLabel, atk: foe[side.foeAtk], label, hp: side.self[side.selfHp], hpMax: _selfMaxHp(d, side) }));
      } else {
        _appendLog(d, t('battlesim211.log.foe_roll_miss', { enemy, roll: foeRoll, atkLabel, atk: foe[side.foeAtk] }));
      }
    }
  }

  _checkOutcome(d, side);
  saveState();
  _renderAll();
}

function _checkOutcome(d, side) {
  const { SVG_SKULL, SVG_TROPHY, _appendLog, _foeNameSafe, _recordOutcome, t } = getContext();

  if (side.foes.every(foe => _isDefeated(d, foe, side.foeHp))) {
    if (d.mode === 'handtohand' && d.personDamageTemporary && d.personTemporaryDamage > 0) {
      d.player.stamina = Math.min(d.player.staminaInitial, d.player.stamina + d.personTemporaryDamage);
      d.personTemporaryDamage = 0;
      _appendLog(d, t('battlesim211.log.temporary_recovery', { hp: d.player.stamina }));
    }
    const enemy = side.foes.map(foe => _foeNameSafe(d, foe)).join(', ');
    _appendLog(d, d.mode === 'ship'
      ? t('battlesim211.log.defeated_destroyed', { trophy: SVG_TROPHY, enemy })
      : t('battlesim211.log.defeated_generic',   { trophy: SVG_TROPHY, enemy }));
    _recordOutcome(d, side, 'win');
  } else if (_isDefeated(d, side.self, side.selfHp)) {
    _appendLog(d, d.mode === 'ship'
      ? t('battlesim211.log.dead_ship',   { skull: SVG_SKULL })
      : t('battlesim211.log.dead_person', { skull: SVG_SKULL }));
    _recordOutcome(d, side, 'loss');
  }
}

function _launchMissile(d, foe) {
  const { DEFAULT_MISSILE_DAMAGE, _appendLog, _foeNameSafe, t } = getContext();
  d.ship.smartMissiles--;
  const dmg = Math.max(1, d.missileDamage);
  _damageShip(d, foe, dmg, dmg === DEFAULT_MISSILE_DAMAGE);
  if (d.shipCombatRulesVersion === 2 && foe.destroyed) foe.shields = 0;
  _appendLog(d, t('battlesim211.log.missile', { dmg, enemy: _foeNameSafe(d, foe), shields: foe.shields, shieldsMax: foe.shieldsMax, left: d.ship.smartMissiles }));
}

function _fireMissile() {
  const { _activeSide, _checkOutcome, _data, _notReady, _renderAll, saveState } = getContext();

  const d = _data();
  if (!d || _notReady(d) || d.mode !== 'ship' || d.ship.smartMissiles <= 0) return;
  if (d.enemyShip.shieldsMax <= 0) return;
  if (_isDefeated(d, d.enemyShip, 'shields') || _isDefeated(d, d.ship, 'shields')) return;
  const side = _activeSide(d);
  if (side.foes.length > 1) return;
  d.roundsShip++;
  _launchMissile(d, d.enemyShip);
  _checkOutcome(d, side);
  saveState();
  _renderAll();
}

function _resetBattle() {
  const { _activeSide, _appendLog, _data, _renderAll, _selfMaxHp, saveState, t } = getContext();

  const d = _data();
  if (!d) return;
  const side = _activeSide(d);
  for (const foe of side.foes) foe[side.foeHp] = foe[side.foeHpMax];
  side.self[side.selfHp] = _selfMaxHp(d, side);
  d[side.roundsKey] = 0;
  if (d.mode === 'ship') _startShipFight(d);
  else d.personTemporaryDamage = 0;
  if (d.log.length) _appendLog(d, t('battlesim211.log.reset_sep'));
  _appendLog(d, t('battlesim211.log.reset'));
  saveState();
  _renderAll();
}

// END EXTRACTED RULES
  return { _roll2d6, _roll1d6, _activeSide, _selfMaxHp, _isDefeated, _startShipFight, _foeName, _foeNameSafe, _runRound, _checkOutcome, _fireMissile, _resetBattle };
}
