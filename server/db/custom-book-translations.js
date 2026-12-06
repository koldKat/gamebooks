'use strict';

const { db } = require('./connection');

db.exec(`CREATE TABLE IF NOT EXISTS custom_book_translations (
  book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
  show_in_sashii_search INTEGER NOT NULL DEFAULT 0 CHECK(show_in_sashii_search IN (0, 1))
)`);

const sashiiColumn = db.prepare('PRAGMA table_info(custom_book_translations)').all()
  .find(column => column.name === 'show_in_sashii_search');
if (!sashiiColumn) {
  db.transaction(() => {
    db.exec(`
      ALTER TABLE custom_book_translations
        ADD COLUMN show_in_sashii_search INTEGER NOT NULL DEFAULT 0
        CHECK (show_in_sashii_search IN (0, 1));

      UPDATE custom_book_translations SET show_in_sashii_search = 1;
      UPDATE custom_book_translations SET show_in_sashii_search = 0
      WHERE book_id IN (
        SELECT id FROM books WHERE (id, name) IN (
          (3989, 'Късметът на негодника'),
          (3993, 'Зората на джедаите'),
          (3994, 'Ловецът на глави'),
          (3998, 'Междузвездни войни: Измръзване')
        )
      );
    `);
  })();
} else if (sashiiColumn.dflt_value !== '0') {
  db.transaction(() => {
    db.exec(`
      CREATE TABLE custom_book_translations_next (
        book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
        show_in_sashii_search INTEGER NOT NULL DEFAULT 0 CHECK(show_in_sashii_search IN (0, 1))
      );
      INSERT INTO custom_book_translations_next (book_id, show_in_sashii_search)
        SELECT book_id, show_in_sashii_search FROM custom_book_translations;
      DROP TABLE custom_book_translations;
      ALTER TABLE custom_book_translations_next RENAME TO custom_book_translations;
    `);
  })();
}

db.prepare(`INSERT OR IGNORE INTO custom_book_translations (book_id, show_in_sashii_search)
  SELECT id, 1 FROM books WHERE id = 3549 AND name = 'Твоят първи покемон!'`).run();

const publicTranslations = `
  SELECT b.id FROM custom_book_translations t JOIN books b ON b.id = t.book_id
  WHERE b.is_public = 1 AND b.is_container = 0
`;
const findPublicTranslations = db.prepare(`${publicTranslations} ORDER BY b.id`).pluck();
const findSashiiCovers = db.prepare(`${publicTranslations}
  AND t.show_in_sashii_search = 1 AND b.cover_path != ''
  AND EXISTS (SELECT 1 FROM book_age_ratings r WHERE r.book_id = b.id AND r.age <= 7)
  AND EXISTS (SELECT 1 FROM book_sections imported WHERE imported.book_id = b.id)
  ORDER BY b.id
`).pluck();

function getPublicTranslationIds() {
  return findPublicTranslations.all();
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
  return findSashiiCovers.all();
}

module.exports = { getPublicTranslationIds, getPublicTranslationSeriesIds, resolveCoverSearchAlias };
