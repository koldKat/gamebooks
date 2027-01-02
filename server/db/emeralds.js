'use strict';

// Permanent milestone counters survive corrections, repeated requests and restarts.
const earnedStatements = new WeakMap();
const activitySources = [
  ['user_rubies', 'lucky_coins_claimed', 'lucky-coins'],
  ['vote_gem_totals', 'votes', 'ratings'],
  ['completed_run_gem_totals', 'runs', 'completed-runs'],
  ['shared_run_gem_totals', 'runs', 'shared-runs'],
  ['sim_battle_gem_totals', 'battles', 'sim-battles'],
];

function initializeEmeralds(db) {
  db.transaction(() => {
    db.exec(`CREATE TABLE IF NOT EXISTS user_emeralds (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      emeralds_earned INTEGER NOT NULL DEFAULT 0 CHECK(emeralds_earned>=0),
      emeralds_bought INTEGER NOT NULL DEFAULT 0 CHECK(emeralds_bought>=0),
      emeralds_spent INTEGER NOT NULL DEFAULT 0 CHECK(emeralds_spent>=0),
      CHECK(emeralds_earned+emeralds_bought>=emeralds_spent));
      CREATE TABLE IF NOT EXISTS emerald_market (id INTEGER PRIMARY KEY CHECK(id=1),
        emeralds INTEGER NOT NULL DEFAULT 0 CHECK(emeralds>=0));
      INSERT OR IGNORE INTO emerald_market(id) VALUES(1);
      CREATE TABLE IF NOT EXISTS emerald_exchanges (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        request_id TEXT NOT NULL, emeralds INTEGER NOT NULL CHECK(emeralds>0),
        rate INTEGER NOT NULL CHECK(rate>0), gold_coins INTEGER NOT NULL CHECK(gold_coins>0),
        direction TEXT NOT NULL CHECK(direction IN ('sell','buy')),
        created_at INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(user_id,request_id));
      CREATE TABLE IF NOT EXISTS emerald_reward_totals (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        source TEXT NOT NULL, item_id TEXT NOT NULL DEFAULT '',
        awarded INTEGER NOT NULL CHECK(awarded>=0), PRIMARY KEY(user_id,source,item_id));
      CREATE TABLE IF NOT EXISTS event_diamond_rewards (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        awarded INTEGER NOT NULL CHECK(awarded>=0));
      CREATE TRIGGER IF NOT EXISTS credit_emerald_milestone_insert
        AFTER INSERT ON emerald_reward_totals WHEN NEW.awarded>0 BEGIN
          INSERT INTO user_emeralds(user_id,emeralds_earned) VALUES(NEW.user_id,NEW.awarded)
            ON CONFLICT(user_id) DO UPDATE SET emeralds_earned=emeralds_earned+NEW.awarded;
        END;
      CREATE TRIGGER IF NOT EXISTS credit_emerald_milestone_update
        AFTER UPDATE OF awarded ON emerald_reward_totals WHEN NEW.awarded>OLD.awarded BEGIN
          INSERT INTO user_emeralds(user_id,emeralds_earned) VALUES(NEW.user_id,NEW.awarded-OLD.awarded)
            ON CONFLICT(user_id) DO UPDATE SET emeralds_earned=emeralds_earned+NEW.awarded-OLD.awarded;
        END;
      CREATE TRIGGER IF NOT EXISTS credit_event_diamond_insert AFTER INSERT ON event_diamond_rewards
        WHEN NEW.awarded>0 BEGIN
          INSERT INTO user_diamonds(user_id,diamonds_earned) VALUES(NEW.user_id,NEW.awarded)
            ON CONFLICT(user_id) DO UPDATE SET diamonds_earned=diamonds_earned+NEW.awarded;
        END;
      CREATE TRIGGER IF NOT EXISTS credit_event_diamond_update AFTER UPDATE OF awarded ON event_diamond_rewards
        WHEN NEW.awarded>OLD.awarded BEGIN
          INSERT INTO user_diamonds(user_id,diamonds_earned) VALUES(NEW.user_id,NEW.awarded-OLD.awarded)
            ON CONFLICT(user_id) DO UPDATE SET diamonds_earned=diamonds_earned+NEW.awarded-OLD.awarded;
        END;`);
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='admin_crystal_gold'").get()) {
      // Credit the existing pool once for each newly generated crystal.
      db.exec(`CREATE TRIGGER IF NOT EXISTS admin_crystal_gold_emerald_insert AFTER INSERT ON user_emeralds
        WHEN NEW.emeralds_earned>0 BEGIN UPDATE admin_crystal_gold SET generated=generated+NEW.emeralds_earned WHERE id=1; END;
        CREATE TRIGGER IF NOT EXISTS admin_crystal_gold_emerald_update AFTER UPDATE OF emeralds_earned ON user_emeralds
        WHEN NEW.emeralds_earned<>OLD.emeralds_earned BEGIN UPDATE admin_crystal_gold SET generated=generated+NEW.emeralds_earned-OLD.emeralds_earned WHERE id=1; END;`);
    }
    if (!db.pragma('table_info(emerald_market)').some(column => column.name==='emeralds_mined')) {
      db.exec('ALTER TABLE emerald_market ADD COLUMN emeralds_mined INTEGER NOT NULL DEFAULT 0 CHECK(emeralds_mined>=0)');
    }
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='admin_crystal_gold'").get()) {
      db.exec(`CREATE TRIGGER IF NOT EXISTS admin_crystal_gold_emerald_market
        AFTER UPDATE OF emeralds_mined ON emerald_market WHEN NEW.emeralds_mined>OLD.emeralds_mined BEGIN
          UPDATE admin_crystal_gold SET generated=generated+NEW.emeralds_mined-OLD.emeralds_mined WHERE id=1;
        END;`);
    }
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='diamond_market'").get()) {
      // The market total includes import rewards. Only digging awards count towards
      // the next digging milestone. Reconstruct these once, independently of stock.
      if (!db.pragma('table_info(emerald_market)').some(column => column.name === 'dig_emeralds_mined')) {
        db.exec(`DROP TRIGGER IF EXISTS mine_market_emeralds;
          ALTER TABLE emerald_market ADD COLUMN dig_emeralds_mined INTEGER NOT NULL DEFAULT 0
            CHECK(dig_emeralds_mined >= 0);`);
        const hasReceipts = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='book_import_mining'").get();
        const imported = hasReceipts
          ? db.prepare('SELECT COUNT(*) FROM book_import_mining WHERE ordinal % 50 = 25').pluck().get()
          : 0;
        db.prepare('UPDATE emerald_market SET dig_emeralds_mined = MAX(0, emeralds_mined - ?) WHERE id=1').run(imported);
      }
      // Credit only the shortfall through the existing crystal-to-gold trigger.
      const creditDigging = earned => `UPDATE emerald_market SET
        emeralds = emeralds + (${earned} - dig_emeralds_mined),
        emeralds_mined = emeralds_mined + (${earned} - dig_emeralds_mined),
        dig_emeralds_mined = ${earned}
        WHERE id=1 AND ${earned} > dig_emeralds_mined;`;
      db.exec(`CREATE TRIGGER IF NOT EXISTS mine_market_emeralds AFTER UPDATE OF dig_events ON diamond_market
        WHEN NEW.id=1 AND NEW.dig_events/5000 > OLD.dig_events/5000 BEGIN
          ${creditDigging('NEW.dig_events/5000')}
        END;
        ${creditDigging('(SELECT dig_events/5000 FROM diamond_market WHERE id=1)')}`);
    }
    const upsert = `ON CONFLICT(user_id,source,item_id) DO UPDATE SET awarded=excluded.awarded
      WHERE excluded.awarded>emerald_reward_totals.awarded`;
    function installSource(table, column, source, units, offset, userColumn = 'user_id', itemColumn = null) {
      const count = value => `CAST((MAX(0,ROUND(${value},6))+${offset})/${units} AS INTEGER)`;
      const prefix = `emerald_${source.replaceAll('-','_')}`;
      const item = itemColumn ? `NEW.${itemColumn}` : "''";
      const insert = `INSERT INTO emerald_reward_totals(user_id,source,item_id,awarded)
        SELECT NEW.${userColumn},'${source}',${item},${count(`NEW.${column}`)}
        WHERE ${count(`NEW.${column}`)}>0 ${upsert};`;
      db.exec(`CREATE TRIGGER IF NOT EXISTS ${prefix}_insert AFTER INSERT ON ${table} BEGIN ${insert} END;
        CREATE TRIGGER IF NOT EXISTS ${prefix}_update AFTER UPDATE OF ${column} ON ${table}
        WHEN ${count(`NEW.${column}`)}>${count(`OLD.${column}`)} BEGIN ${insert} END;
        INSERT INTO emerald_reward_totals(user_id,source,item_id,awarded)
          SELECT ${userColumn},'${source}',${itemColumn || "''"},${count(column)} FROM ${table}
          WHERE ${count(column)}>0 ${upsert};`);
    }
    for (const [table,column,source] of activitySources) installSource(table,column,source,50,25);
    installSource('users','xp','player-xp',500000,250000,'id');
    installSource('user_companion_progress','xp','companion-xp',500000,250000,'user_id','item_id');
    installSource('user_rubies','qualifying_events','digging',500,0);
    // Prior attained XP milestones also establish the historical floor after XP corrections.
    db.exec(`INSERT INTO emerald_reward_totals(user_id,source,item_id,awarded)
      SELECT user_id,'player-xp','',CAST((MAX(milestone)+250000)/500000 AS INTEGER)
      FROM player_xp_gem_rewards GROUP BY user_id HAVING MAX(milestone)>=250000 ${upsert};
      INSERT INTO emerald_reward_totals(user_id,source,item_id,awarded)
      SELECT user_id,'companion-xp',item_id,CAST((MAX(milestone)+250000)/500000 AS INTEGER)
      FROM companion_xp_gem_rewards GROUP BY user_id,item_id HAVING MAX(milestone)>=250000 ${upsert};
      CREATE TRIGGER IF NOT EXISTS digging_diamond_insert AFTER INSERT ON user_rubies
        WHEN NEW.qualifying_events>=5000 BEGIN
          INSERT INTO event_diamond_rewards(user_id,awarded) VALUES(NEW.user_id,NEW.qualifying_events/5000)
            ON CONFLICT(user_id) DO UPDATE SET awarded=excluded.awarded WHERE excluded.awarded>event_diamond_rewards.awarded;
        END;
      CREATE TRIGGER IF NOT EXISTS digging_diamond_update AFTER UPDATE OF qualifying_events ON user_rubies
        WHEN NEW.qualifying_events/5000>OLD.qualifying_events/5000 BEGIN
          INSERT INTO event_diamond_rewards(user_id,awarded) VALUES(NEW.user_id,NEW.qualifying_events/5000)
            ON CONFLICT(user_id) DO UPDATE SET awarded=excluded.awarded WHERE excluded.awarded>event_diamond_rewards.awarded;
        END;
      INSERT INTO event_diamond_rewards(user_id,awarded)
        SELECT user_id,qualifying_events/5000 FROM user_rubies WHERE qualifying_events>=5000
        ON CONFLICT(user_id) DO UPDATE SET awarded=excluded.awarded WHERE excluded.awarded>event_diamond_rewards.awarded;`);
    // Notifications use the same earned-only principle as the other crystals.
    db.exec(`CREATE TRIGGER IF NOT EXISTS notify_emerald_earned_insert AFTER INSERT ON user_emeralds
      WHEN NEW.emeralds_earned>0 BEGIN
        INSERT INTO notifications(user_id,type,payload) VALUES(NEW.user_id,'emerald_gain',
          json_object('amount',NEW.emeralds_earned,'balance',NEW.emeralds_earned+NEW.emeralds_bought-NEW.emeralds_spent));
      END;
      CREATE TRIGGER IF NOT EXISTS notify_emerald_earned_update AFTER UPDATE OF emeralds_earned ON user_emeralds
      WHEN NEW.emeralds_earned>OLD.emeralds_earned BEGIN
        INSERT INTO notifications(user_id,type,payload) VALUES(NEW.user_id,'emerald_gain',
          json_object('amount',NEW.emeralds_earned-OLD.emeralds_earned,'balance',NEW.emeralds_earned+NEW.emeralds_bought-NEW.emeralds_spent));
      END;`);
  }).immediate();
  earnedStatements.set(db, db.prepare('SELECT emeralds_earned FROM user_emeralds WHERE user_id=?').pluck());
}

function emeraldEarned(db,userId) { return earnedStatements.get(db)?.get(userId) || 0; }

function emeraldRate(db) {
  // The same App Lvl formula used by the app XP summary, based on the maintained aggregate.
  const row = db.prepare('SELECT total_player_xp,user_count FROM job_xp_policy WHERE id=1').get();
  return Math.max(0, Math.floor((-1 + Math.sqrt(1 + 8 * Math.max(0,row.total_player_xp) / Math.max(1,row.user_count*1000))) / 2));
}

function emeraldInfoForUser(db,userId,companions = {}) {
  const row = db.prepare(`SELECT e.*, (SELECT emeralds FROM emerald_market WHERE id=1) AS stock
    FROM users u LEFT JOIN user_emeralds e ON e.user_id=u.id WHERE u.id=?`).get(userId);
  if (!row) return {};
  const rate = emeraldRate(db);
  const companionRewards = { ...companions };
  for (const {item_id,awarded} of db.prepare("SELECT item_id,awarded FROM emerald_reward_totals WHERE user_id=? AND source='companion-xp'").all(userId)) {
    companionRewards[item_id] = { xp:0,level:0,...companionRewards[item_id],emeralds:awarded };
  }
  return { emeraldsEarned: row.emeralds_earned || 0, emeraldsBought: row.emeralds_bought || 0,
    emeraldsExchanged: row.emeralds_spent || 0, emeraldsBalance: (row.emeralds_earned || 0)+(row.emeralds_bought || 0)-(row.emeralds_spent || 0),
    emeraldExchangeRate:rate, emeraldBuyRate:rate, emeraldPurchaseStock:row.stock || 0, companionRewards };
}

module.exports = { initializeEmeralds, emeraldRate, emeraldEarned, emeraldInfoForUser };
