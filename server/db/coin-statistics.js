'use strict';

// Wallet credits include exchange proceeds. Earnings exclude transfers and refunds.
const excludedCredits = "'diamond_exchange','ruby_exchange','emerald_exchange','gem_sale_adjustment','companion_sale','shop_refund'";
const marketPurchases = db => `
  SELECT user_id,gold_coins AS cost FROM diamond_exchanges WHERE direction='buy'
  UNION ALL SELECT user_id,gold_coins FROM ruby_exchanges WHERE direction='buy'
  UNION ALL SELECT buyer_id,price FROM companion_listings WHERE status='sold'
  ${db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='emerald_exchanges'").get() ? "UNION ALL SELECT user_id,gold_coins FROM emerald_exchanges WHERE direction='buy'" : ""}
`;

function nonEarningGold(db, userId) {
  return (userId == null
    ? db.prepare(`SELECT COALESCE(SUM(amount),0) AS total FROM coin_events WHERE event IN (${excludedCredits})`).get()
    : db.prepare(`SELECT COALESCE(SUM(amount),0) AS total FROM coin_events WHERE user_id=? AND event IN (${excludedCredits})`).get(userId)
  ).total;
}

function nonEarningGoldByUser(db) {
  return new Map(db.prepare(`SELECT user_id,SUM(amount) AS total FROM coin_events
    WHERE event IN (${excludedCredits}) GROUP BY user_id`).all().map(row => [row.user_id, row.total]));
}

function marketSpend(db) {
  return db.prepare(`SELECT COALESCE(SUM(cost),0) AS total FROM (${marketPurchases(db)})`).get().total;
}

function marketSpendByUser(db) {
  return new Map(db.prepare(`SELECT user_id,SUM(cost) AS total
    FROM (${marketPurchases(db)}) GROUP BY user_id`).all().map(row => [row.user_id,row.total]));
}

function initializeGoldShopSpending(db) {
  db.transaction(() => {
    db.exec(`CREATE TABLE IF NOT EXISTS user_gold_shop_spending (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      gold_spent INTEGER NOT NULL CHECK(gold_spent >= 0)
    )`);
    const migration = 'gold_shop_spending_backfilled';
    if (db.prepare('SELECT 1 FROM admin_settings WHERE key=?').get(migration)) return;
    db.exec(`WITH other_purchases AS (
      ${marketPurchases(db)}
      UNION ALL SELECT user_id,cost_gc FROM reading_unlocks WHERE cost_gc>0
      UNION ALL SELECT user_id,SUM(upgrades*(upgrades+1)/2+5*dig_upgrades*(dig_upgrades+1)) FROM user_companion_progress
        WHERE upgrades>0 OR dig_upgrades>0 GROUP BY user_id
    ), totals AS (SELECT user_id,SUM(cost) AS cost FROM other_purchases GROUP BY user_id)
    INSERT INTO user_gold_shop_spending (user_id,gold_spent)
      SELECT u.id,MAX(0,u.coins_spent-COALESCE(t.cost,0))
      FROM users u LEFT JOIN totals t ON t.user_id=u.id WHERE u.coins_spent>0`);
    db.prepare("INSERT INTO admin_settings (key,value) VALUES (?,'1')").run(migration);
  }).immediate();
}

function recordGoldShopPurchase(db, userId, cost) {
  db.prepare(`INSERT INTO user_gold_shop_spending (user_id,gold_spent) VALUES (?,?)
    ON CONFLICT(user_id) DO UPDATE SET gold_spent=gold_spent+excluded.gold_spent`).run(userId, cost);
}

function recordGoldShopRefund(db, userId, refund) {
  db.prepare('UPDATE user_gold_shop_spending SET gold_spent=MAX(0,gold_spent-?) WHERE user_id=?').run(refund, userId);
}

function goldShopSpent(db, userId) {
  return userId == null
    ? db.prepare('SELECT COALESCE(SUM(gold_spent),0) AS total FROM user_gold_shop_spending').get().total
    : db.prepare('SELECT gold_spent FROM user_gold_shop_spending WHERE user_id=?').get(userId)?.gold_spent ?? 0;
}

module.exports = { nonEarningGold, nonEarningGoldByUser, marketSpend, marketSpendByUser,
  initializeGoldShopSpending, recordGoldShopPurchase, recordGoldShopRefund, goldShopSpent };
