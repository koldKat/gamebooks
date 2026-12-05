'use strict';

const { RUBY_INTERVAL, DIAMOND_INTERVAL } = require('./player-xp-gems');

function initializeCompanionXpGems(db) {
  db.transaction(() => {
    db.exec(`CREATE TABLE IF NOT EXISTS companion_xp_gem_rewards (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      milestone INTEGER NOT NULL CHECK(milestone>0 AND milestone%${RUBY_INTERVAL}=0),
      currency TEXT NOT NULL CHECK(currency=CASE WHEN milestone%${DIAMOND_INTERVAL}=0 THEN 'diamonds' ELSE 'rubies' END),
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      PRIMARY KEY(user_id,item_id,milestone)
    );
    DROP TRIGGER IF EXISTS credit_companion_xp_gem;
    CREATE TRIGGER IF NOT EXISTS credit_companion_xp_gem_wallet AFTER INSERT ON companion_xp_gem_rewards BEGIN
      INSERT INTO user_diamonds(user_id,diamonds_earned) SELECT NEW.user_id,1 WHERE NEW.currency='diamonds'
        ON CONFLICT(user_id) DO UPDATE SET diamonds_earned=diamonds_earned+1;
      INSERT INTO user_rubies(user_id,rubies_earned) SELECT NEW.user_id,1 WHERE NEW.currency='rubies'
        ON CONFLICT(user_id) DO UPDATE SET rubies_earned=rubies_earned+1;
    END;`);

    // Keep a separate permanent ledger per companion type. Recovering XP after
    // a correction cannot pay thresholds already in the ledger.
    const award = (user, item, xp) => `INSERT INTO companion_xp_gem_rewards(user_id,item_id,milestone,currency)
      SELECT ${user},${item},milestone,CASE WHEN milestone%${DIAMOND_INTERVAL}=0 THEN 'diamonds' ELSE 'rubies' END
      FROM (
        WITH RECURSIVE crossed(milestone) AS (
          SELECT COALESCE(MAX(milestone),0)+${RUBY_INTERVAL} FROM companion_xp_gem_rewards
            WHERE user_id=${user} AND item_id=${item}
          UNION ALL
          SELECT milestone+${RUBY_INTERVAL} FROM crossed WHERE milestone+${RUBY_INTERVAL}<=ROUND(${xp},6)
        ) SELECT milestone FROM crossed
      ) WHERE milestone<=ROUND(${xp},6);`;
    const insert = award('NEW.user_id','NEW.item_id','NEW.xp');
    db.exec(`CREATE TRIGGER IF NOT EXISTS companion_xp_gems_update AFTER UPDATE OF xp ON user_companion_progress
      WHEN CAST(ROUND(NEW.xp,6)/${RUBY_INTERVAL} AS INTEGER)>CAST(ROUND(OLD.xp,6)/${RUBY_INTERVAL} AS INTEGER)
      BEGIN ${insert} END;
      CREATE TRIGGER IF NOT EXISTS companion_xp_gems_insert AFTER INSERT ON user_companion_progress
      WHEN ROUND(NEW.xp,6)>=${RUBY_INTERVAL} BEGIN ${insert} END;`);
    const existing = db.prepare(`SELECT user_id,item_id,xp FROM user_companion_progress p
      WHERE ROUND(p.xp,6)>=${RUBY_INTERVAL}+COALESCE((SELECT MAX(milestone) FROM companion_xp_gem_rewards
        WHERE user_id=p.user_id AND item_id=p.item_id),0)`).all();
    const backfill = db.prepare(award('@user_id','@item_id','@xp'));
    for (const companion of existing) backfill.run(companion);
  }).immediate();
}

module.exports = { initializeCompanionXpGems };
