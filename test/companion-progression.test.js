'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { initializeCollectibles } = require('../server/db/collectibles');
const { initializeCompanionProgression } = require('../server/db/companion-progression');
const { runInImpersonationContext } = require('../server/impersonation-context');
const items = require('../public/js/seasonal-events/collectible-items.json');

function fixture(t) {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.pragma('foreign_keys=ON');
  db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, xp INTEGER DEFAULT 0,
    coins_spent INTEGER DEFAULT 0, bonus_coins INTEGER DEFAULT 10, bonus_gc_mint_purchased INTEGER DEFAULT 0);
    INSERT INTO users(id) VALUES(1),(2);`);
  initializeCollectibles(db);
  const store = initializeCompanionProgression(db, [
    { event: 'idle_heartbeat', amount: 1 },
    { event: 'first_win', amount: 10 },
    { event: 'first_win_ow', amount: 15 },
    { event: 'battlesim_win', amount: 10 },
    { event: 'party_formed', amount: 0 },
  ], {
    computeLevel: xp => Math.floor((Math.sqrt(1 + 8 * xp / 1000) - 1) / 2),
    xpForLevel: level => 500 * level * (level + 1),
    coinBalance: user => user.bonus_coins - user.coins_spent,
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

test('slot and upgrade payments are bounded, atomic and reject stale prices', t => {
  const { store, add } = fixture(t);
  assert.deepEqual(store.slotInfo(1), { slots: 1, nextSlotCost: 1, slotPurchaseAvailable: false });
  add('pumpkin', 2);
  assert.deepEqual(store.buySlot(1, 1), { error: 'cap_reached' });
  assert.equal(store.snapshot(1).coinsBalance, 10);
  add('mummy');
  assert.deepEqual(store.upgrade(1, 'pumpkin', 0), { error: 'cap_reached' });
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
