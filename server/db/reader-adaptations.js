'use strict';

function initializeReaderAdaptations(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS book_reader_adaptations (
    book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE
  )`);
}

function getPublicAdaptationIds(db) {
  return db.prepare(`
    SELECT a.book_id FROM book_reader_adaptations a
    JOIN books b ON b.id = a.book_id
    WHERE b.is_public = 1
    ORDER BY a.book_id
  `).pluck().all();
}

function getPublicAdaptationSeriesIds(db) {
  return db.prepare(`
    SELECT DISTINCT b.series_id
    FROM book_reader_adaptations a
    JOIN books b ON b.id = a.book_id
    JOIN series s ON s.id = b.series_id
    WHERE s.is_public = 1 AND b.is_public = 1 AND b.is_container = 0
      AND NOT EXISTS (
        SELECT 1 FROM books member
        WHERE member.series_id = s.id AND member.is_public = 1 AND member.is_container = 0
          AND NOT EXISTS (SELECT 1 FROM book_reader_adaptations ma WHERE ma.book_id = member.id)
      )
    ORDER BY b.series_id
  `).pluck().all();
}

module.exports = { initializeReaderAdaptations, getPublicAdaptationIds, getPublicAdaptationSeriesIds };
