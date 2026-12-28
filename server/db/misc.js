'use strict';

// Notifications, exports, GC supply, and app-birth helpers.

const { db, _naturalCompareByName } = require('./connection');
const { _insertNotif, coinBalance, computeLevel } = require('./xp');
const { createBulkGcGifts } = require('./bulk-gifts');
const { createSeasonPayouts, getSeasonPayoutReports } = require('./season-payouts');
const { adminNotificationSql } = require('./notification-policy');

const adminNotificationFilter = adminNotificationSql('type', 'payload');

db.exec(`
  CREATE TABLE IF NOT EXISTS notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    type       TEXT    NOT NULL,
    payload    TEXT    NOT NULL DEFAULT '{}',
    seen       INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER DEFAULT (strftime('%s','now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

function getNotifications(userId) {
  const items = db.prepare(
    `SELECT id, type, payload, seen, created_at FROM notifications WHERE user_id = ? AND ${adminNotificationFilter} ORDER BY created_at DESC LIMIT 25`
  ).all(userId).map(r => ({
    id: r.id,
    type: r.type,
    payload: JSON.parse(r.payload),
    seen: r.seen === 1,
    createdAt: r.created_at * 1000,
  }));
  return { unseen: items.filter(i => !i.seen).length, items };
}

// Mark only the visible latest-25 notification window seen.
function markNotificationsSeen(userId) {
  db.prepare(`
    UPDATE notifications SET seen = 1 WHERE seen = 0 AND id IN (
      SELECT id FROM notifications WHERE user_id = ? AND ${adminNotificationFilter} ORDER BY created_at DESC LIMIT 25
    )
  `).run(userId);
}

const _exportRow = ({ state_data, notebook, user_rating, series_name, series_open_world, ...b }) => ({
  ...b,
  userRating:   user_rating ?? null,
  notebook:     notebook ?? '',
  seriesName:   series_name ?? null,
  isOpenWorld:  !!series_open_world,
  state: (() => { try { return JSON.parse(state_data); } catch { return {}; } })(),
});

// Export full book metadata but omit gated PDF paths.
const _exportQuery = `
  SELECT b.id, b.name, b.total_sections, b.discoverable_sections, b.isbn, b.issn, b.asin,
         b.pages, b.authors, b.description, b.created_at, b.cover_path, b.is_public,
         ub.state_data, COALESCE(sn.notebook, ub.notebook) AS notebook, ub.rating AS user_rating,
         s.name AS series_name, s.is_open_world AS series_open_world
  FROM user_books ub
  JOIN books b ON b.id = ub.book_id
  LEFT JOIN books p ON p.id = b.parent_book_id
  LEFT JOIN series s ON s.id = COALESCE(b.series_id, p.series_id)
  LEFT JOIN series_notebooks sn ON sn.user_id = ub.user_id AND sn.series_id = s.id AND s.is_open_world = 1`;

function getAllBooksForExport(userId) {
  const rows = db.prepare(`${_exportQuery} WHERE ub.user_id = ?`).all(userId);
  return rows.sort(_naturalCompareByName).map(_exportRow);
}

function getBookForExport(userId, bookId) {
  const row = db.prepare(`${_exportQuery} WHERE ub.user_id = ? AND ub.book_id = ?`).get(userId, bookId);
  return row ? _exportRow(row) : null;
}

function getAdminGcSupply(appBirthAt) {
  const users       = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const books       = db.prepare("SELECT COUNT(*) AS n FROM books WHERE parent_book_id IS NULL AND is_container=0").get().n;
  const series      = db.prepare('SELECT COUNT(*) AS n FROM series').get().n;
  const anthologies = db.prepare("SELECT COUNT(*) AS n FROM books WHERE is_container=1 AND parent_book_id IS NULL").get().n;
  const levelUps          = db.prepare("SELECT COALESCE(SUM(CAST((-1 + SQRT(1 + 8.0 * xp / 1000)) / 2 AS INTEGER)), 0) AS n FROM users WHERE xp > 0").get().n;
  const authors           = db.prepare("SELECT COUNT(DISTINCT authors) AS n FROM books WHERE authors IS NOT NULL AND authors != ''").get().n;
  const pdfs              = db.prepare("SELECT COUNT(*) AS n FROM books WHERE pdf_path IS NOT NULL").get().n;
  const days              = Math.floor((Math.floor(Date.now() / 1000) - appBirthAt) / 86400);
  const crystals         = db.prepare('SELECT generated FROM admin_crystal_gold WHERE id=1').get()?.generated || 0;
  const readingPurchases = db.prepare('SELECT received FROM admin_reading_gold WHERE id=1').get()?.received || 0;
  const imports = db.prepare('SELECT COALESCE(MAX(ordinal), 0) AS n FROM book_import_mining').get().n;
  // A milestone gem already contributed its import's GC through the crystal triggers.
  const importGold = imports - Math.floor(imports / 25);
  const earned = users + books + series + anthologies + levelUps + authors + pdfs + days + crystals + readingPurchases + importGold;
  const gifted      = parseInt(db.prepare("SELECT value FROM admin_settings WHERE key='admin_gc_gifted'").get()?.value || '0');
  return { earned, gifted, available: Math.max(0, earned - gifted), readingPurchases };
}

function adminGiftGc(userId, amount, message) {
  const user = db.prepare('SELECT id, username FROM users WHERE id = ?').get(userId);
  if (!user) return null;
  db.prepare('UPDATE users SET bonus_coins = bonus_coins + ?, admin_gifted_coins = admin_gifted_coins + ? WHERE id = ?').run(amount, amount, userId);
  const prev   = parseInt(db.prepare("SELECT value FROM admin_settings WHERE key='admin_gc_gifted'").get()?.value || '0');
  db.prepare("INSERT OR REPLACE INTO admin_settings (key, value) VALUES ('admin_gc_gifted', ?)").run(String(prev + amount));
  const row    = db.prepare('SELECT xp, coins_spent, bonus_coins, bonus_gc_mint_purchased FROM users WHERE id = ?').get(userId);
  const balance = coinBalance(row);
  _insertNotif.run(userId, 'gc_gift', JSON.stringify({ amount, balance, message: message || null }));
  return { ok: true, balance };
}

function getAppBirthTimestamp() {
  const u = db.prepare('SELECT MIN(created_at) AS m FROM users').get()?.m;
  const b = db.prepare('SELECT MIN(created_at) AS m FROM books').get()?.m;
  const vals = [u, b].filter(v => v != null);
  return vals.length ? Math.min(...vals) : Math.floor(Date.now() / 1000);
}

const bulkGcGifts = createBulkGcGifts({ db, getSupply: getAdminGcSupply, computeLevel, gift: adminGiftGc });
const settleSeasonParticipation = createSeasonPayouts({ db, getSupply: getAdminGcSupply, gift: adminGiftGc });

module.exports = {
  getNotifications, markNotificationsSeen,
  getAllBooksForExport, getBookForExport,
  getAdminGcSupply, adminGiftGc,
  settleSeasonParticipation,
  getSeasonPayoutReports: () => getSeasonPayoutReports(db),
  adminPreviewBulkGc: bulkGcGifts.preview, adminGiftBulkGc: bulkGcGifts.send,
  getAppBirthTimestamp,
  backupDb: dest => db.backup(dest),
};
