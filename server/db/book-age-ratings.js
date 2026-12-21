'use strict';

function initializeBookAgeRatings(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS book_age_ratings (
    book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
    age INTEGER NOT NULL CHECK(age IN (3, 7, 12, 16, 18)),
    reason TEXT NOT NULL CHECK(length(trim(reason)) > 0)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS book_unimported_rating_reviews (
    book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
    age INTEGER CHECK(age IN (3, 7, 12, 16, 18)),
    reason TEXT NOT NULL CHECK(length(trim(reason)) > 0),
    source_url TEXT CHECK(age IS NULL OR length(trim(source_url)) > 0),
    reviewed_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
    CHECK(age IS NULL OR source_url IS NOT NULL)
  )`);
}

function getPublicBookAgeRatings(db) {
  return db.prepare(`
    SELECT r.book_id, r.age FROM book_age_ratings r
    JOIN books b ON b.id = r.book_id
    WHERE b.is_public = 1 AND b.is_container = 0
      AND EXISTS (SELECT 1 FROM book_sections s WHERE s.book_id = r.book_id)
    UNION ALL
    SELECT r.book_id, COALESCE(r.age, 'nr') FROM book_unimported_rating_reviews r
    JOIN books b ON b.id = r.book_id
    WHERE b.is_public = 1 AND b.is_container = 0
      AND NOT EXISTS (SELECT 1 FROM book_sections s WHERE s.book_id = r.book_id)
    ORDER BY book_id
  `).all().map(row => [row.book_id, row.age]);
}

module.exports = { initializeBookAgeRatings, getPublicBookAgeRatings };
