'use strict';

function wholeLuckyCoinXp(claims) {
  return Math.floor(claims * (claims + 1) / 20);
}

function luckyCoinClaimXp(claims) {
  return wholeLuckyCoinXp(claims) - wholeLuckyCoinXp(claims - 1);
}

function backfillLuckyCoinXp(db, awardXp) {
  return db.transaction(() => {
    db.exec(`CREATE TABLE IF NOT EXISTS lucky_coin_xp_backfill (
      id INTEGER PRIMARY KEY CHECK (id = 1)
    )`);
    if (db.prepare('SELECT 1 FROM lucky_coin_xp_backfill WHERE id = 1').get()) return;
    const claims = db.prepare(`SELECT d.user_id AS userId, d.lucky_coins_claimed AS count
      FROM user_diamonds d JOIN users u ON u.id = d.user_id
      WHERE d.lucky_coins_claimed > 0`).all();
    for (const { userId, count } of claims) {
      const xp = wholeLuckyCoinXp(count);
      if (xp > 0) awardXp(userId, 'lucky_coin_xp_backfill', 'v1', xp);
    }
    db.prepare('INSERT INTO lucky_coin_xp_backfill (id) VALUES (1)').run();
  }).immediate();
}

module.exports = { backfillLuckyCoinXp, luckyCoinClaimXp, wholeLuckyCoinXp };
