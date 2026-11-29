'use strict';

const { randomInt } = require('node:crypto');
const items = require('../../public/js/seasonal-events/collectible-items.json');
const { isImpersonatingContext } = require('../impersonation-context');

const stores = new WeakMap();
const openWorldEvents = {
  first_win_ow: 'first_win',
  first_loss_ow: 'first_loss',
  first_battle_death_ow: 'first_battle_death',
};
const companionEvent = event => Object.hasOwn(openWorldEvents, event) ? openWorldEvents[event] : event;

function shuffled(values, pick) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const selected = pick(index + 1);
    [result[index], result[selected]] = [result[selected], result[index]];
  }
  return result;
}

function initializeCompanionProgression(db, xpConfig, {
  computeLevel, xpForLevel, coinBalance, recordSlotPurchase, pick = randomInt,
}) {
  if (stores.has(db)) return stores.get(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS companion_event_assignments (
      item_id TEXT PRIMARY KEY,
      event TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS user_companion_slots (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      slots INTEGER NOT NULL CHECK(slots >= 1)
    );
    CREATE TABLE IF NOT EXISTS user_companion_progress (
      user_id INTEGER NOT NULL,
      item_id TEXT NOT NULL,
      xp REAL NOT NULL DEFAULT 0 CHECK(xp >= 0),
      upgrades INTEGER NOT NULL DEFAULT 0 CHECK(upgrades >= 0),
      equipped INTEGER NOT NULL DEFAULT 0 CHECK(equipped IN (0,1)),
      bonus_carry REAL NOT NULL DEFAULT 0 CHECK(bonus_carry >= 0 AND bonus_carry < 1),
      xp_contributed INTEGER NOT NULL DEFAULT 0 CHECK(xp_contributed >= 0),
      PRIMARY KEY(user_id,item_id),
      FOREIGN KEY(user_id,item_id) REFERENCES user_collectibles(user_id,item_id) ON DELETE CASCADE
    );
  `);
  if (!db.pragma('table_info(user_companion_progress)').some(column => column.name === 'xp_contributed')) {
    db.exec('ALTER TABLE user_companion_progress ADD COLUMN xp_contributed INTEGER NOT NULL DEFAULT 0 CHECK(xp_contributed >= 0)');
  }
  const assignmentRows = db.prepare('SELECT item_id,event FROM companion_event_assignments');
  const assign = db.prepare('INSERT INTO companion_event_assignments(item_id,event) VALUES(?,?)');
  const eligible = new Set(xpConfig.filter(row => row.amount > 0).map(row => companionEvent(row.event)));
  db.transaction(() => {
    const assigned = assignmentRows.all();
    const usedEvents = new Set(assigned.map(row => row.event));
    const usedItems = new Set(assigned.map(row => row.item_id));
    const available = shuffled([...eligible].filter(event => !usedEvents.has(event)), pick);
    const unassigned = shuffled(Object.keys(items).filter(id => !usedItems.has(id)), pick);
    const heartbeat = available.indexOf('idle_heartbeat');
    if (heartbeat !== -1 && unassigned.length) {
      assign.run(unassigned.pop(), 'idle_heartbeat');
      available.splice(heartbeat, 1);
    }
    for (const id of unassigned) {
      const event = available.pop();
      if (!event) break;
      assign.run(id, event);
    }
  }).immediate();
  const assignments = new Map(assignmentRows.all().map(row => [row.item_id, row.event]));
  const itemByEvent = new Map([...assignments].map(([id, event]) => [event, id]));
  const itemIds = Object.keys(items);
  const account = db.prepare('SELECT xp,coins_spent,bonus_coins,bonus_gc_mint_purchased FROM users WHERE id=?');
  const owned = db.prepare('SELECT 1 FROM user_collectibles WHERE user_id=? AND item_id=? AND quantity>0');
  const progress = db.prepare('SELECT xp,upgrades,equipped FROM user_companion_progress WHERE user_id=? AND item_id=?');
  const equippedCount = db.prepare(`SELECT COUNT(*) AS count
    FROM user_companion_progress p JOIN user_collectibles c USING(user_id,item_id)
    WHERE p.user_id=? AND p.equipped=1 AND c.quantity>0`);
  const purchasedSlots = db.prepare('SELECT slots FROM user_companion_slots WHERE user_id=?');
  const ownedTypes = db.prepare(`SELECT COUNT(*) AS count FROM user_collectibles
    WHERE user_id=? AND quantity>0 AND item_id IN (${itemIds.map(() => '?').join(',')})`);
  const spend = db.prepare('UPDATE users SET coins_spent=coins_spent+? WHERE id=?');
  const failure = error => ({ error });
  const levelOf = xp => computeLevel(Math.round(xp * 1e6) / 1e6);

  const slotsFor = userId => purchasedSlots.get(userId)?.slots ?? 1;
  function slotInfo(userId) {
    const slots = slotsFor(userId);
    const price = 2 ** (slots - 1);
    const nextSlotCost = Number.isSafeInteger(price) ? price : null;
    const slotPurchaseAvailable = nextSlotCost !== null && slots < ownedTypes.get(userId, ...itemIds).count;
    return { slots, nextSlotCost, slotPurchaseAvailable };
  }

  const list = db.prepare(`SELECT c.item_id,COALESCE(p.xp,0) AS xp,COALESCE(p.upgrades,0) AS upgrades,
    COALESCE(p.xp_contributed,0) AS xp_contributed,
    COALESCE(p.equipped,0) AS equipped FROM user_collectibles c
    LEFT JOIN user_companion_progress p USING(user_id,item_id)
    WHERE c.user_id=? AND c.quantity>0`);
  function snapshot(userId) {
    return {
      ...slotInfo(userId),
      equippedCount: equippedCount.get(userId).count,
      coinsBalance: coinBalance(account.get(userId)),
      companions: Object.fromEntries(list.all(userId).map(row => {
        const level = levelOf(row.xp);
        const levelStart = xpForLevel(level);
        const levelEnd = xpForLevel(level + 1);
        return [row.item_id, {
          xp: row.xp, xpContributed: row.xp_contributed, level, upgrades: row.upgrades, equipped: row.equipped === 1,
          event: assignments.get(row.item_id) ?? null,
          progress: Math.min(1, Math.max(0, (row.xp - levelStart) / (levelEnd - levelStart))),
          nextUpgradeCost: row.upgrades < level ? row.upgrades + 1 : null,
        }];
      })),
    };
  }

  const equip = db.prepare(`INSERT INTO user_companion_progress(user_id,item_id,equipped) VALUES(?,?,?)
    ON CONFLICT(user_id,item_id) DO UPDATE SET equipped=excluded.equipped`);
  const setEquipment = db.transaction((userId, id, value) => {
    if (isImpersonatingContext()) return failure('unavailable');
    if (typeof value !== 'boolean' || !Object.hasOwn(items, id)) return failure('invalid_request');
    if (!owned.get(userId, id)) return failure('not_owned');
    if (!!progress.get(userId, id)?.equipped === value) return { ok: true };
    if (value && equippedCount.get(userId).count >= slotsFor(userId)) return failure('slots_full');
    equip.run(userId, id, Number(value));
    return { ok: true };
  });

  const addSlot = db.prepare(`INSERT INTO user_companion_slots(user_id,slots) VALUES(?,?)
    ON CONFLICT(user_id) DO UPDATE SET slots=excluded.slots`);
  const buySlot = db.transaction((userId, expectedSlots) => {
    if (isImpersonatingContext()) return failure('unavailable');
    if (!Number.isSafeInteger(expectedSlots)) return failure('invalid_request');
    const user = account.get(userId);
    if (!user) return failure('not_found');
    const { slots, nextSlotCost, slotPurchaseAvailable } = slotInfo(userId);
    if (slots !== expectedSlots) return failure('price_changed');
    if (!slotPurchaseAvailable) return failure('cap_reached');
    if (coinBalance(user) < nextSlotCost) return failure('insufficient_coins');
    spend.run(nextSlotCost, userId);
    recordSlotPurchase?.(userId, nextSlotCost);
    addSlot.run(userId, slots + 1);
    return { ok: true };
  });

  const increaseUpgrade = db.prepare('UPDATE user_companion_progress SET upgrades=upgrades+1 WHERE user_id=? AND item_id=?');
  const upgrade = db.transaction((userId, id, expectedUpgrades) => {
    if (isImpersonatingContext()) return failure('unavailable');
    if (!Number.isSafeInteger(expectedUpgrades) || !Object.hasOwn(items, id)) return failure('invalid_request');
    if (!owned.get(userId, id)) return failure('not_owned');
    const state = progress.get(userId, id);
    const current = state?.upgrades ?? 0;
    if (current !== expectedUpgrades) return failure('price_changed');
    if (current >= levelOf(state?.xp ?? 0)) return failure('cap_reached');
    const cost = current + 1;
    if (coinBalance(account.get(userId)) < cost) return failure('insufficient_coins');
    spend.run(cost, userId);
    increaseUpgrade.run(userId, id);
    return { ok: true };
  });

  const equippedBonus = db.prepare(`SELECT p.xp,p.upgrades,p.bonus_carry AS carry
    FROM user_companion_progress p JOIN user_collectibles c USING(user_id,item_id)
    WHERE p.user_id=? AND p.item_id=? AND p.equipped=1 AND c.quantity>0`);
  function bonus(userId, event, amount) {
    const id = itemByEvent.get(companionEvent(event));
    if (!id || !(amount > 0)) return null;
    const state = equippedBonus.get(userId, id);
    if (!state) return null;
    const rate = levelOf(state.xp) + state.upgrades;
    if (!rate) return null;
    const raw = Math.round((amount * rate / 1000 + state.carry) * 1e9) / 1e9;
    const xp = Math.floor(raw);
    return { id, xp, carry: raw - xp };
  }
  const saveBonus = db.prepare(`UPDATE user_companion_progress
    SET bonus_carry=COALESCE(?,bonus_carry),xp_contributed=xp_contributed+? WHERE user_id=? AND item_id=?`);
  const rewardRows = db.prepare(`SELECT item_id,xp,xp_contributed FROM user_companion_progress
    WHERE user_id=? AND (xp>=? OR xp_contributed>0)`);
  const grant = db.prepare(`WITH held AS (
    SELECT c.item_id,COALESCE(p.equipped,0) AS equipped FROM user_collectibles c
    LEFT JOIN user_companion_progress p USING(user_id,item_id) WHERE c.user_id=? AND c.quantity>0
  ), shares AS (SELECT COUNT(*) AS unequipped FROM held WHERE equipped=0)
  INSERT INTO user_companion_progress(user_id,item_id,xp)
    SELECT ?,item_id,CASE WHEN equipped=1 THEN ? ELSE CAST(? AS REAL)/unequipped END
    FROM held CROSS JOIN shares WHERE 1
    ON CONFLICT(user_id,item_id) DO UPDATE SET xp=user_companion_progress.xp+excluded.xp`);
  const store = {
    snapshot, slotInfo, bonus,
    grant(userId, amount) {
      if (amount > 0) grant.run(userId, userId, amount, amount);
    },
    recordBonus(userId, result, credited, keepCarry) {
      saveBonus.run(keepCarry ? result.carry : null, credited, userId, result.id);
    },
    rewardSnapshot(userId) {
      return Object.fromEntries(rewardRows.all(userId, xpForLevel(1) - 1e-6).map(row => [row.item_id, {
        xp: row.xp_contributed, heartbeat: assignments.get(row.item_id) === 'idle_heartbeat',
        level: levelOf(row.xp),
      }]));
    },
    setEquipment: (...args) => setEquipment.immediate(...args),
    buySlot: (...args) => buySlot.immediate(...args),
    upgrade: (...args) => upgrade.immediate(...args),
  };
  stores.set(db, store);
  return store;
}

module.exports = { initializeCompanionProgression, getCompanionProgression: db => stores.get(db) };
