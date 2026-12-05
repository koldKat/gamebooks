'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { initializeCollectibles } = require('../server/db/collectibles');
const { initializeCompanionProgression } = require('../server/db/companion-progression');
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

test('all distinct companions share one player XP award and keep fractional XP', t => {
  const { store, add } = fixture(t);
  const ids = Object.keys(items).slice(0, 20);
  ids.slice(0, 10).forEach(id => add(id, 3));
  store.grant(1, 1000);
  for (const id of ids.slice(0, 10)) assert.equal(store.snapshot(1).companions[id].xp, 100);
  ids.slice(10).forEach(id => add(id, 2));
  store.grant(1, 1);
  assert.ok(Math.abs(store.snapshot(1).companions[ids[0]].xp - 100.05) < 1e-10);
  assert.ok(Math.abs(store.snapshot(1).companions[ids[19]].xp - 0.05) < 1e-10);
  for (let i = 0; i < 19; i++) store.grant(1, 1);
  assert.ok(Math.abs(store.snapshot(1).companions[ids[0]].xp - 101) < 1e-10);
  assert.ok(Math.abs(store.snapshot(1).companions[ids[19]].xp - 1) < 1e-10);
  assert.deepEqual(store.snapshot(2).companions, {});
});

test('companion level totals count currently owned types once, including level zero', t => {
  const { db, store, add } = fixture(t);
  const [trained, newCompanion, sold] = Object.keys(items);
  assert.deepEqual(store.levelStats(), { totalLevels: 0, averageLevel: 0 });
  add(trained, 3);
  store.grant(1, 3000);
  add(newCompanion);
  add(sold);
  db.prepare('INSERT INTO user_companion_progress(user_id,item_id,xp) VALUES(1,?,6000)').run(sold);
  db.prepare('UPDATE user_collectibles SET quantity=0 WHERE user_id=1 AND item_id=?').run(sold);
  assert.deepEqual(store.levelStats(), { totalLevels: 2, averageLevel: 1 });
});

test('regular XP and EV obey separate player-equivalent buffers without reducing earned levels', t => {
  const caps = { normalLevel: 1, jobMaxXp: 2999 };
  const { db, store, add } = fixture(t, () => caps);
  const id = db.prepare("SELECT item_id FROM companion_event_assignments WHERE event='first_win'").pluck().get();
  add(id);
  store.grant(1, 2998.5);
  store.grant(1, 2);
  assert.equal(store.snapshot(1).companions[id].xp, 2999);
  caps.normalLevel = 2;
  store.grant(1, 1);
  assert.equal(store.snapshot(1).companions[id].level, 2);
  caps.normalLevel = 0;
  store.grant(1, 4000);
  assert.equal(store.snapshot(1).companions[id].xp, 5999);
  db.prepare('UPDATE user_companion_progress SET job_xp=2998 WHERE user_id=1 AND item_id=?').run(id);
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.recordJobEvent(1, 'first_win'), false);
  assert.equal(store.snapshot(1).companions[id].job.eventsToNext, 1);
  caps.jobMaxXp = 5999;
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.snapshot(1).companions[id].job.level, 2);
  caps.jobMaxXp = 999;
  db.prepare('UPDATE user_companion_progress SET job_xp=5998 WHERE user_id=1 AND item_id=?').run(id);
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.recordJobEvent(1, 'first_win'), false);
  assert.equal(store.snapshot(1).companions[id].job.xp, 5999);
});

test('upgrade availability uses the lowest eligible XP or digging price', t => {
  const { db, store, add } = fixture(t, undefined, { assignments: [['pumpkin', 'idle_heartbeat']] });
  add('pumpkin');
  assert.equal(store.nextUpgradeCost(1), null);
  store.grant(1, 1000);
  assert.equal(store.nextUpgradeCost(1), 1);
  db.prepare("UPDATE user_companion_progress SET job_xp=1000 WHERE user_id=1 AND item_id='pumpkin'").run();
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
  for (let i = 0; i < 999; i++) assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.snapshot(1).companions[id].job.xp, 999);
  assert.equal(store.recordJobEvent(1, 'first_win_ow'), true);
  assert.deepEqual(store.snapshot(1).companions[id].job,
    { xp: 1000, level: 1, upgrades: 0, progress: 0, eventsToNext: 2000, diggingProgress: 0.000001, nextUpgradeCost: 10 });
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 2);
  assert.deepEqual(db.prepare('SELECT kind FROM companion_ruby_rewards ORDER BY kind').pluck().all(), ['digging', 'job_level']);
  assert.equal(store.rewardSnapshot(1)[id].rubies, 2);
  assert.equal(store.snapshot(1).companions[id].rubiesContributed, 2);
  assert.deepEqual(store.upgrade(1, id, 0, true), { ok: true });
  assert.equal(store.snapshot(1).coinsBalance, 0);
  assert.deepEqual(store.upgrade(1, id, 0, true), { error: 'price_changed' });
  store.recordJobEvent(1, 'first_win');
  assert.equal(store.snapshot(1).companions[id].job.diggingProgress, 0.001003);
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.snapshot(1).companions[id].job.xp, 1002);
  assert.equal(store.snapshot(1).companions[id].job.diggingProgress, 0.002005);
  assert.deepEqual(store.upgrade(1, id, 1, true), { error: 'digging_cap_reached' });
});

test('companion upgrades charge their listed price and reject stale levels or missing ownership', t => {
  const { store, add } = fixture(t);
  add('pumpkin', 2);
  assert.deepEqual(store.upgrade(1, 'mummy', 0), { error: 'not_owned' });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { error: 'cap_reached' });
  store.grant(1, 3000);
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
  assert.deepEqual(assignments.map(row => row.event).sort(), ['battlesim_win', 'first_win', 'idle_heartbeat']);
  const id = assignments.find(row => row.event === 'first_win').item_id;
  add(id);
  store.grant(1, 1000);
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
  assert.deepEqual([...assigned.values()].sort(), ['battlesim_win', 'first_win', 'idle_heartbeat', 'visit_node']);
  add('ribbon-gift');
  assert.equal(store.recordJobEvent(1, 'public_profile', { ref: '1' }), false);
  assert.equal(store.recordJobEvent(1, 'visit_node', { ref: '1:2' }), true);
});

test('regular companion XP awards alternating crystals once per owned type', t => {
  const { db, store, add } = fixture(t);
  add('pumpkin');
  add('mummy');
  store.grant(1, 999998.5);
  assert.equal(store.snapshot(1).companions.pumpkin.xpToNext > 0, true);
  assert.equal(store.rewardSnapshot(1).pumpkin.rubies, undefined);
  store.grant(1, 1.5);
  assert.equal(store.rewardSnapshot(1).pumpkin.rubies, 1);
  assert.equal(store.rewardSnapshot(1).mummy.rubies, 1);
  assert.equal(db.prepare('SELECT rubies_earned FROM user_rubies WHERE user_id=1').pluck().get(), 2);
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), undefined);
  store.grant(1, 1000000);
  assert.equal(store.rewardSnapshot(1).pumpkin.diamonds, 1);
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 2);
  assert.equal(db.prepare('SELECT rubies_earned FROM user_rubies WHERE user_id=1').pluck().get(), 2);
  store.grant(1, 2000000);
  assert.equal(store.rewardSnapshot(1).pumpkin.diamonds, 2);
  assert.equal(store.rewardSnapshot(1).mummy.diamonds, 2);
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 4);
  assert.equal(db.prepare('SELECT rubies_earned FROM user_rubies WHERE user_id=1').pluck().get(), 4);
  db.exec("UPDATE user_companion_progress SET xp=499999 WHERE item_id='pumpkin'; UPDATE user_companion_progress SET xp=2000000 WHERE item_id='pumpkin'");
  assert.equal(db.prepare('SELECT count(*) FROM companion_xp_gem_rewards').pluck().get(), 8);
});
