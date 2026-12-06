// Book-specific spells, items and recovery; UI and persistence callbacks are injected.
export function createEffects(getContext) {
// BEGIN EXTRACTED RULES
function _useEnergyTablet() {
  const { ENERGY_TABLET_RESTORE, _appendLog, _data, _notReady, _renderAll, saveState, t } = getContext();

  const d = _data();
  if (!d || _notReady(d)) return;
  if (d.player.energyTabletsLeft <= 0 || d.player.stamina <= 0 || d.player.stamina >= d.player.staminaInitial) return;
  d.player.energyTabletsLeft--;
  const before = d.player.stamina;
  d.player.stamina = Math.min(d.player.staminaInitial, d.player.stamina + ENERGY_TABLET_RESTORE);
  _appendLog(d, t('battlesim211.log.energy_tablet', { before, stamina: d.player.stamina, staminaMax: d.player.staminaInitial }));
  saveState();
  _renderAll();
}

function _useGrenade() {
  const { _activeSide, _appendLog, _checkOutcome, _data, _isDefeated, _notReady, _renderAll, _roll1d6, saveState, t } = getContext();
  const d = _data();
  if (!d || _notReady(d) || d.mode === 'ship' || !d.grenade || d.grenadeSpent) return;
  const side = _activeSide(d);
  if (_isDefeated(d, side.self, side.selfHp) || !side.livingFoes.length) return;
  d.grenade = false;
  d.grenadeSpent = true;
  const damage = _roll1d6() + _roll1d6() + _roll1d6();
  for (const foe of side.livingFoes) foe.stamina = Math.max(0, foe.stamina - damage);
  _appendLog(d, t('battlesim211.log.grenade', { damage }));
  _checkOutcome(d, side);
  saveState();
  _renderAll();
}
// END EXTRACTED RULES
  return { _useEnergyTablet, _useGrenade };
}
