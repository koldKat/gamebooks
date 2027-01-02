'use strict';

const { isSupplementalSection, supplementalSectionSql, isMappedGraphNode, initializeReadingSupplements } = require('./reading-section-counts');
const { hasFullBookCoverage } = require('./book-section-coverage');

// Completion rewards are permanent, independent of the mutable runs and catalog.
function hasRubyAccess(db, userId) {
  return !!db.prepare('SELECT 1 FROM users WHERE id=?').get(userId);
}

function initializeRubies(db) {
  require('./collection-completion-gems').initializeCollectionCompletionGems(db);
  db.exec(`CREATE TABLE IF NOT EXISTS ruby_rewards (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('book','anthology')),
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY(user_id,book_id,kind));
    CREATE TABLE IF NOT EXISTS user_diamonds (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      diamonds_earned INTEGER NOT NULL DEFAULT 0 CHECK(diamonds_earned>=0),
      diamonds_collectibles INTEGER NOT NULL DEFAULT 0 CHECK(diamonds_collectibles>=0),
      diamonds_spent INTEGER NOT NULL DEFAULT 0 CHECK(diamonds_spent>=0),
      diamonds_bought INTEGER NOT NULL DEFAULT 0 CHECK(diamonds_bought>=0),
      CHECK(diamonds_earned+diamonds_bought>=diamonds_spent));
    CREATE TABLE IF NOT EXISTS ruby_market (
      id INTEGER PRIMARY KEY CHECK(id=1), rubies INTEGER NOT NULL DEFAULT 0 CHECK(rubies>=0),
      completions INTEGER NOT NULL DEFAULT 0, rubies_generated INTEGER NOT NULL DEFAULT 0);
    INSERT OR IGNORE INTO ruby_market(id) VALUES(1);
    CREATE TABLE IF NOT EXISTS ruby_exchanges (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_id TEXT NOT NULL, rubies INTEGER NOT NULL CHECK(rubies>0),
      rate INTEGER NOT NULL CHECK(rate>0), gold_coins INTEGER NOT NULL CHECK(gold_coins>0),
      direction TEXT NOT NULL CHECK(direction IN ('sell','buy')),
      created_at INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(user_id,request_id));
    CREATE TABLE IF NOT EXISTS ruby_migrations(name TEXT PRIMARY KEY);
    CREATE TRIGGER IF NOT EXISTS award_completion_ruby AFTER INSERT ON ruby_rewards BEGIN
      INSERT INTO user_diamonds(user_id,diamonds_earned) VALUES(NEW.user_id,1)
        ON CONFLICT(user_id) DO UPDATE SET diamonds_earned=diamonds_earned+1;
      UPDATE ruby_market SET rubies=rubies+(completions+1)/10-completions/10,
        rubies_generated=rubies_generated+(completions+1)/10-completions/10,
        completions=completions+1 WHERE id=1;
    END;`);
  if (!db.prepare('PRAGMA table_info(user_diamonds)').all().some(column=>column.name==='diamonds_collectibles')) {
    db.exec('ALTER TABLE user_diamonds ADD COLUMN diamonds_collectibles INTEGER NOT NULL DEFAULT 0 CHECK(diamonds_collectibles>=0)');
  }
}

function createRubyCompletionChecker(db, { discovery = false } = {}) {
  initializeReadingSupplements(db);
  const user = db.prepare('SELECT is_squire FROM users WHERE id=?');
  const book = db.prepare(`SELECT b.*, e.section_id AS uncounted_entry FROM books b
    LEFT JOIN book_reading_entries e ON e.book_id=b.id AND e.counts_as_section=0 WHERE b.id=?`);
  const sections = db.prepare(`SELECT section_id FROM book_sections WHERE book_id=?
    AND NOT ${supplementalSectionSql('book_sections.section_id', 'book_sections.book_id')}`);
  const state = db.prepare('SELECT state_data FROM user_books WHERE user_id=? AND book_id=?');
  const visits = db.prepare(`SELECT ref FROM xp_events WHERE user_id=? AND event IN
    (${discovery ? "'discover_node','visit_node'" : "'visit_node'"}) AND ref LIKE ?`);
  const ledger = discovery ? 'book_discovery_ruby_rewards' : 'ruby_rewards';
  const rewarded = db.prepare(`SELECT 1 FROM ${ledger} WHERE user_id=? AND book_id=? AND kind=?`);
  const award = db.prepare(`INSERT OR IGNORE INTO ${ledger}(user_id,book_id,kind) VALUES(?,?,?)`);
  const children = db.prepare(`SELECT id FROM books WHERE is_container=0 AND (parent_book_id=? OR id IN
    (SELECT book_id FROM book_anthology_memberships WHERE anthology_id=?))`);
  const parents = db.prepare(`SELECT parent_book_id AS id FROM books WHERE id=? AND parent_book_id IS NOT NULL
    UNION SELECT anthology_id FROM book_anthology_memberships WHERE book_id=?`);

  function completion(userId, row) {
    const total = row.total_sections;
    if (!Number.isSafeInteger(total) || total < 1) return { count: 0, complete: false };
    // Importer-created epilogue destinations keep the ending readable, but are
    // supplemental prose rather than additional numbered gamebook sections.
    const canonical = sections.all(row.id).map(s => String(s.section_id))
      .filter(s => s !== row.uncounted_entry && !isSupplementalSection(s));
    // Sparse/prefixed imports require their actual section IDs, never just a path length.
    // Incomplete imports cannot establish the complete set of required sections.
    const visited = new Set(visits.all(userId, `${row.id}:%`).map(v => v.ref.slice(String(row.id).length + 1)));
    let saved;
    try { saved = JSON.parse(state.get(userId, row.id)?.state_data || '{}'); } catch { saved = {}; }
    const runs = Array.isArray(saved?.playthroughs) ? saved.playthroughs : [];
    const archived = Array.isArray(saved?.preSeriesRuns) ? saved.preSeriesRuns : [];
    for (const run of [...runs, ...archived]) {
      for (const id of Array.isArray(run?.path) ? run.path : []) visited.add(String(id));
    }
    // Match the graph and XP completion rule, including unreachable manual nodes.
    for (const [id, node] of Object.entries(saved?.graph || {})) {
      if (discovery || isMappedGraphNode(node)) visited.add(String(id));
      if (discovery) for (const choice of Array.isArray(node?.choices) ? node.choices : []) visited.add(String(choice));
    }
    return { count: total, complete: hasFullBookCoverage(row, visited, canonical, {
      alphanumericSections: saved.alphanumericSections === true,
      uncountedSections: [...(Array.isArray(saved.uncountedSections) ? saved.uncountedSections : []),
        ...(row.uncounted_entry == null ? [] : [row.uncounted_entry])],
    }) };
  }

  const checkCollections = require('./collection-completion-gems').createCollectionCompletionChecker(db, completion, discovery);
  const check = db.transaction((userId, bookId) => {
    const account = user.get(userId);
    if (!account) return 0;
    const minimumSections = account.is_squire ? 25 : 50;
    const row = book.get(bookId);
    if (!row) return 0;
    // An incomplete/private member cannot complete any public collection.
    // Avoid scanning every other member on each ordinary discovery or visit.
    const bookComplete = !row.is_container && row.is_public && completion(userId,row).complete;
    if (!row.is_container && !bookComplete) return 0;
    let earned = 0;
    if (row.is_public && !row.is_container && row.total_sections >= minimumSections && !rewarded.get(userId, row.id, 'book')) {
      if (bookComplete) earned += award.run(userId, row.id, 'book').changes;
    }
    const anthologyIds = discovery ? [] : row.is_container ? [{ id: row.id }] : parents.all(bookId, bookId);
    for (const { id } of anthologyIds) {
      const anthology = book.get(id);
      if (rewarded.get(userId, id, 'anthology') || !anthology?.is_container || !anthology.is_public) continue;
      const members = children.all(id,id).map(child => book.get(child.id));
      if (!members.length || members.some(child => !child.is_public) || members.reduce((n, child) => n+child.total_sections,0) < minimumSections) continue;
      if (members.every(child => completion(userId,child).complete)) earned += award.run(userId,id,'anthology').changes;
    }
    return earned + checkCollections(userId, bookId, minimumSections);
  });
  return (userId, bookId) => check.immediate(userId,bookId);
}

function backfillRubiesForUser(db, userId) {
  return db.transaction(() => {
    const check = createRubyCompletionChecker(db);
    const candidates = db.prepare(`SELECT book_id FROM user_books WHERE user_id=? UNION
      SELECT CAST(substr(ref,1,instr(ref,':')-1) AS INTEGER) FROM xp_events
      WHERE user_id=? AND event='visit_node'`).all(userId,userId);
    let earned = 0;
    for (const { book_id } of candidates) earned += check(userId,book_id);
    return earned;
  }).immediate();
}

function backfillRubies(db) {
  db.transaction(() => {
    if (!db.prepare("SELECT 1 FROM ruby_migrations WHERE name='completion-v1'").get()) {
      const check = createRubyCompletionChecker(db);
      // Include deleted-library progress preserved in the permanent visits ledger.
      const candidates = db.prepare(`SELECT user_id,book_id FROM user_books UNION
        SELECT user_id,CAST(substr(ref,1,instr(ref,':')-1) AS INTEGER) FROM xp_events WHERE event='visit_node'`).all();
      for (const { user_id,book_id } of candidates) check(user_id,book_id);
      db.prepare("INSERT INTO ruby_migrations(name) VALUES('completion-v1')").run();
    }
    if (!db.prepare("SELECT 1 FROM ruby_migrations WHERE name='squire-completion-25-v1'").get()) {
      for (const { id } of db.prepare('SELECT id FROM users WHERE is_squire=1').all()) backfillRubiesForUser(db,id);
      db.prepare("INSERT INTO ruby_migrations(name) VALUES('squire-completion-25-v1')").run();
    }
    if (!db.prepare("SELECT 1 FROM ruby_migrations WHERE name='player-completion-50-v1'").get()) {
      for (const { id } of db.prepare('SELECT id FROM users WHERE is_squire=0').all()) backfillRubiesForUser(db,id);
      db.prepare("INSERT INTO ruby_migrations(name) VALUES('player-completion-50-v1')").run();
    }
    if (!db.prepare("SELECT 1 FROM ruby_migrations WHERE name='mapped-completion-v1'").get()) {
      for (const { id } of db.prepare('SELECT DISTINCT user_id AS id FROM user_books').all()) backfillRubiesForUser(db,id);
      db.prepare("INSERT INTO ruby_migrations(name) VALUES('mapped-completion-v1')").run();
    }
    if (!db.prepare("SELECT 1 FROM ruby_migrations WHERE name='discoverable-completion-v1'").get()) {
      const check = createRubyCompletionChecker(db);
      const candidates = db.prepare(`SELECT user_id,book_id FROM user_books WHERE book_id IN
        (SELECT id FROM books WHERE discoverable_sections>0 AND discoverable_sections<total_sections)
        UNION SELECT user_id,b.id AS book_id FROM xp_events x JOIN books b
        ON b.id=CAST(substr(x.ref,1,instr(x.ref,':')-1) AS INTEGER) WHERE x.event='visit_node'
        AND b.discoverable_sections>0 AND b.discoverable_sections<b.total_sections`).all();
      for (const {user_id,book_id} of candidates) check(user_id,book_id);
      db.prepare("INSERT INTO ruby_migrations(name) VALUES('discoverable-completion-v1')").run();
    }
    if (!db.prepare("SELECT 1 FROM ruby_migrations WHERE name='supplemental-epilogue-completion-v1'").get()) {
      const check = createRubyCompletionChecker(db);
      const candidates = db.prepare(`SELECT DISTINCT ub.user_id,ub.book_id FROM user_books ub
        JOIN book_sections s ON s.book_id=ub.book_id
        WHERE lower(s.section_id) IN ('epilog','epilogue')
        UNION SELECT DISTINCT x.user_id,s.book_id FROM xp_events x JOIN book_sections s
        ON s.book_id=CAST(substr(x.ref,1,instr(x.ref,':')-1) AS INTEGER)
        WHERE x.event='visit_node' AND lower(s.section_id) IN ('epilog','epilogue')`).all();
      for (const {user_id,book_id} of candidates) check(user_id,book_id);
      db.prepare("INSERT INTO ruby_migrations(name) VALUES('supplemental-epilogue-completion-v1')").run();
    }
    if (!db.prepare("SELECT 1 FROM ruby_migrations WHERE name='supplemental-matter-completion-v1'").get()) {
      const check = createRubyCompletionChecker(db);
      const candidates = db.prepare(`SELECT DISTINCT ub.user_id,ub.book_id FROM user_books ub
        JOIN book_sections s ON s.book_id=ub.book_id WHERE ${supplementalSectionSql('s.section_id')}
        UNION SELECT DISTINCT x.user_id,s.book_id FROM xp_events x JOIN book_sections s
        ON s.book_id=CAST(substr(x.ref,1,instr(x.ref,':')-1) AS INTEGER)
        WHERE x.event='visit_node' AND ${supplementalSectionSql('s.section_id')}`).all();
      for (const {user_id,book_id} of candidates) check(user_id,book_id);
      db.prepare("INSERT INTO ruby_migrations(name) VALUES('supplemental-matter-completion-v1')").run();
    }
    if (!db.prepare("SELECT 1 FROM ruby_migrations WHERE name='sleep-reference-completion-v1'").get()) {
      const check = createRubyCompletionChecker(db);
      const candidates = db.prepare(`SELECT DISTINCT ub.user_id,ub.book_id FROM user_books ub
        JOIN book_sections s ON s.book_id=ub.book_id WHERE lower(s.section_id)='sleep'
        UNION SELECT DISTINCT x.user_id,s.book_id FROM xp_events x JOIN book_sections s
        ON s.book_id=CAST(substr(x.ref,1,instr(x.ref,':')-1) AS INTEGER)
        WHERE x.event='visit_node' AND lower(s.section_id)='sleep'`).all();
      for (const {user_id,book_id} of candidates) check(user_id,book_id);
      db.prepare("INSERT INTO ruby_migrations(name) VALUES('sleep-reference-completion-v1')").run();
    }
  }).immediate();
}

// The pre-existing API key rubiesBalance is the client’s diamond balance.
function rubyInfoForUser(db, userId) {
  const row = db.prepare(`SELECT r.*,
    (SELECT COUNT(*) FROM users) AS rate,(SELECT rubies FROM ruby_market WHERE id=1) AS stock
    FROM users u LEFT JOIN user_diamonds r ON r.user_id=u.id WHERE u.id=?`).get(userId);
  if (!row) return {};
  return {
    rubiesEarned: row?.diamonds_earned || 0,
    rubiesCollectibleEarned: row?.diamonds_collectibles || 0,
    rubiesBalance: (row?.diamonds_earned || 0)+(row?.diamonds_bought || 0)-(row?.diamonds_spent || 0),
    rubiesExchanged: row?.diamonds_spent || 0, rubiesBought: row?.diamonds_bought || 0,
    rubyExchangeRate: row.rate, rubyBuyRate: row.rate,
    rubyPurchaseStock: row.stock || 0,
  };
}

module.exports = { initializeRubies, createRubyCompletionChecker, backfillRubiesForUser, backfillRubies, rubyInfoForUser, hasRubyAccess };
