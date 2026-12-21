// display.js - Internal equipment module; use ../equipment.js externally.

import { renderInventoryDisplay } from '../inventory.js';
import { _eq, _eqVisible, _eqItemId, _eqMeta, _eqQty, _captureEqContext, _isEqContextCurrent } from './model.js';
import { equipmentRuntime } from './runtime.js';
import { _ensureEquippedItems, _byId } from './cache.js';
import { ALL_SLOTS, ITEM_SLOTS } from './constants.js';

const slotsByKey = new Map(ALL_SLOTS.map(slot => [slot.key, slot]));
const displayOrder = [
  'primary', 'secondary',
  'head', 'chest', 'hands', 'legs', 'feet', 'cloak', 'back',
  'leftWrist', 'rightWrist', 'neck',
  'ring1', 'ring2', 'ring3', 'ring4',
  'belt', ...ITEM_SLOTS.map(slot => slot.key),
];
const slotRank = new Map(displayOrder.map((key, index) => [key, index]));
const otherSlotRank = slotRank.get('belt') - 0.5;

// Re-render the on-screen "visible items" display (#inv-display), merging
// regular visible inventory slots with equipped items marked "show on screen".
export async function _refreshOnScreenDisplay() {
  const context = _captureEqContext(), epoch = equipmentRuntime.cacheEpoch;
  const items = await getVisibleEquippedItems();
  if (!_isEqContextCurrent(context) || epoch !== equipmentRuntime.cacheEpoch) return;
  return renderInventoryDisplay(items, () => _isEqContextCurrent(context) && epoch === equipmentRuntime.cacheEpoch);
}
// Equipped items the player has marked "show on screen", with their full
// item data (svg_data, name) resolved for display.
export async function getVisibleEquippedItems() {
  const context = _captureEqContext(), epoch = equipmentRuntime.cacheEpoch;
  await _ensureEquippedItems();
  if (!_isEqContextCurrent(context) || epoch !== equipmentRuntime.cacheEpoch) return [];
  const eq = _eq();
  const eqVis = _eqVisible();
  return Object.entries(eq)
    .map(([key, entry]) => ({ key, itemId: _eqItemId(entry), meta: _eqMeta(entry), qty: _eqQty(entry) }))
    .filter(({ key, itemId }) => itemId && eqVis[key])
    .sort((a, b) => (slotRank.get(a.key) ?? otherSlotRank) - (slotRank.get(b.key) ?? otherSlotRank))
    .map(({ key, itemId, meta, qty }) => ({ itemId, item: _byId(itemId), label: meta.label, note: meta.note, qty,
      equipped: true, slotLabel: slotsByKey.get(key)?.label() || key }))
    .filter(e => e.item);
}
