'use strict';

const { randomInt } = require('node:crypto');
const items = require('../../public/js/seasonal-events/collectible-items.json');
const { isImpersonatingContext } = require('../impersonation-context');
const { initializeCompanionXpGems } = require('./companion-xp-gems');

const stores = new WeakMap();
const openWorldEvents = {
  first_win_ow: 'first_win',
  first_loss_ow: 'first_loss',
  first_battle_death_ow: 'first_battle_death',
};
const companionEvent = event => Object.hasOwn(openWorldEvents, event) ? openWorldEvents[event] : event;
// Per-book, per-run, and per-party events can recur for a different reference.
const oneTimeAccountEvents = new Set(['public_profile', 'upload_avatar', 'export_all', 'lucky_coin_xp_backfill']);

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
  getPlayerCaps = () => ({ normalLevel: null, jobMaxXp: null }),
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
  const columns = new Set(db.pragma('table_info(user_companion_progress)').map(column => column.name));
  for (const column of ['xp_contributed', 'job_xp', 'dig_upgrades', 'dig_progress', 'dig_rubies']) {
    if (!columns.has(column)) db.exec(`ALTER TABLE user_companion_progress ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0 CHECK(${column} >= 0)`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS companion_ruby_rewards (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('job_level','digging')),
    milestone INTEGER NOT NULL CHECK(milestone > 0),
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY(user_id,item_id,kind,milestone)
  );
  CREATE TABLE IF NOT EXISTS capped_companion_job_events (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event TEXT NOT NULL,
    ref TEXT NOT NULL,
    PRIMARY KEY(user_id,event,ref)
  ) WITHOUT ROWID;`);
  initializeCompanionXpGems(db);
  const assignmentRows = db.prepare('SELECT item_id,event FROM companion_event_assignments');
  const assign = db.prepare('INSERT INTO companion_event_assignments(item_id,event) VALUES(?,?)');
  const removeAssignment = db.prepare('DELETE FROM companion_event_assignments WHERE item_id=?');
  const eligible = new Set(xpConfig.filter(({ event, amount }) => amount > 0 && !oneTimeAccountEvents.has(event))
    .map(({ event }) => companionEvent(event)));
  db.transaction(() => {
    const assigned = assignmentRows.all();
    const usedEvents = new Set(assigned.map(row => row.event));
    const retired = assigned.filter(row => oneTimeAccountEvents.has(row.event));
    const usedItems = new Set(assigned.filter(row => !oneTimeAccountEvents.has(row.event)).map(row => row.item_id));
    for (const { item_id } of retired) removeAssignment.run(item_id);
    const available = shuffled([...eligible].filter(event => !usedEvents.has(event)), pick);
    for (const { item_id, event } of retired) {
      const preferred = event === 'public_profile' ? available.indexOf('visit_node') : -1;
      const replacement = preferred >= 0 ? available.splice(preferred, 1)[0] : available.pop();
      if (!replacement) continue;
      assign.run(item_id, replacement);
      usedItems.add(item_id);
    }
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
  const progress = db.prepare('SELECT xp,upgrades,equipped,job_xp,dig_upgrades,dig_progress,dig_rubies FROM user_companion_progress WHERE user_id=? AND item_id=?');
  const equippedCount = db.prepare(`SELECT COUNT(*) AS count
    FROM user_companion_progress p JOIN user_collectibles c USING(user_id,item_id)
    WHERE p.user_id=? AND p.equipped=1 AND c.quantity>0`);
  const purchasedSlots = db.prepare('SELECT slots FROM user_companion_slots WHERE user_id=?');
  const ownedTypes = db.prepare(`SELECT COUNT(*) AS count FROM user_collectibles
    WHERE user_id=? AND quantity>0 AND item_id IN (${itemIds.map(() => '?').join(',')})`);
  const spend = db.prepare('UPDATE users SET coins_spent=coins_spent+? WHERE id=?');
  const failure = error => ({ error });
  const levelOf = xp => computeLevel(Math.round(xp * 1e6) / 1e6);
  const upgradeCost = (level, upgrades, unitCost = 1) => upgrades < level ? (upgrades + 1) * unitCost : null;
  db.function('companion_xp_room', { deterministic: true }, (xp, cap) =>
    Math.max(0, xpForLevel(Math.max(levelOf(xp), cap) + 1) - 1 - xp));

  const slotsFor = userId => purchasedSlots.get(userId)?.slots ?? 1;
  function slotInfo(userId) {
    const slots = slotsFor(userId);
    const price = 2 ** (slots - 1);
    const nextSlotCost = Number.isSafeInteger(price) ? price : null;
    const slotPurchaseAvailable = nextSlotCost !== null && slots < ownedTypes.get(userId, ...itemIds).count;
    return { slots, nextSlotCost, slotPurchaseAvailable };
  }

  const companionRewardTotals = `SELECT item_id,SUM(currency='rubies') AS rubies,SUM(currency='diamonds') AS diamonds FROM (
    SELECT item_id,'rubies' AS currency FROM companion_ruby_rewards WHERE user_id=@userId
    UNION ALL SELECT item_id,currency FROM companion_xp_gem_rewards WHERE user_id=@userId
  ) GROUP BY item_id`;
  const list = db.prepare(`WITH rewards AS (${companionRewardTotals})
    SELECT c.item_id,COALESCE(p.xp,0) AS xp,COALESCE(p.upgrades,0) AS upgrades,
    COALESCE(p.xp_contributed,0) AS xp_contributed,
    COALESCE(r.rubies,0) AS rubies,
    COALESCE(p.job_xp,0) AS job_xp,COALESCE(p.dig_upgrades,0) AS dig_upgrades,
    COALESCE(p.dig_progress,0) AS dig_progress,
    COALESCE(p.equipped,0) AS equipped FROM user_collectibles c
    LEFT JOIN user_companion_progress p ON p.user_id=c.user_id AND p.item_id=c.item_id
    LEFT JOIN rewards r ON r.item_id=c.item_id
    WHERE c.user_id=@userId AND c.quantity>0`);
  const equippedForUpgrades = db.prepare(`SELECT p.item_id, p.xp, p.upgrades, p.job_xp, p.dig_upgrades
    FROM user_companion_progress p JOIN user_collectibles c USING(user_id,item_id)
    WHERE p.user_id=? AND p.equipped=1 AND c.quantity>0`);
  function nextEquippedUpgradeCost(userId) {
    if (isImpersonatingContext()) return null;
    let lowest = Infinity;
    for (const row of equippedForUpgrades.iterate(userId)) {
      const xpCost = upgradeCost(levelOf(row.xp), row.upgrades);
      if (xpCost === 1) return 1;
      lowest = Math.min(lowest, xpCost ?? Infinity);
      if (assignments.has(row.item_id)) {
        const jobCost = upgradeCost(computeLevel(row.job_xp), row.dig_upgrades, 10);
        lowest = Math.min(lowest, jobCost ?? Infinity);
      }
    }
    return lowest === Infinity ? null : lowest;
  }
  function snapshot(userId) {
    return {
      ...slotInfo(userId),
      equippedCount: equippedCount.get(userId).count,
      coinsBalance: coinBalance(account.get(userId)),
      companions: Object.fromEntries(list.all({ userId }).map(row => {
        const level = levelOf(row.xp);
        const levelStart = xpForLevel(level);
        const levelEnd = xpForLevel(level + 1);
        const jobLevel = computeLevel(row.job_xp);
        const jobStart = xpForLevel(jobLevel);
        const jobEnd = xpForLevel(jobLevel + 1);
        return [row.item_id, {
          xp: row.xp, xpContributed: row.xp_contributed, rubiesContributed: row.rubies,
          level, upgrades: row.upgrades, equipped: row.equipped === 1,
          event: assignments.get(row.item_id) ?? null,
          progress: Math.min(1, Math.max(0, (row.xp - levelStart) / (levelEnd - levelStart))),
          xpToNext: Math.max(0, Math.ceil(levelEnd - Math.round(row.xp * 1e6) / 1e6)),
          nextUpgradeCost: upgradeCost(level, row.upgrades),
          job: { xp: row.job_xp, level: jobLevel, upgrades: row.dig_upgrades,
            progress: (row.job_xp - jobStart) / (jobEnd - jobStart),
            eventsToNext: jobEnd - row.job_xp,
            diggingProgress: row.dig_progress / 1_000_000,
            nextUpgradeCost: upgradeCost(jobLevel, row.dig_upgrades, 10) },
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
  const increaseDigUpgrade = db.prepare('UPDATE user_companion_progress SET dig_upgrades=dig_upgrades+1 WHERE user_id=? AND item_id=?');
  const upgrade = db.transaction((userId, id, expectedUpgrades, digging = false) => {
    if (isImpersonatingContext()) return failure('unavailable');
    if (!Number.isSafeInteger(expectedUpgrades) || !Object.hasOwn(items, id)) return failure('invalid_request');
    if (!owned.get(userId, id)) return failure('not_owned');
    const state = progress.get(userId, id);
    if (!state?.equipped) return failure('not_equipped');
    const current = digging ? state.dig_upgrades : state.upgrades;
    if (current !== expectedUpgrades) return failure('price_changed');
    const level = digging ? computeLevel(state.job_xp) : levelOf(state.xp);
    const cost = upgradeCost(level, current, digging ? 10 : 1);
    if (cost === null) return failure(digging ? 'digging_cap_reached' : 'cap_reached');
    if (coinBalance(account.get(userId)) < cost) return failure('insufficient_coins');
    spend.run(cost, userId);
    (digging ? increaseDigUpgrade : increaseUpgrade).run(userId, id);
    return { ok: true };
  });

  const saveJob = db.prepare(`INSERT INTO user_companion_progress(user_id,item_id,job_xp,dig_progress,dig_rubies) VALUES(?,?,?,?,?)
    ON CONFLICT(user_id,item_id) DO UPDATE SET job_xp=excluded.job_xp,dig_progress=excluded.dig_progress,dig_rubies=excluded.dig_rubies`);
  const recordRuby = db.prepare('INSERT OR IGNORE INTO companion_ruby_rewards(user_id,item_id,kind,milestone) VALUES(?,?,?,?)');
  const wasCreditedAtCap = db.prepare('SELECT 1 FROM capped_companion_job_events WHERE user_id=? AND event=? AND ref=?');
  let addRubies, recordCapped;
  function recordJobEvent(userId, event, { ref, capped = false } = {}) {
    const id = itemByEvent.get(companionEvent(event));
    if (!id || !owned.get(userId, id)) return false;
    const state = progress.get(userId, id);
    const previousXp = state?.job_xp ?? 0;
    const previousLevel = computeLevel(previousXp);
    const { jobMaxXp } = getPlayerCaps();
    const maxXp = jobMaxXp === null ? Infinity : Math.max(jobMaxXp, xpForLevel(previousLevel + 1) - 1);
    if (previousXp >= maxXp) return false;
    if (capped) {
      // Retain only refs that did not enter the player's normal XP event log.
      recordCapped ||= db.prepare(`INSERT INTO capped_companion_job_events(user_id,event,ref)
        SELECT @userId,@event,@ref WHERE NOT EXISTS (SELECT 1 FROM xp_events WHERE user_id=@userId AND event=@event AND ref=@ref)
        ON CONFLICT DO NOTHING`);
      if (!recordCapped.run({ userId, event, ref }).changes) return false;
    } else if (ref !== undefined && wasCreditedAtCap.get(userId, event, ref)) return false;
    const xp = previousXp + 1;
    const level = computeLevel(xp);
    const digUnits = state?.equipped ? 1000 + level + Math.min(state.dig_upgrades, level) : 0;
    const total = (state?.dig_progress ?? 0) + digUnits;
    const mined = Math.floor(total / 1_000_000);
    const minedTotal = (state?.dig_rubies ?? 0) + mined;
    saveJob.run(userId, id, xp, total % 1_000_000, minedTotal);
    let earned = 0;
    if (level > previousLevel) earned += recordRuby.run(userId, id, 'job_level', level).changes;
    if (mined) earned += recordRuby.run(userId, id, 'digging', minedTotal).changes;
    if (earned) {
      // The legacy diamond wallet stores the app's displayed rubies.
      addRubies ||= db.prepare(`INSERT INTO user_diamonds(user_id,diamonds_earned) VALUES(?,?)
        ON CONFLICT(user_id) DO UPDATE SET diamonds_earned=diamonds_earned+excluded.diamonds_earned`);
      addRubies.run(userId, earned);
    }
    return true;
  }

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
  const rewardRows = db.prepare(`WITH rewards AS (${companionRewardTotals})
    SELECT item_id,p.xp,p.xp_contributed,COALESCE(r.rubies,0) AS rubies,COALESCE(r.diamonds,0) AS diamonds
    FROM user_companion_progress p LEFT JOIN rewards r USING(item_id)
    WHERE p.user_id=@userId AND (p.xp>=@firstLevel OR p.xp_contributed>0 OR r.item_id IS NOT NULL)
    UNION ALL SELECT item_id,0,0,rubies,diamonds FROM rewards r
    WHERE NOT EXISTS (SELECT 1 FROM user_companion_progress p WHERE p.user_id=@userId AND p.item_id=r.item_id)`);
  const grant = db.prepare(`WITH held AS (
    SELECT c.item_id,COALESCE(p.equipped,0) AS equipped,COALESCE(p.xp,0) AS current_xp
    FROM user_collectibles c LEFT JOIN user_companion_progress p USING(user_id,item_id)
    WHERE c.user_id=@userId AND c.quantity>0
  ), shares AS (SELECT COUNT(*) AS unequipped FROM held WHERE equipped=0), gains AS (
    SELECT item_id,MIN(CASE WHEN equipped=1 THEN @amount ELSE CAST(@amount AS REAL)/unequipped END,
      CASE WHEN @cap IS NULL THEN @amount ELSE companion_xp_room(current_xp,@cap) END) AS gained
    FROM held CROSS JOIN shares
  ) INSERT INTO user_companion_progress(user_id,item_id,xp)
    SELECT @userId,item_id,gained FROM gains WHERE gained>0
    ON CONFLICT(user_id,item_id) DO UPDATE SET xp=user_companion_progress.xp+excluded.xp`);
  const store = {
    snapshot, slotInfo, nextEquippedUpgradeCost, bonus, recordJobEvent,
    grant(userId, amount) {
      if (amount > 0) grant.run({ userId, amount, cap: getPlayerCaps().normalLevel });
    },
    recordBonus(userId, result, credited, keepCarry) {
      saveBonus.run(keepCarry ? result.carry : null, credited, userId, result.id);
    },
    rewardSnapshot(userId) {
      return Object.fromEntries(rewardRows.all({ userId, firstLevel: xpForLevel(1) - 1e-6 }).map(row => [row.item_id, {
        xp: row.xp_contributed, heartbeat: assignments.get(row.item_id) === 'idle_heartbeat',
        level: levelOf(row.xp),
        ...(row.rubies ? { rubies: row.rubies } : {}),
        ...(row.diamonds ? { diamonds: row.diamonds } : {}),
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
