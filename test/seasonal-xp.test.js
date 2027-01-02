'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Database = require('better-sqlite3');
const { seasonalXpMultiplier, seasonalXpSeasons } = require('../server/seasonal-events');
const { initializeSeasonParticipation, recordSeasonParticipation } = require('../server/db/season-participation');
const { withPartyXpContext } = require('../server/seasonal-party-context');
const WIN_XP_EVENTS = ['win_run', 'first_win', 'first_win_ow', 'battlesim_win', 'won_all_series', 'won_all_anthology'];

test('no seasonal wildcard or party bonus can multiply job events', t => {
  const f = fixture(t);
  f.db.exec(`CREATE TABLE user_books(user_id INTEGER,book_id INTEGER,party_id INTEGER);
    INSERT INTO user_books VALUES(1,10,7),(2,10,7);`);
  require('../server/db/diamonds').initializeDiamondBalances(f.db);
  require('../server/db/job-xp').initializeJobXp(f.db);
  const progress = () => f.db.prepare(`SELECT j.xp,d.qualifying_events FROM user_job_xp j
    JOIN user_rubies d USING(user_id) WHERE j.user_id=1`).get();
  let events = 0;
  for (const [day, bonus] of [['2026-11-26', 2], ['2026-12-25', 5], ['2027-01-01', 2]]) {
    const date = new Date(day + 'T12:00:00Z');
    f.date(date);
    const before = f.xp();
    withPartyXpContext(f.db, 1, 10, () => {
      assert.equal(seasonalXpMultiplier('job_xp', date), 1);
      assert.equal(f.award('visit_node', day, 10), true);
      assert.equal(f.award('visit_node', day, 10), false);
    }, date);
    assert.equal(f.xp() - before, 10 * bonus);
    events++;
    assert.deepEqual(progress(), { xp: events, qualifying_events: events });
  }
});

test('winter festival boosts apply only to their configured actions', () => {
  for (const [day, bonuses] of [
    ['2027-01-06', { share_run: 5, rate_book: 2, rate_series: 2 }],
    ['2027-01-14', { mark_battle: 5, set_color: 2, set_shape: 2 }],
    ['2027-01-17', { run_depth: 2, create_party: 2, join_party: 2 }],
    ['2027-02-06', { lucky_coin_claim: 5, add_to_library: 2 }],
  ]) {
    const date = new Date(day + 'T12:00:00Z');
    for (const [event, multiplier] of Object.entries(bonuses)) {
      assert.equal(seasonalXpMultiplier(event, date), multiplier, event);
    }
    assert.equal(seasonalXpMultiplier('idle_heartbeat', date), 1);
  }
});

test('Thanksgiving pays five times for ratings and doubles other eligible awards', t => {
  const f = fixture(t), date = new Date('2026-11-26T12:00:00Z');
  f.date(date);
  f.db.exec(`CREATE TABLE user_books(user_id INTEGER,book_id INTEGER,party_id INTEGER);
    INSERT INTO user_books VALUES(1,10,7),(2,10,7),(1,20,NULL),(1,30,8);`);
  const party = award => withPartyXpContext(f.db, 1, 10, award, date);
  for (const event of ['discover_node','visit_node','set_shape','add_item','win_run','battle_run',
    'battlesim_win','battlesim_loss','discover_all_series','future_party_action']) {
    const before = f.xp();
    party(() => assert.equal(f.award(event, 'party:' + event, 10), true));
    assert.equal(f.xp() - before, 20, event);
    assert.equal(party(() => f.award(event, 'party:' + event, 10)), false, 'no duplicate XP');
  }
  assert.equal(party(() => seasonalXpMultiplier('job_xp', date)), 1, 'party boosts never multiply events');
  assert.equal(party(() => seasonalXpMultiplier('share_run', date)), 2, 'existing bonus does not stack');
  assert.equal(seasonalXpMultiplier('share_run', date), 2);
  // Books and anthologies share the rate_book XP event.
  for (const [event, kind] of [['rate_book', 'book'], ['rate_book', 'anthology'], ['rate_series', 'series']]) {
    for (const [context, award] of [['solo', action => action()], ['party', party]]) {
      const before = f.xp();
      award(() => assert.equal(f.award(event, `${kind}:${context}`, 10), true));
      assert.equal(f.xp() - before, 50, kind + ' in ' + context);
    }
    assert.equal(seasonalXpMultiplier(event, new Date('2026-11-29T22:00:00Z')), 1);
  }
  assert.equal(party(() => seasonalXpMultiplier('visit_node', date, { db:f.db,userId:2 })), 1,
    'another player cannot inherit this award context');
  for (const book of [20,30]) {
    const before = f.xp();
    withPartyXpContext(f.db, 1, book, () => f.award('visit_node', 'solo:' + book, 10), date);
    assert.equal(f.xp() - before, 10, 'solo book or lone party member');
  }
  assert.equal(seasonalXpMultiplier('visit_node', date), 1, 'context cleared after award');
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM seasonal_participation_days WHERE season_id='thanksgiving'").get().n, 1);
  assert.throws(() => party(() => { throw Error('cancel award'); }), /cancel award/);
  assert.equal(seasonalXpMultiplier('visit_node', date), 1, 'context cleared on errors');
  const ended = new Date('2026-11-29T22:00:00Z');
  assert.equal(withPartyXpContext(f.db,1,10,()=>seasonalXpMultiplier('visit_node',ended),ended),1);
});

test('Diwali gives five times XP for normal and simulator wins only within its moving Sofia dates', () => {
  for (const event of ['win_run','first_win','first_win_ow','battlesim_win']) {
    assert.equal(seasonalXpMultiplier(event,new Date('2026-11-04T21:59:59Z')),1);
    assert.equal(seasonalXpMultiplier(event,new Date('2026-11-04T22:00:00Z')),5);
    assert.equal(seasonalXpMultiplier(event,new Date('2026-11-11T21:59:59Z')),5);
    assert.equal(seasonalXpMultiplier(event,new Date('2026-11-11T22:00:00Z')),1);
    assert.equal(seasonalXpMultiplier(event,new Date('2027-10-29T12:00:00Z')),5);
    assert.equal(seasonalXpMultiplier(event,new Date('2027-11-08T12:00:00Z')),1);
  }
  for (const event of ['death_run','battle_run','battlesim_loss','run_depth','clean_run','discovery']) {
    assert.equal(seasonalXpMultiplier(event,new Date('2026-11-08T12:00:00Z')),1);
  }
  for (const event of ['win_run','battlesim_win','death_run','battlesim_loss']) {
    assert.equal(seasonalXpMultiplier(event,new Date('2027-10-31T12:00:00Z')),event.includes('win') ? 1 : 5,
      'only the selected overlapping festival applies; Halloween is closest on October 31');
  }
});

test('Halloween loss bonuses use inclusive Sofia dates and exclude unrelated rewards', t => {
  const { activeSeasons, seasonOverlapKey } = require('../public/js/seasonal-events/schedule');
  const { setSeasonChoiceReader } = require('../server/season-selection');
  const events = require('../public/js/seasonal-events/calendar.json'), choices = {};
  for (const year of [2026, 2027, 2028]) for (const stamp of [`${year}-10-28T00:00:00+03:00`, `${year}-11-03T21:59:59Z`]) {
    choices[seasonOverlapKey(activeSeasons(events, new Date(stamp)))] = 'halloween';
  }
  setSeasonChoiceReader(() => choices);
  t.after(() => setSeasonChoiceReader(() => ({})));
  for (const year of [2026, 2027, 2028]) {
    for (const event of ['death_run','battle_run','first_loss','first_battle_death','first_loss_ow','first_battle_death_ow','battlesim_loss','idle_heartbeat']) {
      const {availableSeasonWindows,seasonalDay}=require('../public/js/seasonal-events/schedule');
      const start=availableSeasonWindows(events,events.find(e=>e.id==='halloween'),year)[0].start;
      const day=Date.parse(start+'T00:00:00Z');
      const midnight=[4,3,2,1,0].map(h=>day-h*3600000).find(time=>seasonalDay(new Date(time))===day);
      assert.equal(seasonalXpMultiplier(event, new Date(midnight-1000)), 1);
      const multiplier = event === 'idle_heartbeat' ? 2 : 5;
      assert.equal(seasonalXpMultiplier(event, new Date(midnight)), multiplier);
      assert.equal(seasonalXpMultiplier(event, new Date(`${year}-11-03T21:59:59Z`)), multiplier);
      assert.equal(seasonalXpMultiplier(event, new Date(`${year}-11-03T22:00:00Z`)), 1);
    }
  }
  for (const event of ['win_run','first_win','battlesim_win','discover_node','run_depth']) {
    assert.equal(seasonalXpMultiplier(event, new Date('2026-10-31T12:00:00Z')), 1);
  }
});

function guildFixture(t) {
  const f = fixture(t);
  f.date('2026-02-02T12:00:00Z');
  f.db.pragma('foreign_keys=ON');
  f.db.exec(`ALTER TABLE users ADD COLUMN username TEXT;
    UPDATE users SET username='One' WHERE id=1;
    INSERT INTO users(id,username) VALUES(2,'Two'),(3,'Three'),(4,'Four'),(5,'Five');`);
  const store = vm.runInContext("guilds = require('./guilds').createGuilds(db, {computeLevel, xpForLevel})", f.context);
  const act = (id, action, input = {}) => store.change(id, action, input);
  const join = (id, username) => {
    assert.ok(!act(1, 'invite', { username }).error);
    const inviteId = store.snapshot(id).incoming[0].id;
    assert.ok(!act(id, 'accept', { inviteId }).error);
  };
  const totals = () => f.db.prepare('SELECT xp FROM users ORDER BY id').pluck().all();
  assert.ok(!act(1, 'create', { name: 'Page Turners' }).error);
  return { ...f, store, act, join, totals };
}

test('Guild XP is capped at half, splits across peers, preserves fractions and never replays an action', t => {
  const f = guildFixture(t);
  f.award('add_book', 'solo', 10);
  f.join(2, 'Two');
  f.award('add_book', 'a', 5);
  assert.deepEqual(f.totals(), [15, 2, 0, 0, 0]);
  assert.equal(f.award('add_book', 'a', 5), false);
  f.award('idle_heartbeat', 'tick', 41);
  f.award('lucky_coin_xp_backfill', 'past', 30);
  assert.equal(f.store.snapshot(1).guild.members[0].contributed, 5);
  f.award('add_book', 'b', 5);
  assert.deepEqual(f.totals(), [91, 5, 0, 0, 0]);
  f.join(3, 'Three');
  f.award('add_book', 'c', 20);
  assert.deepEqual(f.totals(), [111, 15, 10, 0, 0]);
  f.join(4, 'Four');
  for (let i=0; i<3; i++) f.award('add_book', 'tiny'+i, 1);
  assert.deepEqual(f.totals(), [114, 16, 11, 1, 0]);
  f.join(5, 'Five');
  f.award('add_book', 'd', 100);
  assert.deepEqual(f.totals(), [214, 41, 36, 26, 25]);
  f.context.awardXp(2, 'rate_book', 'reverse', 8);
  assert.deepEqual(f.totals(), [216, 49, 38, 28, 27]);
  assert.equal(f.db.prepare('SELECT COUNT(*) FROM xp_events WHERE user_id>2').pluck().get(), 0);
  assert.equal(f.store.snapshot(2).guild.members[1].received, 41);
  assert.equal(f.store.snapshot(2).guild.members[1].contributed, 8);
  f.impersonate();
  f.award('add_book', 'fake', 100);
  assert.deepEqual(f.totals(), [216, 49, 38, 28, 27]);
});

test('Guild level crossings and caps give personal XP without activity, job XP or another share', t => {
  const f = guildFixture(t);
  f.join(2, 'Two');
  f.db.exec('UPDATE users SET xp=995, xp_boost_pct=1000 WHERE id=2');
  f.award('rate_book', 'threshold', 10);
  assert.deepEqual(f.totals(), [10, 1000, 0, 0, 0]);
  const peer = f.store.snapshot(2).guild.members[1];
  assert.equal(peer.level, 1);
  assert.equal(peer.floor, 1000);
  assert.equal(peer.next, 3000);
  assert.equal(f.db.prepare('SELECT COUNT(*) FROM xp_events WHERE user_id=2').pluck().get(),0);
  assert.equal(f.db.prepare('SELECT COUNT(*) FROM user_job_xp WHERE user_id=2 AND xp>0').pluck().get(),0);
  vm.runInContext('_liveUserCount = () => 1', f.context);
  f.db.exec('UPDATE users SET xp=2997 WHERE id=2');
  f.award('rate_book', 'cap', 100);
  assert.deepEqual(f.totals(), [110, 2999, 0, 0, 0]);
  assert.equal(f.store.snapshot(2).guild.members[1].received, 7);
  f.award('rate_book', 'full', 100);
  assert.equal(f.totals()[1], 2999);
});

test('Guild sharing uses the credited amount once and rolls back with its source', t => {
  const f = guildFixture(t);
  f.join(2, 'Two');
  f.db.exec('UPDATE users SET xp_boost_pct=500 WHERE id=1; UPDATE users SET xp_boost_pct=900 WHERE id=2');
  f.award('add_book', 'boost', 20);
  assert.deepEqual(f.totals(), [30, 15, 0, 0, 0]);
  f.context.awardXp(1, 'add_book', 'historical', 20, new Date('2023-01-01T10:00:00Z'));
  assert.equal(f.totals()[1], 15);
  f.db.exec(`CREATE TRIGGER reject_share BEFORE UPDATE OF xp ON users WHEN NEW.id=2
    BEGIN SELECT RAISE(ABORT,'aborted credit'); END;`);
  assert.throws(() => f.award('add_book', 'retry', 40), /aborted credit/);
  assert.deepEqual(f.totals(), [60, 15, 0, 0, 0]);
  f.db.exec('DROP TRIGGER reject_share');
  assert.ok(f.award('add_book','retry',40));
  assert.deepEqual(f.totals(), [120, 45, 0, 0, 0]);
  f.act(2, 'leave');
  f.award('add_book', 'left', 40);
  assert.equal(f.totals()[1], 45);
});

test('Guild invitations are private, exclusive, revocable and expire when the last player leaves', t => {
  const { act, store, db, join } = guildFixture(t);
  assert.equal(act(1,'invite',{username:'One'}).error, 'self');
  act(1,'invite',{username:'Two'});
  const inviteId = store.snapshot(2).incoming[0].id;
  assert.equal(store.snapshot(3).incoming.length, 0);
  assert.equal(act(3,'accept',{inviteId}).error,'expired');
  assert.equal(act(2,'cancel',{inviteId}).error,'expired');
  assert.equal(act(1,'invite',{username:'Two'}).error,'pending');
  act(1,'cancel',{inviteId});
  assert.equal(act(2,'accept',{inviteId}).error,'expired');
  act(3,'create',{name:'Other'});
  act(3,'invite',{username:'Two'});
  act(1,'invite',{username:'Two'});
  act(2,'accept',{inviteId:store.snapshot(2).incoming.find(i=>i.name==='Page Turners').id});
  assert.equal(store.snapshot(3).guild.outgoing.length,0);
  assert.equal(act(2,'create',{name:'Extra'}).error,'member');
  assert.equal(act(2,'rename',{name:'Bad'}).error,'leader');
  join(4,'Four');
  act(1,'leave');
  assert.equal(store.snapshot(2).guild.canRename,true);
  act(2,'rename',{name:'New'});
  assert.equal(store.snapshot(4).guild.name,'New');
  act(2,'invite',{username:'Five'});
  db.prepare('DELETE FROM users WHERE id=2').run();
  assert.equal(store.snapshot(5).incoming.length,0);
  act(4,'leave');
  assert.equal(db.prepare("SELECT COUNT(*) FROM guilds WHERE name='New'").pluck().get(),0);
  assert.equal(store.snapshot(3).guild.name,'Other');
});

function fixture(t) {
  const db = new Database(':memory:'); t.after(() => db.close());
  db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,xp INTEGER DEFAULT 0,xp_boost_pct INTEGER DEFAULT 0,
    xp_boost_carry REAL DEFAULT 0,xp_from_boost INTEGER DEFAULT 0,coins_spent INTEGER DEFAULT 0,
    bonus_coins INTEGER DEFAULT 0,pending_bonus_gc INTEGER DEFAULT 0,bonus_gc_generated INTEGER DEFAULT 0,
    bonus_gc_chance_purchased INTEGER DEFAULT 0,bonus_gc_mint_purchased INTEGER DEFAULT 0,
    bonus_heartbeat_xp INTEGER DEFAULT 0,heartbeat_carry REAL DEFAULT 0,heartbeat_minutes_banked INTEGER DEFAULT 0,
    heartbeat_xp_earned INTEGER NOT NULL DEFAULT 0);
    INSERT INTO users(id) VALUES(1);
    CREATE TABLE xp_events(user_id INTEGER,event TEXT,ref TEXT,template_id INTEGER,created_at INTEGER DEFAULT (strftime('%s','now')),UNIQUE(user_id,event,ref));
    CREATE TABLE coin_events(user_id INTEGER,event TEXT,ref TEXT,amount INTEGER,UNIQUE(user_id,event,ref));
    CREATE TABLE notifications(user_id INTEGER,type TEXT,payload TEXT);
    CREATE TABLE level_up_templates(id INTEGER,active INTEGER);
    CREATE TABLE user_job_xp(user_id INTEGER PRIMARY KEY,xp INTEGER DEFAULT 0);
    CREATE TABLE job_xp_policy(id INTEGER PRIMARY KEY,user_count INTEGER);
    INSERT INTO job_xp_policy VALUES(1,1);
    CREATE VIEW job_xp_limits AS SELECT 999 AS max_xp;`);
  initializeSeasonParticipation(db, new Date('2026-02-01T12:00:00Z'));
  let date = new Date('2026-10-31T12:00:00Z'), impersonating = false;
  const context = vm.createContext({db, Math, require:require('node:module').createRequire(require.resolve('../server/db/xp')),
    getCompanionProgression:require('../server/db/companion-progression').getCompanionProgression,
    _appXpHook:null, _xpFeedHook:null,
    recordCappedActivityGems:require('../server/db/capped-activity-gems').recordCappedActivityGems,
    recordSeasonParticipation:(db,id,event,_date,ref)=>recordSeasonParticipation(db,id,event,date,ref),
    _insertNotif:db.prepare('INSERT INTO notifications VALUES(?,?,?)'),
    isImpersonatingContext:()=>impersonating,
    seasonalXpMultiplier:(event,_date,context)=>seasonalXpMultiplier(event,date,context),
    getXpAmount:event=>({death_run:15,battle_run:15,battlesim_loss:5,win_run:20,battlesim_win:10,first_win:100}[event] ?? 0),
    getTitleForLevel:()=>'',advanceHeartbeatCoins:()=>false});
  const source = fs.readFileSync(require.resolve('../server/db/xp'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('function computeLevel('),source.indexOf('function toRoman('))
    + '\n_liveUserCount=()=>1000;',context);
  vm.runInContext(source.slice(source.indexOf('const _awardCoinsTx'),source.indexOf('function awardIdleHeartbeatXp(')),context);
  vm.runInContext(source.slice(source.indexOf('function awardIdleHeartbeatXp('),source.indexOf('function getUserXpInfo(')),context);
  return {db,context,award:(event,ref,amount)=>context.awardXp(1,event,ref,amount),
    xp:()=>db.prepare('SELECT xp FROM users WHERE id=1').get().xp,
    date:value=>{date=new Date(value);},impersonate:()=>{impersonating=true;}};
}

test('a boosted seasonal award trains only the matching companion without recycling its bonus', t => {
  const f = fixture(t);
  const { initializeCollectibles } = require('../server/db/collectibles');
  const { initializeCompanionProgression } = require('../server/db/companion-progression');
  initializeCollectibles(f.db);
  f.db.exec(`CREATE TABLE user_rubies(user_id INTEGER PRIMARY KEY,rubies_earned INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE user_diamonds(user_id INTEGER PRIMARY KEY,diamonds_earned INTEGER NOT NULL DEFAULT 0)`);
  const store = initializeCompanionProgression(f.db, [{ event: 'win_run', amount: 20 }], {
    computeLevel: f.context.computeLevel, xpForLevel: f.context.xpForLevel, coinBalance: f.context.coinBalance,
  });
  const id = f.db.prepare("SELECT item_id FROM companion_event_assignments WHERE event='win_run'").get().item_id;
  f.db.prepare('INSERT INTO user_collectibles(user_id,item_id,seen_at) VALUES(1,?,0)').run(id);
  store.grant(1, 'win_run', 55000);
  f.db.prepare('UPDATE users SET xp_boost_pct=200 WHERE id=1').run();
  f.date('2026-11-08T12:00:00Z');
  assert.equal(f.award('win_run', 'companion-test', 200), true);
  assert.equal(f.award('win_run', 'companion-test', 200), false);
  assert.equal(f.xp(), 1238, '1,000 seasonal XP + 200 player boost XP + 38 companion boost XP');
  assert.equal(store.snapshot(1).companions[id].xp, 56200);
  assert.equal(store.snapshot(1).companions[id].job.xp, 1, 'only the unique matching action counts despite the seasonal multiplier');
  assert.deepEqual(store.rewardSnapshot(1), { [id]: { xp: 38, level: 33, heartbeat: false } });
});

test('companions receive EV for capped matching events and no Heartbeat XP', t => {
  const f = fixture(t);
  const { initializeCollectibles } = require('../server/db/collectibles');
  const { initializeCompanionProgression } = require('../server/db/companion-progression');
  initializeCollectibles(f.db);
  f.db.exec(`CREATE TABLE user_rubies(user_id INTEGER PRIMARY KEY,rubies_earned INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE user_diamonds(user_id INTEGER PRIMARY KEY,diamonds_earned INTEGER NOT NULL DEFAULT 0)`);
  const store = initializeCompanionProgression(f.db, [{ event: 'win_run', amount: 20 }, { event:'idle_heartbeat',amount:1 }], {
    computeLevel: f.context.computeLevel, xpForLevel: f.context.xpForLevel, coinBalance: f.context.coinBalance,
  });
  const id = f.db.prepare("SELECT item_id FROM companion_event_assignments WHERE event='win_run'").pluck().get();
  f.db.prepare('INSERT INTO user_collectibles(user_id,item_id,seen_at) VALUES(1,?,0)').run(id);
  f.db.exec('UPDATE users SET xp=999 WHERE id=1; INSERT INTO user_job_xp(user_id,xp) VALUES(1,999)');
  vm.runInContext('_liveUserCount=()=>0;', f.context);
  assert.equal(f.award('win_run','at-cap',20), false);
  assert.equal(f.award('win_run','at-cap',20), false);
  assert.equal(store.snapshot(1).companions[id].job.xp, 1);
  assert.equal(store.snapshot(1).companions[id].job.diggingProgress, 0.01);
  f.context.awardIdleHeartbeatXp(1);
  f.context.awardIdleHeartbeatXp(1);
  assert.equal(store.snapshot(1).companions[id].job.xp, 1);
  assert.equal(store.snapshot(1).companions[id].job.diggingProgress, 0.01);
  assert.equal(f.db.prepare('SELECT COUNT(*) FROM xp_events').pluck().get(), 0);
  vm.runInContext('_liveUserCount=()=>1;', f.context);
  assert.equal(f.award('win_run','at-cap',20), true);
  assert.equal(store.snapshot(1).companions[id].job.xp, 1);
  assert.equal(f.award('win_run','job-only-cap',20), true);
  assert.equal(store.snapshot(1).companions[id].job.xp, 2);
  const before = store.snapshot(1).companions[id].xp;
  const playerBefore = f.xp();
  assert.equal(f.award('idle_heartbeat', 'ordinary-heartbeat', 10), true);
  assert.ok(f.xp() > playerBefore);
  assert.equal(store.snapshot(1).companions[id].xp, before);
  assert.equal(store.snapshot(1).companions[id].job.xp, 2);
});

test('Friday the 13th pays five times for losses and twice for surviving, with normal wins and no duplicate awards', t => {
  const f = fixture(t); f.date('2026-11-12T12:00:00Z');
  for(const event of ['death_run','battle_run','first_loss','first_battle_death','first_loss_ow','first_battle_death_ow','battlesim_loss','idle_heartbeat']) {
    const multiplier=event==='idle_heartbeat'?2:5;
    assert.equal(seasonalXpMultiplier(event,new Date('2026-11-12T12:00:00Z')),multiplier);
    const before=f.xp(); assert.equal(f.award(event,event,10),true);
    assert.equal(f.xp()-before,10*multiplier,event);
    assert.equal(f.award(event,event,10),false);
    assert.equal(f.xp()-before,10*multiplier,'duplicate');
  }
  assert.equal(f.db.prepare('SELECT heartbeat_xp_earned n FROM users WHERE id=1').get().n,20);
  for(const event of ['win_run','battlesim_win','discover_node','add_note']) assert.equal(seasonalXpMultiplier(event,new Date('2026-11-13T12:00:00Z')),1);
  for(const stamp of ['2026-11-11T21:59:59Z','2026-11-14T22:00:00Z']) assert.equal(seasonalXpMultiplier('idle_heartbeat',new Date(stamp)),1);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_participation_days WHERE season_id=?').get('friday-13').n,1);
});

test('Friday survival heartbeat banking doubles once and respects the level cap', t => {
  const f=fixture(t);f.date('2026-11-13T12:00:00Z');
  vm.runInContext('_liveUserCount=()=>0;getXpAmount=()=>1;',f.context);
  f.db.prepare('UPDATE users SET xp=65990 WHERE id=1').run();
  f.context.awardIdleHeartbeatXp(1);assert.equal(f.xp(),65992);
  f.db.prepare('UPDATE users SET xp=65998 WHERE id=1').run();
  f.context.awardIdleHeartbeatXp(1);assert.equal(f.xp(),65999);
  assert.equal(f.db.prepare('SELECT heartbeat_xp_earned n FROM users WHERE id=1').get().n,3);
  f.context.awardIdleHeartbeatXp(1);assert.equal(f.xp(),65999);
});

test('real XP transaction multiplies losses by five, preserves boosts and never re-awards an existing ref', t => {
  const f=fixture(t);
  assert.equal(f.award('death_run','run:1'),true);assert.equal(f.xp(),75);
  assert.equal(f.award('battle_run','run:2'),true);assert.equal(f.xp(),150);
  assert.equal(f.award('battlesim_loss','fight:1'),true);assert.equal(f.xp(),175);
  assert.equal(f.award('death_run','run:1'),false);assert.equal(f.xp(),175);
  f.award('win_run','run:3');assert.equal(f.xp(),195);
  f.db.prepare('UPDATE users SET xp_boost_pct=1000 WHERE id=1').run();
  f.award('death_run','run:4');assert.equal(f.xp(),345);
  f.award('first_loss','book:1',75);assert.equal(f.xp(),1095,'open-world override is multiplied before normal boost');
  f.date('2026-11-04T12:00:00Z');
  f.award('death_run','run:5');assert.equal(f.xp(),1125,'normal amount after event');
  assert.equal(f.award('death_run','run:1'),false);assert.equal(f.xp(),1125);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_participation_days').get().n,1);
});

test('catalog contribution XP and participation require public items, including publication itself', t => {
  const f=fixture(t);f.date('2026-12-06T12:00:00Z');
  f.db.exec(`CREATE TABLE series(id INTEGER PRIMARY KEY,is_public INTEGER);
    CREATE TABLE books(id INTEGER PRIMARY KEY,is_public INTEGER,series_id INTEGER,parent_book_id INTEGER);
    INSERT INTO series VALUES(1,1),(2,0);
    INSERT INTO books VALUES(1,1,1,3),(2,0,2,4),(3,1,NULL,NULL),(4,0,NULL,NULL);`);
  f.award('add_description','2',40);assert.equal(f.xp(),40);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_participation_days').get().n,0);
  f.db.exec('UPDATE books SET is_public=1 WHERE id=2');
  f.award('make_book_public','2',100);assert.equal(f.xp(),540);
  assert.equal(f.award('add_description','2',40),false,'publication never re-awards old private edits');
  f.award('add_description','1',40);assert.equal(f.xp(),740);
  f.award('create_series','2',50);assert.equal(f.xp(),790);
  f.db.exec('UPDATE series SET is_public=1 WHERE id=2');
  f.award('make_series_public','2',100);assert.equal(f.xp(),1290);
  f.award('add_description','4',40);assert.equal(f.xp(),1330,'private anthology stays normal');
  f.db.exec('UPDATE books SET is_public=1 WHERE id=4');
  f.award('make_book_public','4',100);assert.equal(f.xp(),1830,'anthology publication qualifies');
  f.date('2026-12-31T12:00:00Z');
  f.db.exec('UPDATE books SET is_public=0 WHERE id=4');
  f.award('add_authors','4',10);assert.equal(f.xp(),1840,'wildcard events use the same visibility rule');
});

test('public and private contributions each count once; only seasonal player XP qualifies for a payout',t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-01T12:00:00Z')});
  const f=fixture(t);f.date('2027-01-01T12:00:00Z');
  f.db.exec(`CREATE TABLE series(id INTEGER PRIMARY KEY,is_public INTEGER);
    CREATE TABLE books(id INTEGER PRIMARY KEY,is_public INTEGER,series_id INTEGER,parent_book_id INTEGER);
    INSERT INTO books VALUES(1,1,NULL,NULL),(2,0,NULL,NULL);`);
  require('../server/db/diamonds').initializeDiamondBalances(f.db);
  require('../server/db/job-xp').initializeJobXp(f.db);
  const job=()=>f.db.prepare('SELECT xp FROM user_job_xp WHERE user_id=1').get();
  const days=()=>f.db.prepare('SELECT COUNT(*) n FROM seasonal_participation_days').get().n;
  f.award('add_description','2',40);
  assert.equal(f.xp(),40);assert.equal(job().xp,1);assert.equal(days(),0);
  f.award('add_description','1',40);
  assert.equal(f.xp(),120);assert.equal(job().xp,2);assert.equal(days(),1);
  f.db.exec('UPDATE user_job_xp SET xp=998 WHERE user_id=1;DELETE FROM seasonal_participation_days');
  f.award('add_authors','2',10);
  assert.equal(job().xp,999);assert.equal(days(),0,'private contribution capped to one job XP does not qualify');
  f.db.exec('UPDATE user_job_xp SET xp=998 WHERE user_id=1');
  f.award('add_authors','1',10);
  assert.equal(job().xp,999);assert.equal(days(),1,'positive public XP qualifies regardless of job cap');
});

test('season participation requires a genuine positive award and ignores duplicates and impersonation', t => {
  const f = fixture(t);
  f.award('death_run', 'zero', 0);
  f.award('win_run', 'unrelated', 20);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_participation_days').get().n, 0);
  f.award('death_run', 'real', 20); f.award('death_run', 'real', 20);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_participation_days').get().n, 1);
  f.date('2026-11-01T12:00:00Z'); f.impersonate(); f.award('death_run', 'preview', 20);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_participation_days').get().n, 1);
});

test('a fully capped award with no XP gain does not create a participation day', t => {
  const f = fixture(t); f.context._liveUserCount = () => 0;
  f.db.exec('UPDATE users SET xp=999'); f.award('death_run', 'capped', 20);
  assert.equal(f.xp(), 999);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM seasonal_participation_days').get().n, 0);
});

test('Christmas doubles wins and other holiday rewards outside parties', t => {
  const f=fixture(t);f.date('2026-12-25T12:00:00Z');
  for(const event of [...WIN_XP_EVENTS,'run_depth','discover_all','visit_all','discover_all_series','visit_all_series','discover_all_anthology','visit_all_anthology','idle_heartbeat']) {
    const before=f.xp();assert.equal(f.award(event,event,10),true);
    assert.equal(f.xp()-before,20,event);
    assert.equal(f.award(event,event,10),false);
  }
  for(const event of ['death_run','visit_node','discover_node','add_note','rate_book']) {
    const before=f.xp();f.award(event,event,10);assert.equal(f.xp()-before,10,event);
  }
});

test('Christmas gives five times XP for all party activities without stacking existing bonuses', t => {
  const f = fixture(t), date = new Date('2026-12-25T12:00:00Z');
  f.date(date);
  f.db.exec(`CREATE TABLE user_books(user_id INTEGER,book_id INTEGER,party_id INTEGER);
    INSERT INTO user_books VALUES(1,10,7),(2,10,7),(1,20,NULL),(1,30,8);`);
  for (const event of ['visit_node', 'discover_node', 'add_note', 'death_run',
    'battlesim_loss', 'share_run', 'rate_book', 'rate_series', 'future_party_action', 'win_run']) {
    const before = f.xp();
    withPartyXpContext(f.db, 1, 10, () => {
      assert.equal(f.award(event, 'christmas-party:' + event, 10), true);
      assert.equal(f.award(event, 'christmas-party:' + event, 10), false);
    }, date);
    assert.equal(f.xp() - before, 50, event);
  }
  for (const book of [20, 30]) {
    assert.equal(withPartyXpContext(f.db, 1, book,
      () => seasonalXpMultiplier('visit_node', date), date), 1, 'solo or lone-member party');
  }
  assert.equal(seasonalXpMultiplier('visit_node', date), 1, 'party context cleared');
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM seasonal_participation_days WHERE season_id='christmas'").get().n, 1);
  for (const stamp of ['2026-12-21T21:59:59Z', '2026-12-28T22:00:00Z']) {
    const outside = new Date(stamp);
    assert.equal(withPartyXpContext(f.db, 1, 10,
      () => seasonalXpSeasons('visit_node', outside).some(season => season.id === 'christmas'), outside), false);
  }
});

test('Christmas rewards forming and joining parties even without a shared-book XP context', t => {
  const f = fixture(t);
  f.date('2026-12-25T12:00:00Z');
  for (const [event, base] of [['create_party', 75], ['join_party', 50]]) {
    const before = f.xp();
    assert.equal(f.award(event, event, base), true);
    assert.equal(f.xp() - before, base * 5);
    assert.equal(f.award(event, event, base), false);
    for (const [stamp, expected] of [['2026-12-21T21:59:59Z', 1], ['2026-12-22T00:00:00+02:00', 5], ['2026-12-28T21:59:59Z', 5], ['2026-12-28T22:00:00Z', 2]]) {
      assert.equal(seasonalXpMultiplier(event, new Date(stamp)), expected);
    }
  }
});

test('New Year gives five times XP for new runs and wins and doubles all other awards',t=>{
  const f=fixture(t);f.date('2026-12-31T12:00:00Z');
  f.db.exec('CREATE TABLE series(id INTEGER PRIMARY KEY,is_public INTEGER);CREATE TABLE books(id INTEGER PRIMARY KEY,is_public INTEGER,series_id INTEGER,parent_book_id INTEGER);INSERT INTO books VALUES(1,1,NULL,NULL)');
  const fiveTimes=['run_depth',...WIN_XP_EVENTS];
  for(const event of [...fiveTimes,'battlesim_loss','idle_heartbeat','discover_node','add_note','rate_book','upload_cover','future_xp_event']) {
    const ref=event==='upload_cover'?'1':event;const before=f.xp();f.award(event,ref,7);
    assert.equal(f.xp()-before,fiveTimes.includes(event)?35:14,event);
    assert.equal(f.award(event,ref,7),false);
  }
  assert.equal(seasonalXpMultiplier('future_xp_event',new Date('2027-01-04T21:59:59Z')),2);
  assert.equal(seasonalXpMultiplier('future_xp_event',new Date('2027-01-04T22:00:00Z')),1);
});

test('capped heartbeat banking receives the winter bonus and keeps the cap',t=>{
  const f=fixture(t);f.date('2026-12-25T12:00:00Z');
  vm.runInContext('_liveUserCount=()=>0;getXpAmount=()=>1;',f.context);
  f.db.prepare('UPDATE users SET xp=65990 WHERE id=1').run();
  assert.equal(f.context.awardIdleHeartbeatXp(1).awarded,true);assert.equal(f.xp(),65992);
  f.db.prepare('UPDATE users SET xp=65998 WHERE id=1').run();f.context.awardIdleHeartbeatXp(1);assert.equal(f.xp(),65999);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n,0);
  f.impersonate();assert.equal(f.context.awardIdleHeartbeatXp(1).awarded,false);assert.equal(f.xp(),65999);
});

test('real Diwali win rewards preserve deduplication, first-win overrides and normal boosts', t => {
  const f=fixture(t);f.date('2026-11-08T12:00:00Z');
  assert.equal(f.award('win_run','run:1'),true);assert.equal(f.xp(),100);
  assert.equal(f.award('battlesim_win','fight:1'),true);assert.equal(f.xp(),150);
  assert.equal(f.award('battlesim_win','fight:1'),false);assert.equal(f.xp(),150);
  f.award('death_run','run:2');assert.equal(f.xp(),165,'loss has no Diwali bonus');
  f.db.prepare('UPDATE users SET xp_boost_pct=1000 WHERE id=1').run();
  f.award('first_win','book:1',150);assert.equal(f.xp(),1665,'first-win override is multiplied before ordinary boost');
  f.date('2026-11-12T12:00:00Z');f.award('win_run','run:3');assert.equal(f.xp(),1705,'ordinary boost remains after event ends');
});

test('seasonal XP remains mandatory while retaining the level cap and impersonation guard', t => {
  const f=fixture(t);
  // The reward path never reads cosmetic/user preferences.
  f.db.prepare('UPDATE users SET xp=995 WHERE id=1').run();
  vm.runInContext('_liveUserCount=()=>0;',f.context);
  f.award('death_run','capped');assert.equal(f.xp(),999);
  f.impersonate();assert.equal(f.award('battle_run','impersonated'),false);assert.equal(f.xp(),999);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n,1);
});


test('localized Orm and Barbarian God simulators award win and loss XP once per saved fight', async t => {
  const f = fixture(t);
  f.date('2026-11-08T12:00:00Z');
  const source = fs.readFileSync(require.resolve('../server/db/xp'), 'utf8');
  const registration = source.slice(source.indexOf('const SIM_HISTORY_KEYS ='), source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start = source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end = source.indexOf('\n  }\n\n  // Award every', start);
  assert.ok(start > 0 && end > start);
  vm.runInContext(registration + '\nfunction syncOutcomes(newPt, oldPt) { const userId = 1;\n' + source.slice(start, end) + '\n}', f.context);

  const events = f.db.prepare('SELECT event, ref FROM xp_events WHERE ref LIKE ? ORDER BY event');
  for (const id of [4366, 4367, 4368, 4369, 4370, 4371, 4372, 4373, 4374, 4375, 4376, 4377, 4378, 4396, 4397, 4398, 4399, 4400, 4401, 4402, 4403, 4404, 4406, 4407, 4408, 4409, 4410, 4411, 4412, 4413, 4414, 4415, 4416]) {
    const { definition } = await import('../public/js/battlesim/books/' + id + '/definition.js');
    const { stateKey } = definition;
    const before = f.xp();
    const oldRun = { [stateKey]: { history: [] } };
    const newRun = { [stateKey]: { history: [{ ts: 1, outcome: 'win' }, { ts: 2, outcome: 'loss' }] } };
    f.context.syncOutcomes(newRun, oldRun);
    assert.equal(f.xp() - before, 55, stateKey);
    f.context.syncOutcomes(newRun, newRun);
    f.context.syncOutcomes(newRun, oldRun);
    assert.equal(f.xp() - before, 55, stateKey + ' on resave');
    assert.deepEqual(events.all(stateKey + ':%'), [
      { event: 'battlesim_loss', ref: stateKey + ':2' },
      { event: 'battlesim_win', ref: stateKey + ':1' },
    ]);
  }
});

test('Fatemaster saved outcomes use real seasonal XP awards without rewarding pauses or withdrawals', async t => {
  const {createFatemasterState}=await import('../public/js/battlesim/engines/fatemaster/state.js');
  const source=fs.readFileSync(require.resolve('../server/db/xp'),'utf8');
  const registration=source.slice(source.indexOf('const SIM_HISTORY_KEYS ='),source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start=source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end=source.indexOf('\n  }\n\n  // Award every',start);
  assert.ok(start>0&&end>start);
  for(const bookId of [1476,1477])for(const [date,winXp,lossXp]of [['2026-10-31T12:00:00Z',10,25],['2026-11-08T12:00:00Z',50,5],['2026-12-31T12:00:00Z',50,10]]){
    const f=fixture(t);f.date(date);
    vm.runInContext(registration+'\nfunction syncFatemasterOutcomes(newPt,oldPt){const userId=1;'+source.slice(start,end)+'\n}',f.context);
    const run={path:['1','418'],inventory:[{id:'keep',count:2}],sim1475:{history:[{ts:1,outcome:'win'}]}};
    const protectedBefore=JSON.stringify(run);let saves=0;
    const stateKey='sim'+bookId;
    const store=createFatemasterState(()=>({run,bookId,definition:{id:bookId,stateKey},saveState:()=>saves++}));
    for(const outcome of ['paused','cancelled','withdrawn','win','loss']){
      const previous=structuredClone(run),before=f.xp();
      assert.equal(store.update(state=>{state.fight={status:outcome,player:{strength:9,agility:8,power:7},section:'418',label:'Giant Spider'};return state;}),true);
      f.context.syncFatemasterOutcomes(run,previous);
      assert.equal(f.xp()-before,outcome==='win'?winXp:outcome==='loss'?lossXp:0,date+'/'+outcome);
      f.context.syncFatemasterOutcomes(run,previous);assert.equal(f.xp()-before,outcome==='win'?winXp:outcome==='loss'?lossXp:0,'duplicate save');
      const count=run[stateKey].history.length;
      assert.equal(store.update(state=>state),true);assert.equal(run[stateKey].history.length,count,'record each fight once');
    }
    assert.equal(saves,10);assert.equal(JSON.stringify(Object.fromEntries(Object.entries(run).filter(([key])=>key!==stateKey))),protectedBefore);
    assert.deepEqual(run[stateKey].history.map(e=>e.outcome),['withdrawn','win','loss']);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n,2);
  }
});

test('Knightmare duel outcomes award seasonal XP once and exclude active or cancelled duels', async t => {
  const {createKnightmareState}=await import('../public/js/battlesim/engines/knightmare/state.js');
  const {startKnightmareFight,knightmareRound,cancelKnightmareFight}=await import('../public/js/battlesim/engines/knightmare/core.js');
  const source=fs.readFileSync(require.resolve('../server/db/xp'),'utf8');
  const registration=source.slice(source.indexOf('const SIM_HISTORY_KEYS ='),source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start=source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end=source.indexOf('\n  }\n\n  // Award every',start);
  assert.ok(start>0&&end>start);
  for(const [date,winXp,lossXp]of [['2026-10-31T12:00:00Z',10,25],['2026-11-08T12:00:00Z',50,5],['2026-12-31T12:00:00Z',50,10]]){
    const f=fixture(t);f.date(date);
    vm.runInContext(registration+'\nfunction syncKnightmareOutcomes(newPt,oldPt){const userId=1;'+source.slice(start,end)+'\n}',f.context);
    const run={path:['1','11'],inventory:[{id:'keep',count:2}],sim1473:{history:[{ts:1,outcome:'win'}]}};
    const protectedBefore=JSON.stringify(run);
    const store=createKnightmareState(()=>({run,bookId:1483,definition:{id:1483,stateKey:'sim1483'},saveState:()=>{}}));
    for(const outcome of ['fighting','cancelled','win','loss']){
      const previous=structuredClone(run),before=f.xp();
      let fight=startKnightmareFight({lifeForce:'GREEN'},{name:'Synthetic opponent',lifeForce:'GREEN'},{dieSides:6,playerHitMax:2});
      if(outcome==='cancelled')fight=cancelKnightmareFight(fight);
      if(outcome==='win'||outcome==='loss')for(let round=0;round<3;round++)fight=knightmareRound(fight,{expectedRound:round,die:outcome==='win'?1:6});
      assert.equal(fight.status,outcome);
      assert.equal(store.update(state=>({...state,fight})),true);
      f.context.syncKnightmareOutcomes(run,previous);
      const expected=outcome==='win'?winXp:outcome==='loss'?lossXp:0;
      assert.equal(f.xp()-before,expected,date+'/'+outcome);
      f.context.syncKnightmareOutcomes(run,previous);assert.equal(f.xp()-before,expected,'duplicate save');
      const count=run.sim1483.history.length;store.update(state=>state);assert.equal(run.sim1483.history.length,count);
    }
    assert.deepEqual(run.sim1483.history.map(entry=>entry.outcome),['cancelled','win','loss']);
    assert.equal(JSON.stringify(Object.fromEntries(Object.entries(run).filter(([key])=>key!=='sim1483'))),protectedBefore);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n,2);
  }
});

test('Overlord, Warbringer, and What Lies Beneath reward real outcomes once and exclude reader returns', t => {
  const source = fs.readFileSync(require.resolve('../server/db/xp'), 'utf8');
  const registration = source.slice(source.indexOf('const SIM_HISTORY_KEYS ='), source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start = source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end = source.indexOf('\n  }\n\n  // Award every', start);
  assert.ok(start > 0 && end > start);
  for (const simKey of ['sim313', 'sim314', 'sim1808']) for (const [date, winXp, lossXp] of [['2026-10-31T12:00:00Z', 10, 25], ['2026-11-08T12:00:00Z', 50, 5]]) {
    const f = fixture(t); f.date(date);
    vm.runInContext(registration + '\nfunction syncOverlord(newPt,oldPt){const userId=1;' + source.slice(start, end) + '\n}', f.context);
    const run = { [simKey]: { history: [] } };
    for (const [outcome, expected] of [['reader', 0], ['win', winXp], ['loss', lossXp]]) {
      const previous = structuredClone(run), before = f.xp();
      run[simKey].history.push({ ts: run[simKey].history.length + 1, outcome });
      f.context.syncOverlord(run, previous);
      assert.equal(f.xp() - before, expected);
      f.context.syncOverlord(run, previous);
      assert.equal(f.xp() - before, expected, 'Duplicate save');
    }
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n, 2);
  }
});

test('Real Life saved outcomes award seasonal XP once and exclude unfinished bouts and voluntary exits', async t => {
  const {createRealLifeState} = await import('../public/js/battlesim/engines/real-life/state.js');
  const {startRealLifeFight, realLifeStep, endRealLifeFight} = await import('../public/js/battlesim/engines/real-life/core.js');
  const source = fs.readFileSync(require.resolve('../server/db/xp'), 'utf8');
  const registration = source.slice(source.indexOf('const SIM_HISTORY_KEYS ='), source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start = source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end = source.indexOf('\n  }\n\n  // Award every', start);
  assert.ok(start > 0 && end > start);
  for (const bookId of [1533, 1534, 1535, 1537, 1539]) for (const [date, winXp, lossXp] of [['2026-10-31T12:00:00Z', 10, 25], ['2026-11-08T12:00:00Z', 50, 5], ['2026-12-31T12:00:00Z', 50, 10]]) {
    const f = fixture(t); f.date(date);
    vm.runInContext(registration + '\nfunction syncRealLifeOutcomes(newPt,oldPt){const userId=1;' + source.slice(start, end) + '\n}', f.context);
    const run = {path: ['1'], inventory: [{id: 'keep', count: 2}], sim8: {history: [{ts: 1, outcome: 'win'}]}};
    const beforeOther = JSON.stringify(run);
    const simKey = 'sim' + bookId;
    const store = createRealLifeState(() => ({run, bookId, definition: {id: bookId, stateKey: simKey}, saveState: () => {}}));
    for (const outcome of ['fighting', 'cancelled', 'interrupted', 'escaped', 'surrendered', 'win', 'loss']) {
      const previous = structuredClone(run), before = f.xp();
      const encounter = {name: 'Synthetic opponent', weapon: 'sword', opponents: [{name: 'Opponent', skill: 7, wounds: 4}],
        escapeTarget: '2', surrenderTarget: '3', ...(outcome === 'interrupted' ? {attackLimit: 1} : {}), opponentFirst: outcome === 'loss'};
      let fight = startRealLifeFight({strength: 7, sword: 7, firearm: 7, horsemanship: 7, wounds: 4}, encounter);
      if (['cancelled', 'escaped', 'surrendered'].includes(outcome)) fight = endRealLifeFight(fight, outcome);
      else if (['win', 'loss', 'interrupted'].includes(outcome)) fight = realLifeStep(fight, {}, () => outcome === 'interrupted' ? 6 : 1);
      assert.equal(fight.status, outcome);
      assert.equal(store.update(state => ({...state, fight})), true);
      f.context.syncRealLifeOutcomes(run, previous);
      const expected = outcome === 'win' ? winXp : outcome === 'loss' ? lossXp : 0;
      assert.equal(f.xp() - before, expected, date + '/' + outcome);
      f.context.syncRealLifeOutcomes(run, previous); assert.equal(f.xp() - before, expected, 'Duplicate save');
    }
    assert.deepEqual(run[simKey].history.map(entry => entry.outcome), ['win', 'loss']);
    assert.equal(JSON.stringify(Object.fromEntries(Object.entries(run).filter(([key]) => key !== simKey))), beforeOther);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n, 2);
  }
});

test('lethal firearm outcomes award seasonal XP once and exclude interruptions and cancellations', async t => {
  const {createFirearmState} = await import('../public/js/battlesim/engines/real-life-firearms/state.js');
  const {startFirearmFight, resolveFirearmTurn, cancelFirearmFight} = await import('../public/js/battlesim/engines/real-life-firearms/core.js');
  const source = fs.readFileSync(require.resolve('../server/db/xp'), 'utf8');
  const registration = source.slice(source.indexOf('const SIM_HISTORY_KEYS ='), source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start = source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end = source.indexOf('\n  }\n\n  // Award every', start);
  assert.ok(start > 0 && end > start);
  for (const bookId of [1536, 1540]) for (const [date, winXp, lossXp] of [['2026-10-31T12:00:00Z', 10, 25], ['2026-11-08T12:00:00Z', 50, 5], ['2026-12-31T12:00:00Z', 50, 10]]) {
    const f = fixture(t); f.date(date);
    vm.runInContext(registration + '\nfunction syncFirearmOutcomes(newPt,oldPt){const userId=1;' + source.slice(start, end) + '\n}', f.context);
    const run = {path: ['1'], inventory: [{id: 'keep', count: 2}]};
    const simKey = 'sim' + bookId;
    const store = createFirearmState(() => ({run, bookId, definition: {id: bookId, stateKey: simKey}, saveState: () => {}}));
    for (const outcome of ['fighting', 'cancelled', 'interrupted', 'win', 'loss']) {
      const previous = structuredClone(run), before = f.xp();
      const spec = {name: 'Synthetic opponent', opponents: [{name: 'Foe', skill: outcome === 'interrupted' ? 0 : 7}],
        ...(outcome === 'interrupted' ? {enemyShotsEachLimit: 1} : {}), opponentFirst: outcome === 'loss'};
      let fight = startFirearmFight(outcome === 'interrupted' ? 0 : 7, spec);
      if (outcome === 'cancelled') fight = cancelFirearmFight(fight);
      else if (['win', 'loss'].includes(outcome)) fight = resolveFirearmTurn(fight, [1, 1]);
      else if (outcome === 'interrupted') fight = resolveFirearmTurn(resolveFirearmTurn(fight, [6, 6]), [6, 6]);
      assert.equal(fight.status, outcome); assert.equal(store.update(state => ({...state, fight})), true);
      f.context.syncFirearmOutcomes(run, previous);
      const expected = outcome === 'win' ? winXp : outcome === 'loss' ? lossXp : 0;
      assert.equal(f.xp() - before, expected, date + '/' + outcome);
      f.context.syncFirearmOutcomes(run, previous); assert.equal(f.xp() - before, expected, 'Duplicate save');
    }
    assert.deepEqual(run[simKey].history.map(entry => entry.outcome), ['win', 'loss']);
    assert.deepEqual(run.inventory, [{id: 'keep', count: 2}]); assert.deepEqual(run.path, ['1']);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n, 2);
  }
});

test('Sagard outcomes award seasonal XP once while escape, withdrawal and cancellation add no reward', async t => {
  const {createSagardState} = await import('../public/js/battlesim/engines/sagard/state.js');
  const {startSagardFight, resolveSagardTurn, fleeSagardFight, cancelSagardFight} = await import('../public/js/battlesim/engines/sagard/core.js');
  const source = fs.readFileSync(require.resolve('../server/db/xp'), 'utf8');
  const registration = source.slice(source.indexOf('const SIM_HISTORY_KEYS ='), source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start = source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end = source.indexOf('\n  }\n\n  // Award every', start);
  assert.ok(start > 0 && end > start);
  for (const [date, winXp, lossXp] of [['2026-10-31T12:00:00Z', 10, 25], ['2026-11-08T12:00:00Z', 50, 5], ['2026-12-31T12:00:00Z', 50, 10]]) {
    const f = fixture(t); f.date(date);
    vm.runInContext(registration + '\nfunction syncSagardOutcomes(newPt,oldPt){const userId=1;' + source.slice(start, end) + '\n}', f.context);
    const run = {path: ['1'], inventory: [{id: 'keep', count: 2}]};
    const store = createSagardState(() => ({run, bookId: 1541, definition: {id: 1541, stateKey: 'sim1541'}, saveState: () => {}}));
    const rules = {maxHeroHp: 20, damageByLevel: Object.fromEntries(Array.from({length: 6}, (_, level) => [level, [0, 1, 2, 3]]))};
    for (const outcome of ['fighting', 'cancelled', 'fled', 'withdrawn', 'win', 'loss']) {
      const previous = structuredClone(run), before = f.xp();
      let fight = startSagardFight({level: 2, hp: outcome === 'loss' ? 1 : 20},
        {name: 'Synthetic encounter', opponents: [{name: 'Synthetic foe', level: 2, hp: outcome === 'win' ? 1 : 10}],
          initiative: outcome === 'loss' ? 'enemy' : 'hero', breakOffAfterFirstRound: outcome === 'withdrawn'}, rules);
      if (outcome === 'cancelled') fight = cancelSagardFight(fight);
      else if (outcome === 'fled') fight = fleeSagardFight(fight, 2);
      else if (outcome === 'withdrawn') fight = resolveSagardTurn(resolveSagardTurn(resolveSagardTurn(fight, 1), 1), null, {decision: 'leave'});
      else if (['win', 'loss'].includes(outcome)) fight = resolveSagardTurn(fight, 2);
      assert.equal(fight.status, outcome); assert.equal(store.update(state => ({...state, fight})), true);
      f.context.syncSagardOutcomes(run, previous);
      const expected = outcome === 'win' ? winXp : outcome === 'loss' ? lossXp : 0;
      assert.equal(f.xp() - before, expected, date + '/' + outcome);
      f.context.syncSagardOutcomes(run, previous); assert.equal(f.xp() - before, expected, 'Duplicate save');
    }
    assert.deepEqual(run.sim1541.history.map(entry => entry.outcome), ['win', 'loss']);
    assert.deepEqual(run.inventory, [{id: 'keep', count: 2}]); assert.deepEqual(run.path, ['1']);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n, 2);
  }
});

test('Green Hydra pending recovery awards nothing and final win or declined defeat awards seasonal XP exactly once', async t => {
  const {createSagardState} = await import('../public/js/battlesim/engines/sagard/state.js');
  const {startSagardFight, resolveSagardTurn, healSagardFight} = await import('../public/js/battlesim/engines/sagard/core.js');
  const source = fs.readFileSync(require.resolve('../server/db/xp'), 'utf8');
  const registration = source.slice(source.indexOf('const SIM_HISTORY_KEYS ='), source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start = source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end = source.indexOf('\n  }\n\n  // Award every', start);
  assert.ok(start > 0 && end > start);
  for (const [date, winXp, lossXp] of [['2026-10-31T12:00:00Z', 10, 25], ['2026-11-08T12:00:00Z', 50, 5], ['2026-12-31T12:00:00Z', 50, 10]]) {
    const f = fixture(t); f.date(date);
    vm.runInContext(registration + '\nfunction syncHydraOutcomes(newPt,oldPt){const userId=1;' + source.slice(start, end) + '\n}', f.context);
    const run = {path: ['1'], inventory: ['Keep']};
    const store = createSagardState(() => ({run, bookId: 1542, definition: {id: 1542, stateKey: 'sim1542'}, saveState: () => {}}));
    const rules = {maxHeroHp: 20, spiritLuckEnabled: true, damageByLevel: Object.fromEntries(Array.from({length: 6}, (_, level) => [level, [0, 1, 2, 3]]))};
    const pending = () => resolveSagardTurn(startSagardFight({level: 3, hp: 1},
      {name: 'Synthetic recovery encounter', initiative: 'enemy', opponents: [{name: 'Synthetic foe', level: 1, hp: 1}]}, rules, {spiritLuck: true}), 2);
    const save = fight => {
      const previous = structuredClone(run);
      assert.equal(store.update(state => ({...state, fight})), true);
      f.context.syncHydraOutcomes(run, previous); const awarded = f.xp();
      f.context.syncHydraOutcomes(run, previous); assert.equal(f.xp(), awarded, 'duplicate save');
    };
    let fight = pending(); assert.equal(fight.phase, 'recovery'); save(fight); assert.equal(f.xp(), 0);
    fight = healSagardFight(fight, 'spiritLuck'); save(fight); assert.equal(f.xp(), 0);
    fight = resolveSagardTurn(fight, 2); save(fight); assert.equal(f.xp(), winXp);
    fight = pending(); save(fight); assert.equal(f.xp(), winXp);
    fight = resolveSagardTurn(fight, null, {decision: 'decline'}); save(fight); assert.equal(f.xp(), winXp + lossXp);
    assert.deepEqual(run.sim1542.history.map(entry => entry.outcome), ['win', 'loss']);
    assert.deepEqual(run.inventory, ['Keep']); assert.deepEqual(run.path, ['1']);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n, 2);
  }
});

test('formation saved outcomes award seasonal XP once and include opening-shot losses but exclude checkpoints', async t => {
  const {createFormationState}=await import('../public/js/battlesim/engines/combat-command/formation-state.js');
  const {startFormationFight,beginFormationRound,resolveFormationRoll,cancelFormationFight}=
    await import('../public/js/battlesim/engines/combat-command/formation-battle.js');
  const source=fs.readFileSync(require.resolve('../server/db/xp'),'utf8');
  const registration=source.slice(source.indexOf('const SIM_HISTORY_KEYS ='),source.indexOf('const RETIRED_SIM_HISTORY_KEYS ='));
  const start=source.indexOf('    for (const simKey of SIM_HISTORY_KEYS)');
  const end=source.indexOf('\n  }\n\n  // Award every',start);
  const unit=(key,count)=>({key,name:key,count,ordnance:1,melee:1,morale:null});
  const tables=hits=>Object.fromEntries([...'ABCDEFG'].map(chart=>[chart,Array.from({length:11},()=>Array(11).fill(hits))]));
  function resolved(status){
    const attack={side:'player',actors:[{key:'p',stat:'melee'}],chart:'C',targets:['e']};
    const config={label:'Synthetic formation',enemies:[unit('e',1)],rounds:[{from:1,attacks:[attack]}]};
    if(status==='loss'){
      config.opening=[{side:'enemy',fixedStrength:10,chart:'E',targets:['p']}];
      return resolveFormationRoll(startFormationFight([unit('p',1)],config,tables(1)),2);
    }
    if(status==='escaped'){
      config.engagements={enemy:{e:{initial:1,increment:1,every:2}}};
      config.escapeAtStart={side:'enemy',keys:['e']};
      let fight=startFormationFight([unit('p',1)],config,tables(1));
      fight=resolveFormationRoll(beginFormationRound(fight),2);
      return beginFormationRound(fight);
    }
    if(status!=='win'){config.reportOnly=true;config.roundLimit=1;}
    let fight=resolveFormationRoll(beginFormationRound(startFormationFight([unit('p',1)],config,tables(1))),2);
    if(status==='cancelled')fight=cancelFormationFight(fight);
    return fight;
  }
  for(const [date,winXp,lossXp]of [['2026-10-31T12:00:00Z',10,25],['2026-11-08T12:00:00Z',50,5],['2026-12-31T12:00:00Z',50,10]]){
    const f=fixture(t);f.date(date);
    vm.runInContext(registration+'\nfunction syncFormationOutcomes(newPt,oldPt){const userId=1;'+source.slice(start,end)+'\n}',f.context);
    const run={path:['1'],inventory:[{id:'keep',count:2}],sim1472:{history:[{ts:1,outcome:'win'}]}};
    const protectedBefore=JSON.stringify(run);
    const store=createFormationState(()=>({run,bookId:1473,definition:{id:1473,stateKey:'sim1473'},saveState:()=>{}}));
    for(const outcome of ['paused','cancelled','escaped','win','loss']){
      const previous=structuredClone(run),before=f.xp(),fight=resolved(outcome);
      assert.equal(fight.status,outcome);
      if(outcome==='loss')assert.equal(fight.round,0);
      assert.equal(store.update(state=>({...state,fight})),true);
      f.context.syncFormationOutcomes(run,previous);
      const expected=outcome==='win'?winXp:outcome==='loss'?lossXp:0;
      assert.equal(f.xp()-before,expected,date+'/'+outcome);
      f.context.syncFormationOutcomes(run,previous);assert.equal(f.xp()-before,expected,'duplicate save');
      const count=run.sim1473.history.length;store.update(state=>state);assert.equal(run.sim1473.history.length,count);
    }
    assert.deepEqual(run.sim1473.history.map(entry=>entry.outcome),['escaped','win','loss']);
    assert.equal(JSON.stringify(Object.fromEntries(Object.entries(run).filter(([key])=>key!=='sim1473'))),protectedBefore);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM xp_events').get().n,2);
  }
});


test('St. Nicholas doubles preparation activities only during its calendar window', t => {
 const events=['inventory_started','add_item','equipment_started','equip_item','charsheet_run','charsheet_saved','add_charsheet_field'];
 const f=fixture(t); f.date('2026-12-06T12:00:00Z');
 for(const event of events){
  assert.equal(seasonalXpMultiplier(event,new Date('2026-12-02T21:59:59Z')),1,event+' before');
  assert.equal(seasonalXpMultiplier(event,new Date('2026-12-02T22:00:00Z')),2,event+' starts');
  assert.equal(seasonalXpMultiplier(event,new Date('2026-12-09T21:59:59Z')),2,event+' final second');
  assert.equal(seasonalXpMultiplier(event,new Date('2026-12-09T22:00:00Z')),1,event+' ends');
  const before=f.xp();
  assert.equal(f.award(event,'preparation:'+event,10),true);
  assert.equal(f.xp()-before,20,event+' actual award');
  assert.equal(f.award(event,'preparation:'+event,10),false,'duplicates stay blocked');
  assert.equal(f.xp()-before,20,'no duplicate bonus');
 }
 assert.equal(f.db.prepare("SELECT COUNT(*) n FROM seasonal_participation_days WHERE season_id='st-nicholas'").get().n,1);
 for(const event of ['share_run','rate_book','rate_series','win_run','idle_heartbeat'])
  assert.equal(seasonalXpMultiplier(event,new Date('2026-12-06T12:00:00Z')),1,event+' remains ordinary');
});

test('autumn and early winter festivals apply their configured multipliers',t=>{
 const groups=[
  ['2026-11-26T12:00:00Z',2,['share_run','create_party','join_party'],['win_run','visit_node']],
  ['2026-12-06T12:00:00Z',5,['add_book','add_description','add_isbn','add_authors','upload_cover','make_book_public','create_series','make_series_public'],['share_run','win_run','idle_heartbeat','book_added_by_other','series_added_by_other']],
  ['2026-12-13T12:00:00Z',2,['discover_node','visit_node','discover_all','discover_all_series','discover_all_anthology'],['win_run','share_run','idle_heartbeat']]
 ];
 for(const [stamp,multiplier,yes,no] of groups){const date=new Date(stamp);for(const event of yes)assert.equal(seasonalXpMultiplier(event,date),multiplier,event);for(const event of no)assert.equal(seasonalXpMultiplier(event,date),1,event);}
 const f=fixture(t);f.date('2026-12-13T12:00:00Z');
 for(const event of ['visit_all','visit_all_anthology','visit_all_series']){
  const before=f.xp();f.award(event,event,10);assert.equal(f.xp()-before,50,event);
  assert.equal(seasonalXpMultiplier(event,new Date('2026-12-09T21:59:59Z')),1);
  assert.equal(seasonalXpMultiplier(event,new Date('2026-12-16T22:00:00Z')),1);
 }
 const seasons=require('../public/js/seasonal-events/calendar.json');
 assert.doesNotMatch(seasons.find(e=>e.id==='st-nicholas').description,/public|pdf|attachment/i);
 for(const season of seasons){
  assert.match(season.description,/\b[0-9]+x XP\b/);
  assert.doesNotMatch(season.description,/\b(?:double|triple|[0-9]+×)\s+XP\b/i);
 }
});
