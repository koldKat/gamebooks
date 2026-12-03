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

test('equipped companions get full XP and distinct unequipped types split their own pool', t => {
  const { store, add } = fixture(t);
  const [equipped, ...others] = Object.keys(items).slice(0, 12);
  add(equipped, 3);
  others.forEach(id => add(id, 2));
  assert.deepEqual(store.setEquipment(1, equipped, true), { ok: true });
  store.grant(1, 1100);
  const { companions } = store.snapshot(1);
  assert.equal(companions[equipped].xp, 1100);
  assert.equal(companions[equipped].level, 1);
  for (const id of others) assert.equal(companions[id].xp, 100);
  store.grant(1, 1);
  assert.ok(Math.abs(store.snapshot(1).companions[others[0]].xp - (100 + 1/11)) < 1e-10);
  for (let i = 0; i < 10; i++) store.grant(1, 1);
  assert.ok(Math.abs(store.snapshot(1).companions[others[0]].xp - 101) < 1e-10);
  assert.equal(store.snapshot(2).equippedCount, 0);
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

test('upgrade availability uses the lowest eligible equipped XP or digging price', t => {
  const { db, store, add } = fixture(t, undefined, { assignments: [['pumpkin', 'idle_heartbeat']] });
  add('pumpkin');
  add('mummy');
  store.grant(1, 2000);
  assert.equal(store.nextEquippedUpgradeCost(1), null);
  store.setEquipment(1, 'pumpkin', true);
  assert.equal(store.nextEquippedUpgradeCost(1), 1);
  db.prepare("UPDATE user_companion_progress SET job_xp=1000 WHERE user_id=1 AND item_id='pumpkin'").run();
  assert.equal(store.nextEquippedUpgradeCost(1), 1);
  assert.equal(store.upgrade(1, 'pumpkin', 0).ok, true);
  assert.equal(store.nextEquippedUpgradeCost(1), 10);
  assert.equal(runInImpersonationContext(true, () => store.nextEquippedUpgradeCost(1)), null);
  store.setEquipment(1, 'pumpkin', false);
  assert.equal(store.nextEquippedUpgradeCost(1), null);
});

test('equipped companions dig and earn milestone rubies only from their own events', t => {
  const { db, store, add } = fixture(t);
  const id = db.prepare("SELECT item_id FROM companion_event_assignments WHERE event='first_win'").get().item_id;
  assert.equal(store.recordJobEvent(1, 'first_win'), false);
  add(id);
  assert.deepEqual(store.setEquipment(1, id, true), { ok: true });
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
  assert.deepEqual(store.setEquipment(1, id, false), { ok: true });
  assert.equal(store.recordJobEvent(1, 'first_win'), true);
  assert.equal(store.snapshot(1).companions[id].job.xp, 1002);
  assert.equal(store.snapshot(1).companions[id].job.diggingProgress, 0.001003);
  assert.deepEqual(store.upgrade(1, id, 1, true), { error: 'not_equipped' });
});

test('slot and upgrade payments are bounded, atomic and reject stale prices', t => {
  const { store, add } = fixture(t);
  assert.deepEqual(store.slotInfo(1), { slots: 1, nextSlotCost: 1, slotPurchaseAvailable: false });
  add('pumpkin', 2);
  assert.deepEqual(store.buySlot(1, 1), { error: 'cap_reached' });
  assert.equal(store.snapshot(1).coinsBalance, 10);
  add('mummy');
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { error: 'not_equipped' });
  assert.deepEqual(store.setEquipment(1, 'pumpkin', true), { ok: true });
  assert.deepEqual(store.setEquipment(1, 'pumpkin', true), { ok: true });
  assert.deepEqual(store.setEquipment(1, 'mummy', true), { error: 'slots_full' });
  assert.deepEqual(store.setEquipment(1, 'zombie', true), { error: 'not_owned' });
  assert.deepEqual(store.buySlot(1, 1), { ok: true });
  assert.deepEqual(store.buySlot(1, 1), { error: 'price_changed' });
  assert.deepEqual(store.slotInfo(1), { slots: 2, nextSlotCost: 2, slotPurchaseAvailable: false });
  assert.deepEqual(store.buySlot(1, 2), { error: 'cap_reached' });
  assert.deepEqual(store.setEquipment(1, 'mummy', true), { ok: true });
  store.grant(1, 3000);
  assert.equal(store.snapshot(1).companions.mummy.xp, 3000);
  assert.deepEqual(store.setEquipment(1, 'pumpkin', false), { ok: true });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { error: 'not_equipped' });
  assert.equal(store.snapshot(1).coinsBalance, 9);
  assert.equal(store.snapshot(1).companions.pumpkin.upgrades, 0);
  assert.deepEqual(store.setEquipment(1, 'pumpkin', true), { ok: true });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { ok: true });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { error: 'price_changed' });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 1), { ok: true });
  assert.deepEqual(store.upgrade(1, 'pumpkin', 2), { error: 'cap_reached' });
  add('zombie');
  assert.deepEqual(store.slotInfo(1), { slots: 2, nextSlotCost: 2, slotPurchaseAvailable: true });
  assert.deepEqual(store.buySlot(1, 2), { ok: true });
  add('santa');
  assert.deepEqual(store.buySlot(1, 3), { ok: true });
  add(Object.keys(items).find(id => !['pumpkin', 'mummy', 'zombie', 'santa'].includes(id)));
  assert.deepEqual(store.buySlot(1, 4), { error: 'insufficient_coins' });
  assert.deepEqual(runInImpersonationContext(true, () => store.buySlot(1, 4)), { error: 'unavailable' });
  assert.equal(store.snapshot(1).coinsBalance, 0);
});

test('events are unique and only the matching equipped type applies its own fractional boost', t => {
  const { db, store, add } = fixture(t);
  const assignments = db.prepare('SELECT item_id,event FROM companion_event_assignments').all();
  assert.deepEqual(assignments.map(row => row.event).sort(), ['battlesim_win', 'first_win', 'idle_heartbeat']);
  const id = assignments.find(row => row.event === 'first_win').item_id;
  add(id);
  store.grant(1, 1000);
  assert.equal(store.bonus(1, 'first_win', 500), null);
  store.setEquipment(1, id, true);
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

test('regular companion XP awards alternating crystals once per type, including unequipped shares', t => {
  const { db, store, add } = fixture(t);
  add('pumpkin');
  add('mummy');
  assert.deepEqual(store.setEquipment(1, 'pumpkin', true), { ok: true });
  store.grant(1, 499999.25);
  assert.equal(store.snapshot(1).companions.pumpkin.xpToNext > 0, true);
  assert.equal(store.rewardSnapshot(1).pumpkin.rubies, undefined);
  store.grant(1, 0.75);
  assert.equal(store.rewardSnapshot(1).pumpkin.rubies, 1);
  assert.equal(store.rewardSnapshot(1).mummy.rubies, 1);
  store.grant(1, 1500000);
  assert.equal(store.rewardSnapshot(1).pumpkin.diamonds, 2);
  assert.equal(store.rewardSnapshot(1).mummy.diamonds, 2);
  assert.equal(db.prepare('SELECT diamonds_earned FROM user_diamonds WHERE user_id=1').pluck().get(), 4);
  assert.equal(db.prepare('SELECT rubies_earned FROM user_rubies WHERE user_id=1').pluck().get(), 4);
  db.exec("UPDATE user_companion_progress SET xp=499999 WHERE item_id='pumpkin'; UPDATE user_companion_progress SET xp=2000000 WHERE item_id='pumpkin'");
  assert.equal(db.prepare('SELECT count(*) FROM companion_xp_gem_rewards').pluck().get(), 8);
});
