'use strict';

const { db } = require('./connection');

db.exec(`CREATE TABLE IF NOT EXISTS custom_book_translations (
  book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE
)`);

db.prepare(`INSERT OR IGNORE INTO custom_book_translations (book_id)
  SELECT id FROM books WHERE id = 3549 AND name = 'Твоят първи покемон!'`).run();

const findPublicTranslations = db.prepare(`
  SELECT b.id FROM custom_book_translations t JOIN books b ON b.id = t.book_id
  WHERE b.is_public = 1 AND b.is_container = 0 AND (? = 0 OR b.cover_path != '')
  ORDER BY b.id
`).pluck();

function getPublicTranslationIds() {
  return findPublicTranslations.all(0);
}

const findPublicTranslationSeries = db.prepare(`
  SELECT DISTINCT b.series_id
  FROM custom_book_translations t
  JOIN books b ON b.id = t.book_id
  JOIN series s ON s.id = b.series_id
  WHERE s.is_public = 1 AND b.is_public = 1 AND b.is_container = 0
    AND NOT EXISTS (
      SELECT 1 FROM books member
      WHERE member.series_id = s.id AND member.is_public = 1 AND member.is_container = 0
        AND NOT EXISTS (SELECT 1 FROM custom_book_translations mt WHERE mt.book_id = member.id)
    )
  ORDER BY b.series_id
`).pluck();

function getPublicTranslationSeriesIds() {
  return findPublicTranslationSeries.all();
}

function resolveCoverSearchAlias(query) {
  if (query?.trim().toLowerCase() !== 'sashii') return null;
  return findPublicTranslations.all(1);
}

module.exports = { getPublicTranslationIds, getPublicTranslationSeriesIds, resolveCoverSearchAlias };
