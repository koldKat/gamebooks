'use strict';

// Each language edition has its own book ID. Keep the receipt even if its
// reader is rebuilt or retired, so earned stock and milestone order survive.
function initializeImportMining(db) {
  const hasReader = 'NEW.is_container = 0 AND NEW.has_live_reading = 1';
  const hasSections = 'EXISTS (SELECT 1 FROM book_sections WHERE book_id = NEW.id)';
  const credit = `INSERT INTO book_import_mining (book_id)
    SELECT NEW.id WHERE NOT EXISTS (SELECT 1 FROM book_import_mining WHERE book_id = NEW.id);`;
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS book_import_mining (
        ordinal INTEGER PRIMARY KEY,
        book_id INTEGER NOT NULL UNIQUE
      );

      -- Legacy wallet identifiers for rubies and diamonds are reversed.
      CREATE TRIGGER IF NOT EXISTS mine_import_gem AFTER INSERT ON book_import_mining
      WHEN NEW.ordinal % 25 = 0 BEGIN
        UPDATE emerald_market SET emeralds = emeralds + 1, emeralds_mined = emeralds_mined + 1
          WHERE id = 1 AND NEW.ordinal % 50 = 25;
        UPDATE diamond_market SET diamonds = diamonds + 1, diamonds_mined = diamonds_mined + 1
          WHERE id = 1 AND NEW.ordinal % 100 = 50;
        UPDATE ruby_market SET rubies = rubies + 1, rubies_generated = rubies_generated + 1
          WHERE id = 1 AND NEW.ordinal % 100 = 0;
      END;

      -- Importers can write the reading flag or the sections first.
      CREATE TRIGGER IF NOT EXISTS mine_import_book AFTER INSERT ON books
      WHEN ${hasReader} AND ${hasSections} BEGIN ${credit} END;
      CREATE TRIGGER IF NOT EXISTS mine_import_reader AFTER UPDATE OF has_live_reading, is_container ON books
      WHEN ${hasReader} AND ${hasSections} BEGIN ${credit} END;
      CREATE TRIGGER IF NOT EXISTS mine_import_section AFTER INSERT ON book_sections
      WHEN NOT EXISTS (SELECT 1 FROM book_import_mining WHERE book_id = NEW.book_id)
        AND EXISTS (SELECT 1 FROM books WHERE id = NEW.book_id AND is_container = 0 AND has_live_reading = 1)
      BEGIN
        INSERT INTO book_import_mining (book_id) VALUES (NEW.book_id);
      END;

      INSERT INTO book_import_mining (book_id)
        SELECT b.id FROM books b
        WHERE b.is_container = 0 AND b.has_live_reading = 1
          AND EXISTS (SELECT 1 FROM book_sections WHERE book_id = b.id)
          AND NOT EXISTS (SELECT 1 FROM book_import_mining WHERE book_id = b.id)
        ORDER BY b.id;
    `);
  }).immediate();
}

module.exports = { initializeImportMining };
