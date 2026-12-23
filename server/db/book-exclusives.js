'use strict';

const { db } = require('./connection');

db.exec(`CREATE TABLE IF NOT EXISTS book_exclusives (
  book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE
)`);

// The first Tracker-created gamebook is the Bulgarian Wakefield edition.
db.prepare(`INSERT OR IGNORE INTO book_exclusives (book_id)
  SELECT id FROM books WHERE id = 4266 AND name = 'Битката за Уейкфийлд'`).run();

function getPublicExclusiveIds() {
  return db.prepare(`SELECT b.id FROM book_exclusives e JOIN books b ON b.id = e.book_id
    WHERE b.is_public = 1 AND b.is_container = 0 ORDER BY b.id`).pluck().all();
}

module.exports = { getPublicExclusiveIds };
