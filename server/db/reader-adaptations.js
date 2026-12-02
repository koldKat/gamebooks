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

module.exports = { initializeReaderAdaptations, getPublicAdaptationIds };
