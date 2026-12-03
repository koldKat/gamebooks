'use strict';

// Authenticate collection reads, discoveries and item interactions.
const { authenticate, send, readBody, isRequestImpersonating } = require('../request-helpers');
const { db } = require('../db/connection');
const { createCollectibles } = require('../db/collectibles');
const { getCompanionProgression } = require('../db/companion-progression');
const { userBadgePush } = require('../sse');
let store;
async function handleCollectibles(req,res,itemId,action) {
  const userId=await authenticate(req,res);
  if (userId === null) return;
  store ||= createCollectibles(db);
  const collection=()=>({userId,items:store.list(userId),collectedAt:store.collectedAt(userId),quantities:store.quantities(userId),showSingleQuantity:store.canTestCompanions(userId),companionShopEnabled:store.canTestCompanions(userId)&&!isRequestImpersonating(req)});
  res.setHeader('Cache-Control','no-store');
  const progression = getCompanionProgression(db);
  if (!action) {
    const showProgress = new URL(req.url, 'http://localhost').searchParams.get('progress') === '1';
    return send(res, 200, {
      ...collection(),
      ...(showProgress ? { progression: progression.snapshot(userId), readOnly: isRequestImpersonating(req) } : {}),
    });
  }
  if (isRequestImpersonating(req)) return send(res,403,{error:'Not available'});
  if (action === 'equip' || action === 'upgrade' || action === 'upgrade-digging') {
    const body = await readBody(req);
    const result = action === 'equip'
      ? progression.setEquipment(userId, itemId, body?.equipped)
      : progression.upgrade(userId, itemId, body?.expectedUpgrades, action === 'upgrade-digging');
    const statuses = { invalid_request: 400, not_owned: 404, not_equipped: 409, slots_full: 409,
      price_changed: 409, cap_reached: 409, digging_cap_reached: 409, insufficient_coins: 402, unavailable: 403 };
    send(res, result.error ? statuses[result.error] : 200, {
      ...result, progression: progression.snapshot(userId),
      companionUpgradeCost: progression.nextEquippedUpgradeCost(userId),
    });
    if (result.ok) userBadgePush(userId);
    return;
  }
  const changed=action==='seen' ? store.discover(userId,itemId) : store.claim(userId,itemId);
  send(res,200,{...collection(),...(action==='claim'?{awarded:changed}:{newlyCollected:changed,collectedForOccurrence:store.collectedForOccurrence(userId,itemId)})});
  if (changed) userBadgePush(userId);
}
module.exports = { handleCollectibles };
