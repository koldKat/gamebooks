'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { initializeCollectibles } = require('../server/db/collectibles');
const { initializeCompanionProgression } = require('../server/db/companion-progression');
const { migrateCompanionEventProgression } = require('../server/db/companion-event-progression');
const { runInImpersonationContext } = require('../server/impersonation-context');
const items = require('../public/js/seasonal-events/collectible-items.json');

function fixture(t, getPlayerCaps, { assignments = [], extraEvents = [] } = {}) {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.pragma('foreign_keys=ON');
  db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, xp INTEGER DEFAULT 0,
    coins_spent INTEGER DEFAULT 0, bonus_coins INTEGER DEFAULT 10, bonus_gc_mint_purchased INTEGER DEFAULT 0);
    CREATE TABLE user_diamonds(user_id INTEGER PRIMARY KEY,diamonds_earned INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE user_rubies(user_id INTEGER PRIMARY KEY,rubies_earned INTEGER NOT NULL DEFAULT 0);
    INSERT INTO users(id) VALUES(1),(2);`);
  initializeCollectibles(db);
  if (assignments.length) {
    db.exec('CREATE TABLE companion_event_assignments (item_id TEXT PRIMARY KEY, event TEXT NOT NULL UNIQUE)');
    const insert = db.prepare('INSERT INTO companion_event_assignments VALUES (?, ?)');
    for (const assignment of assignments) insert.run(...assignment);
  }
  const store = initializeCompanionProgression(db, [
    { event: 'idle_heartbeat', amount: 1 },
    { event: 'first_win', amount: 10 },
    { event: 'first_win_ow', amount: 15 },
    { event: 'battlesim_win', amount: 10 },
    { event: 'party_formed', amount: 0 },
    ...extraEvents.map(event => ({ event, amount: 5 })),
  ], {
    computeLevel: xp => Math.floor((Math.sqrt(1 + 8 * xp / 1000) - 1) / 2),
    xpForLevel: level => 500 * level * (level + 1),
    coinBalance: user => user.bonus_coins - user.coins_spent,
    getPlayerCaps,
    pick: () => 0,
  });
  const add = (id, qty = 1) => db.prepare('INSERT INTO user_collectibles(user_id,item_id,seen_at,quantity) VALUES(1,?,0,?)').run(id, qty);
  return { db, store, add };
}

test('only the matching owned companion gets the full award and keeps fractions', t => {
  const { store, add } = fixture(t, undefined, { assignments: [['pumpkin', 'first_win'], ['mummy', 'battlesim_win']] });
  add('pumpkin', 3);
  assert.equal(store.grant(1, 'battlesim_win', 50), false);
  add('mummy', 2);
  assert.equal(store.grant(1, 'add_book', 100), false);
  assert.equal(store.grant(1, 'first_win', 1000), true);
  assert.equal(store.grant(1, 'first_win_ow', 0.25), true);
  assert.equal(store.snapshot(1).companions.pumpkin.xp, 1000.25);
  assert.equal(store.snapshot(1).companions.mummy.xp, 0);
  assert.equal(store.grant(1, 'battlesim_win', 5), true);
  assert.equal(store.snapshot(1).companions.mummy.xp, 5);
  assert.deepEqual(store.snapshot(2).companions, {});
});

test('companion level totals count currently owned types once, including level zero', t => {
  const { db, store, add } = fixture(t, undefined, { assignments: [['pumpkin', 'first_win']] });
  const [trained, newCompanion, sold] = Object.keys(items);
  assert.deepEqual(store.levelStats(), { totalLevels: 0, totalJobLevels: 0, averageLevel: 0, averageJobLevel: 0 });
  add(trained, 3);
  store.grant(1, 'first_win', 300);
  db.prepare('UPDATE user_companion_progress SET job_xp=300 WHERE user_id=1 AND item_id=?').run(trained);
  add(newCompanion);
  add(sold);
  db.prepare('INSERT INTO user_companion_progress(user_id,item_id,xp,job_xp) VALUES(1,?,600,600)').run(sold);
  db.prepare('UPDATE user_collectibles SET quantity=0 WHERE user_id=1 AND item_id=?').run(sold);
  assert.deepEqual(store.levelStats(), { totalLevels: 2, totalJobLevels: 2, averageLevel: 1, averageJobLevel: 1 });
});

test('regular XP and EV obey separate player-equivalent buffers without reducing earned levels', t => {
  const caps = { normalLevel: 1, jobMaxXp: 2999 };
  const { db, store, add } = fixture(t, () => caps);
  const id = db.prepare("SELECT item_id FROM companion_event_assignments WHERE event='first_win'").pluck().get();
  add(id);
  store.grant(1, 'first_win', 298.5);
  store.grant(1, 'first_win', 2);
  assert.equal(store.snapshot(1).companions[id].xp, 299);
  caps.normalLevel = 2;
  store.grant(1, 'first_win', 1);
  assert.equal(store.snapshot(1).companions[id].level, 2);
  caps.normalLevel = 0;
  store.grant(1, 'first_win', 4000);
  assert.equal(store.snapshot(1).companions[id].xp, 599);
  db.prepare('UPDATE user_companion_progress SET job_xp=298 WHERE user_id=1 AND item_id=?').run(id);
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.recordJobEvent(1, 'first_win'), false);
  assert.equal(store.snapshot(1).companions[id].job.eventsToNext, 1);
  caps.jobMaxXp = 5999;
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.snapshot(1).companions[id].job.level, 2);
  caps.jobMaxXp = 999;
  db.prepare('UPDATE user_companion_progress SET job_xp=598 WHERE user_id=1 AND item_id=?').run(id);
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.recordJobEvent(1, 'first_win'), false);
  assert.equal(store.snapshot(1).companions[id].job.xp, 599);
});

test('upgrade availability uses the lowest eligible XP or digging price', t => {
  const { db, store, add } = fixture(t, undefined, { assignments: [['pumpkin', 'first_win']] });
  add('pumpkin');
  assert.equal(store.nextUpgradeCost(1), null);
  store.grant(1, 'first_win', 100);
  assert.equal(store.nextUpgradeCost(1), 1);
  db.prepare("UPDATE user_companion_progress SET job_xp=100 WHERE user_id=1 AND item_id='pumpkin'").run();
  assert.equal(store.upgrade(1, 'pumpkin', 0).ok, true);
  assert.equal(store.nextUpgradeCost(1), 10);
  assert.equal(runInImpersonationContext(true, () => store.nextUpgradeCost(1)), null);
});

test('owned companions dig and earn milestone rubies only from their own events', t => {
  const { db, store, add } = fixture(t);
  const id = db.prepare("SELECT item_id FROM companion_event_assignments WHERE event='first_win'").get().item_id;
  assert.equal(store.recordJobEvent(1, 'first_win'), false);
  add(id);
  assert.equal(store.recordJobEvent(1, 'battlesim_win'), false);
  assert.deepEqual(store.upgrade(1, id, 0, true), { error: 'digging_cap_reached' });
  for (let i = 0; i < 99; i++) assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.snapshot(1).companions[id].job.xp, 99);
  assert.equal(store.recordJobEvent(1, 'first_win_ow'), true);
  assert.deepEqual(store.snapshot(1).companions[id].job,
    { xp: 100, level: 1, upgrades: 0, progress: 0, eventsToNext: 200, diggingProgress: 0.00001, nextUpgradeCost: 10 });
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 2);
  assert.deepEqual(db.prepare('SELECT kind FROM companion_ruby_rewards ORDER BY kind').pluck().all(), ['digging', 'job_level']);
  assert.equal(store.rewardSnapshot(1)[id].rubies, 2);
  assert.equal(store.snapshot(1).companions[id].rubiesContributed, 2);
  assert.deepEqual(store.upgrade(1, id, 0, true), { ok: true });
  assert.equal(store.snapshot(1).coinsBalance, 0);
  assert.deepEqual(store.upgrade(1, id, 0, true), { error: 'price_changed' });
  store.recordJobEvent(1, 'first_win');
  assert.equal(store.snapshot(1).companions[id].job.diggingProgress, 0.01003);
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.snapshot(1).companions[id].job.xp, 102);
  assert.equal(store.snapshot(1).companions[id].job.diggingProgress, 0.02005);
  assert.deepEqual(store.upgrade(1, id, 1, true), { error: 'digging_cap_reached' });
});

test('companion upgrades charge their listed price and reject stale levels or missing ownership', t => {
  const { store, add } = fixture(t, undefined, { assignments: [['pumpkin', 'first_win']] });
  add('pumpkin', 2);
  assert.deepEqual(store.upgrade(1, 'mummy', 0), { error: 'not_owned' });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { error: 'cap_reached' });
  store.grant(1, 'first_win', 300);
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { ok: true });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { error: 'price_changed' });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 1), { ok: true });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 2), { error: 'cap_reached' });
  assert.deepEqual(runInImpersonationContext(true, () => store.upgrade(1, 'pumpkin', 2)), { error: 'unavailable' });
  assert.equal(store.snapshot(1).coinsBalance, 7);
});

test('events are unique and only the matching owned type applies its own fractional boost', t => {
  const { db, store, add } = fixture(t);
  const assignments = db.prepare('SELECT item_id,event FROM companion_event_assignments').all();
  assert.deepEqual(assignments.map(row => row.event).sort(), ['battlesim_win', 'first_win']);
  const id = assignments.find(row => row.event === 'first_win').item_id;
  add(id);
  store.grant(1, 'first_win', 100);
  const partial = store.bonus(1, 'first_win_ow', 500);
  assert.deepEqual(partial, { id, xp: 0, carry: 0.5 });
  store.recordBonus(1, partial, 0, true);
  assert.deepEqual(store.rewardSnapshot(1), { [id]: { xp: 0, level: 1, heartbeat: false } });
  assert.equal(store.bonus(1, 'battlesim_win', 500), null);
  assert.deepEqual(store.bonus(1, 'first_win', 500), { id, xp: 1, carry: 0 });
  store.recordBonus(1, { id, carry: 0.5 }, 1, false);
  assert.deepEqual(store.rewardSnapshot(1), { [id]: { xp: 1, level: 1, heartbeat: false } });
  assert.deepEqual(store.upgrade(1, id, 0), { ok: true });
  assert.deepEqual(store.bonus(1, 'first_win', 1000), { id, xp: 2, carry: 0.5 });
});

test('one-time account events are replaced without changing existing repeatable assignments', t => {
  const { db, store, add } = fixture(t, undefined, {
    assignments: [['ribbon-gift', 'public_profile'], ['pumpkin', 'battlesim_win']],
    extraEvents: ['public_profile', 'upload_avatar', 'export_all', 'lucky_coin_xp_backfill', 'visit_node'],
  });
  const assigned = new Map(db.prepare('SELECT item_id,event FROM companion_event_assignments')
    .all().map(row => [row.item_id, row.event]));
  assert.equal(assigned.get('ribbon-gift'), 'visit_node');
  assert.equal(assigned.get('pumpkin'), 'battlesim_win');
  assert.deepEqual([...assigned.values()].sort(), ['battlesim_win', 'first_win', 'visit_node']);
  add('ribbon-gift');
  assert.equal(store.recordJobEvent(1, 'public_profile', { ref: '1' }), false);
  assert.equal(store.recordJobEvent(1, 'visit_node', { ref: '1:2' }), true);
});

test('a legacy Heartbeat companion switches to discovering sections and earns EV only for the replacement', t => {
  const { store, add } = fixture(t, undefined, {
    assignments: [['candle-crown', 'idle_heartbeat']],
    extraEvents: ['discover_node'],
  });
  add('candle-crown');
  assert.equal(store.snapshot(1).companions['candle-crown'].event, 'discover_node');
  assert.equal(store.bonus(1, 'idle_heartbeat', 1000), null);
  assert.equal(store.recordJobEvent(1, 'idle_heartbeat'), false);
  assert.equal(store.recordJobEvent(1, 'discover_node'), true);
  assert.equal(store.snapshot(1).companions['candle-crown'].job.xp, 1);
});

test('regular companion XP awards alternating crystals once per owned type', t => {
  const { db, store, add } = fixture(t, undefined, { assignments: [['pumpkin', 'first_win'], ['mummy', 'battlesim_win']] });
  add('pumpkin');
  add('mummy');
  store.grant(1, 'first_win', 499998.5);
  assert.equal(store.snapshot(1).companions.pumpkin.xpToNext > 0, true);
  assert.equal(store.rewardSnapshot(1).pumpkin.rubies, undefined);
  store.grant(1, 'first_win', 1.5);
  assert.equal(store.rewardSnapshot(1).pumpkin.rubies, 1);
  assert.equal(store.rewardSnapshot(1).mummy, undefined);
  assert.equal(db.prepare('SELECT rubies_earned FROM user_rubies WHERE user_id=1').pluck().get(), 1);
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), undefined);
  store.grant(1, 'first_win', 500000);
  assert.equal(store.rewardSnapshot(1).pumpkin.diamonds, 1);
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 1);
  assert.equal(db.prepare('SELECT rubies_earned FROM user_rubies WHERE user_id=1').pluck().get(), 1);
  store.grant(1, 'first_win', 1000000);
  assert.equal(store.rewardSnapshot(1).pumpkin.diamonds, 2);
  assert.equal(store.rewardSnapshot(1).mummy, undefined);
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 2);
  assert.equal(db.prepare('SELECT rubies_earned FROM user_rubies WHERE user_id=1').pluck().get(), 2);
  db.exec("UPDATE user_companion_progress SET xp=499999 WHERE item_id='pumpkin'; UPDATE user_companion_progress SET xp=2000000 WHERE item_id='pumpkin'");
  assert.equal(db.prepare('SELECT count(*) FROM companion_xp_gem_rewards').pluck().get(), 4);
});

test('one migration rebuilds matching XP, refunds both upgrade types and removes companion player XP once', t => {
  const { db, store } = fixture(t, undefined, { assignments: [['pumpkin', 'first_win'], ['mummy', 'battlesim_win']] });
  db.exec(`ALTER TABLE users ADD COLUMN xp_from_boost INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN xp_boost_pct INTEGER NOT NULL DEFAULT 0;
    CREATE TABLE currency_migrations(name TEXT PRIMARY KEY);
    CREATE TABLE notifications(user_id INTEGER,type TEXT,payload TEXT);
    CREATE TABLE companion_listings(buyer_id INTEGER,item_id TEXT,status TEXT,closed_at INTEGER);
    CREATE TABLE xp_events(id INTEGER PRIMARY KEY,user_id INTEGER,event TEXT,ref TEXT,created_at INTEGER);
    UPDATE users SET xp=4500,xp_from_boost=200,xp_boost_pct=15,coins_spent=33 WHERE id=1;`);
  const claimed = Date.parse('2026-11-16T12:00:00Z');
  const collectible = db.prepare('INSERT INTO user_collectibles(user_id,item_id,seen_at,quantity) VALUES(1,?,?,1)');
  collectible.run('pumpkin',claimed+10000);
  collectible.run('mummy',claimed);
  db.prepare('INSERT INTO user_collectible_occurrences(user_id,item_id,occurrence,collected_at) VALUES(1,?,?,?)').run('pumpkin','first',claimed);
  db.exec(`INSERT INTO user_companion_progress(user_id,item_id,xp,job_xp,upgrades,dig_upgrades,xp_contributed,bonus_carry)
    VALUES(1,'pumpkin',2900,1020,2,2,125,0.5),(1,'mummy',1500,100,0,0,12,0);`);
  const event = db.prepare('INSERT INTO xp_events(user_id,event,ref,created_at) VALUES(1,?,?,?)');
  const timestamp = Math.floor(claimed/1000);
  event.run('first_win','1',timestamp-1);
  event.run('first_win','2',timestamp+1);
  event.run('first_win_ow','3',timestamp+2);
  event.run('battlesim_win','4',timestamp+3);
  event.run('idle_heartbeat','5',timestamp+4);
  const config = {
    xpConfig: [{event:'first_win',amount:100},{event:'first_win_ow',amount:150},
      {event:'battlesim_win',amount:10},{event:'idle_heartbeat',amount:1000}],
    normalCap: 10,
    computeLevel: xp => Math.floor((Math.sqrt(1 + 8*xp/1000)-1)/2),
    xpForLevel: level => 500*level*(level+1),
    coinBalance: account => account.bonus_coins-account.coins_spent,
  };
  const plan = migrateCompanionEventProgression(db, config);
  assert.deepEqual(plan.playerXp,[{userId:1,xp:137}]);
  assert.deepEqual(plan.refunds,[{userId:1,xpUpgrades:2,diggingUpgrades:2,gold:33}]);
  const result = store.snapshot(1);
  assert.equal(result.companions.pumpkin.xp,250);
  assert.equal(result.companions.mummy.xp,10);
  assert.equal(result.companions.pumpkin.job.xp,1020);
  assert.equal(result.companions.pumpkin.xpContributed,0);
  assert.equal(result.companions.pumpkin.job.upgrades,0);
  assert.equal(result.coinsBalance,10);
  assert.deepEqual(db.prepare('SELECT xp,xp_from_boost,xp_boost_pct FROM users WHERE id=1').get(),{xp:4363,xp_from_boost:63,xp_boost_pct:15});
  assert.equal(migrateCompanionEventProgression(db, config),null);
  assert.equal(db.prepare('SELECT COUNT(*) FROM notifications').pluck().get(),1);
});

test('tenfold rebalance awards only new job and digging milestones on restart', t => {
  const { db, add } = fixture(t, undefined, { assignments: [['pumpkin', 'first_win']] });
  add('pumpkin');
  db.exec(`DELETE FROM companion_progression_migrations;
    INSERT INTO user_companion_progress(user_id,item_id,xp,job_xp,upgrades,dig_upgrades,dig_progress,dig_rubies)
      VALUES(1,'pumpkin',5500,1020,1,1,25000,1);
    INSERT INTO companion_ruby_rewards(user_id,item_id,kind,milestone)
      VALUES(1,'pumpkin','job_level',1),(1,'pumpkin','digging',1);
    INSERT INTO user_diamonds(user_id,diamonds_earned) VALUES(1,2);`);
  const config = {
    computeLevel: xp => Math.floor((Math.sqrt(1 + 8*xp/1000)-1)/2),
    xpForLevel: level => 500*level*(level+1),
    coinBalance: account => account.bonus_coins-account.coins_spent,
  };
  const migrated = new Database(db.serialize());
  t.after(() => migrated.close());
  const store = initializeCompanionProgression(migrated, [{event:'first_win',amount:10}], config);
  const companion = store.snapshot(1).companions.pumpkin;
  assert.equal(companion.level, 10);
  assert.equal(companion.job.level, 4);
  assert.equal(companion.job.xp, 1020);
  assert.equal(companion.job.diggingProgress, 0.25);
  assert.equal(companion.upgrades, 1);
  assert.equal(companion.job.upgrades, 1);
  assert.equal(companion.rubiesContributed, 14);
  assert.equal(migrated.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 14);
  const reopened = new Database(migrated.serialize());
  t.after(() => reopened.close());
  initializeCompanionProgression(reopened, [{event:'first_win',amount:10}], config);
  assert.equal(reopened.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 14);
});
