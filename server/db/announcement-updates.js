'use strict';

function isReleaseTitle(column) {
  const version = `substr(${column}, 4, length(${column}) - 12)`;
  return `(${column} GLOB 'v. * released'
    AND ${version} GLOB '[0-9]*[0-9]'
    AND ${version} NOT GLOB '*[^0-9.]*'
    AND ${version} NOT GLOB '*..*'
    AND length(${version}) - length(replace(${version}, '.', '')) = 3)`;
}

function initializeAnnouncementUpdates(db) {
  db.transaction(() => {
    const columns = db.prepare('PRAGMA table_info(announcements)').all();
    if (!columns.some(column => column.name === 'updated_at')) {
      db.exec('ALTER TABLE announcements ADD COLUMN updated_at INTEGER DEFAULT NULL');
    }
    if (!columns.some(column => column.name === 'edit_revision')) {
      db.exec('ALTER TABLE announcements ADD COLUMN edit_revision INTEGER NOT NULL DEFAULT 0');
    }
    // Both admin edits and offline release edits invalidate the feed. A version
    // correction keeps the time of the last substantive edit.
    db.exec(`
      DROP TRIGGER IF EXISTS announcement_edited_at;
      CREATE TRIGGER announcement_edited_at
      AFTER UPDATE OF title, body ON announcements
      WHEN NEW.is_draft = 0 AND (NEW.title IS NOT OLD.title OR NEW.body IS NOT OLD.body)
      BEGIN
        UPDATE announcements
        SET edit_revision = OLD.edit_revision + 1,
            updated_at = CASE
              WHEN NEW.body IS OLD.body AND ${isReleaseTitle('OLD.title')} AND ${isReleaseTitle('NEW.title')}
                THEN OLD.updated_at
              WHEN NEW.updated_at IS NOT OLD.updated_at THEN NEW.updated_at
              ELSE MAX(COALESCE(OLD.updated_at, 0) + 1,
                CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
            END
        WHERE id = NEW.id;
      END;
    `);
  })();
}

module.exports = { initializeAnnouncementUpdates };
