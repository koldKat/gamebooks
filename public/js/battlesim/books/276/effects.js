// Book-specific spells, items and recovery; UI and persistence callbacks are injected.
export function createEffects(getContext) {
// BEGIN EXTRACTED RULES
function _useMediKit() {
  const { MEDI_KIT_HEAL, _appendLog, _data, _renderAll, saveState, t } = getContext();

  const d = _data();
  if (!canUseMediKit(d)) return;
  d.mediKitUnits--;
  const before = d.endurance;
  d.endurance = Math.min(d.enduranceInitial, d.endurance + MEDI_KIT_HEAL);
  _appendLog(d, t('battlesim276.log.medikit', {
    before, endurance: d.endurance, enduranceMax: d.enduranceInitial, remaining: d.mediKitUnits,
  }));
  saveState();
  _renderAll();
}
// END EXTRACTED RULES
  return { _useMediKit };
}

export function canUseMediKit(data) {
  return Boolean(data?.rolled && data.mediKitUnits > 0 && data.endurance > 0
    && data.endurance < data.enduranceInitial);
}
