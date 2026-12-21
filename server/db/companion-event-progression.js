'use strict';

const { companionEvent } = require('./companion-progression');
const { dayKey } = require('./season-participation');
const { seasonalContributionEligible } = require('./seasonal-contributions');
const { seasonalXpMultiplier } = require('../seasonal-events');

const migration = 'companion-event-progression-v1';
const groupEvent = /^(discover_all|visit_all|won_all)_(anthology|series)$/;

function companionEventProgressionPlan(db, { xpConfig, normalCap, xpForLevel }) {
  const rates = new Map(xpConfig.map(({ event, amount }) => [event, amount]));
  const eventsByAssignment = new Map();
  for (const event of rates.keys()) {
    const assignment = companionEvent(event);
    if (!eventsByAssignment.has(assignment)) eventsByAssignment.set(assignment, []);
    eventsByAssignment.get(assignment).push(event);
  }
  const history = db.prepare(`SELECT ref, created_at FROM xp_events
    WHERE user_id=? AND event=? AND created_at>=? ORDER BY created_at,id`);
  const held = db.prepare(`WITH purchases AS (
    SELECT buyer_id AS user_id,item_id,MIN(closed_at) AS acquired_at
    FROM companion_listings WHERE status='sold' GROUP BY buyer_id,item_id
  ), occurrences AS (
    SELECT user_id,item_id,MIN(collected_at) AS acquired_at
    FROM user_collectible_occurrences GROUP BY user_id,item_id
  )
  SELECT c.user_id,c.item_id,a.event,
    MIN(c.seen_at,COALESCE(o.acquired_at,c.seen_at),COALESCE(s.acquired_at,c.seen_at)) AS acquired_at,
    COALESCE(p.xp,0) AS old_xp
  FROM user_collectibles c
  LEFT JOIN occurrences o USING(user_id,item_id)
  LEFT JOIN purchases s USING(user_id,item_id)
  LEFT JOIN companion_event_assignments a USING(item_id)
  LEFT JOIN user_companion_progress p USING(user_id,item_id)
  WHERE c.quantity>0`).all();
  const groupStatements = new Map();
  const seasonMultipliers = new Map();
  function groupSize(event, userId, ref, timestamp) {
    const group = groupEvent.exec(event);
    if (!group || !/^[1-9]\d*$/.test(ref)) return 1;
    const [, action, kind] = group;
    const isWin = action === 'won_all';
    const field = kind === 'series' ? 'b.series_id' : 'b.parent_book_id';
    const completion = isWin ? "x.ref LIKE CAST(b.id AS TEXT) || ':%'" : 'x.ref=CAST(b.id AS TEXT)';
    if (!groupStatements.has(event)) {
      groupStatements.set(event, db.prepare(`SELECT COUNT(*) FROM books b
        WHERE ${field}=? AND b.is_container=0 AND b.created_at<=?
          AND EXISTS (SELECT 1 FROM xp_events x WHERE x.user_id=? AND x.event=? AND x.created_at<=? AND ${completion})`).pluck());
    }
    return Math.max(1, groupStatements.get(event).get(Number(ref), timestamp, userId, isWin ? 'win_run' : action, timestamp));
  }
  function multiplier(event, ref, timestamp) {
    if (!seasonalContributionEligible(db, event, ref)) return 1;
    const date = new Date(timestamp * 1000);
    const key = `${event}:${dayKey(date)}`;
    if (!seasonMultipliers.has(key)) seasonMultipliers.set(key, seasonalXpMultiplier(event, date));
    return seasonMultipliers.get(key);
  }
  const cap = normalCap == null ? Infinity : xpForLevel(normalCap + 1) - 1;
  const progress = held.map(row => {
    // Collection, unlike diamond redemption, determines when training begins.
    // Older event rows have a timestamp but no XP amount, boost or party context.
    const timestamp = Math.floor(row.acquired_at / (row.acquired_at >= 10_000_000_000 ? 1000 : 1));
    let xp = 0;
    let matchingEvents = 0;
    for (const event of eventsByAssignment.get(row.event) ?? []) {
      const base = Math.max(0, rates.get(event));
      for (const { ref, created_at } of history.iterate(row.user_id, event, timestamp)) {
        xp += base * groupSize(event, row.user_id, ref, created_at) * multiplier(event, ref, created_at);
        matchingEvents++;
      }
    }
    return { userId: row.user_id, itemId: row.item_id, oldXp: row.old_xp, xp: Math.min(xp, cap), matchingEvents };
  });
  const refunds = db.prepare(`SELECT user_id AS userId, SUM(upgrades) AS xpUpgrades,
    SUM(dig_upgrades) AS diggingUpgrades,
    SUM(upgrades*(upgrades+1)/2+5*dig_upgrades*(dig_upgrades+1)) AS gold
    FROM user_companion_progress WHERE upgrades>0 OR dig_upgrades>0 GROUP BY user_id`).all();
  const playerXp = db.prepare(`SELECT user_id AS userId,SUM(xp_contributed) AS xp
    FROM user_companion_progress WHERE xp_contributed>0 GROUP BY user_id`).all();
  return { progress, refunds, playerXp };
}

function migrateCompanionEventProgression(db, { coinBalance, computeLevel, ...options }) {
  return db.transaction(() => {
    if (db.prepare('SELECT 1 FROM currency_migrations WHERE name=?').get(migration)) return null;
    const plan = companionEventProgressionPlan(db, options);
    db.exec(`CREATE TABLE IF NOT EXISTS companion_upgrade_refunds (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      xp_upgrades INTEGER NOT NULL, digging_upgrades INTEGER NOT NULL, gold_coins INTEGER NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()));
    CREATE TABLE IF NOT EXISTS companion_player_xp_revocations (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      xp INTEGER NOT NULL CHECK(xp>0),created_at INTEGER NOT NULL DEFAULT (unixepoch()))`);
    const account = db.prepare('SELECT xp,xp_from_boost,coins_spent,bonus_coins,bonus_gc_mint_purchased FROM users WHERE id=?');
    const revokeXp = db.prepare(`UPDATE users SET xp=xp-?,xp_from_boost=xp_from_boost-?,
      xp_boost_pct=MAX(0,xp_boost_pct-?) WHERE id=?`);
    const revoked = db.prepare('INSERT INTO companion_player_xp_revocations(user_id,xp) VALUES(?,?)');
    for (const { userId, xp } of plan.playerXp) {
      const before = account.get(userId);
      if (!Number.isSafeInteger(xp) || xp < 1 || !before || xp > before.xp || xp > before.xp_from_boost) {
        throw Error('Cannot verify historical companion XP contributions for user ' + userId);
      }
      const lostLevels = computeLevel(before.xp) - computeLevel(before.xp - xp);
      revokeXp.run(xp, xp, lostLevels, userId);
      revoked.run(userId, xp);
    }
    const refundGold = db.prepare('UPDATE users SET coins_spent=coins_spent-? WHERE id=?');
    const receipt = db.prepare('INSERT INTO companion_upgrade_refunds(user_id,xp_upgrades,digging_upgrades,gold_coins) VALUES(?,?,?,?)');
    const notify = db.prepare("INSERT INTO notifications(user_id,type,payload) VALUES(?,'coin_gain',?)");
    for (const { userId, xpUpgrades, diggingUpgrades, gold } of plan.refunds) {
      const before = account.get(userId);
      if (!Number.isSafeInteger(gold) || gold < 1 || !before || before.coins_spent < gold) {
        throw Error('Cannot verify historical companion upgrade spend for user ' + userId);
      }
      refundGold.run(gold, userId);
      const balance = coinBalance(account.get(userId));
      if (balance - coinBalance(before) !== gold) throw Error('Incorrect companion refund balance');
      receipt.run(userId, xpUpgrades, diggingUpgrades, gold);
      notify.run(userId, JSON.stringify({ amount: gold, balance, reason: 'shop_refund' }));
    }
    db.exec(`UPDATE user_companion_progress SET upgrades=0,dig_upgrades=0,xp_contributed=0,bonus_carry=0
      WHERE upgrades>0 OR dig_upgrades>0 OR xp_contributed>0 OR bonus_carry>0`);
    const save = db.prepare(`INSERT INTO user_companion_progress(user_id,item_id,xp) VALUES(?,?,?)
      ON CONFLICT(user_id,item_id) DO UPDATE SET xp=excluded.xp WHERE xp IS NOT excluded.xp`);
    for (const { userId, itemId, xp, oldXp } of plan.progress) {
      if (xp !== oldXp) save.run(userId, itemId, xp);
    }
    db.prepare('INSERT INTO currency_migrations(name) VALUES(?)').run(migration);
    return plan;
  }).immediate();
}

module.exports = { companionEventProgressionPlan, migrateCompanionEventProgression };
