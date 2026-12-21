'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { BOOKS_DIR } = require('./paths');

// Keep saved download links working after files move into format folders.
// Static serving applies the same access rules to the resolved file.
function legacyBookDownload(urlPath, directory = BOOKS_DIR) {
  const match = /^\/books\/([^/\\]+\.(pdf))$/i.exec(urlPath);
  if (!match) return null;
  const target = path.join(directory, match[2].toLowerCase() + 's', match[1]);
  return fs.existsSync(target) ? target : null;
}

function canDownloadBookPdf(db, pdfPath, userId) {
  return db.prepare(`
    SELECT COALESCE(MAX(CASE WHEN b.is_public = 1 OR b.created_by = ? OR EXISTS (
      SELECT 1 FROM user_books ub WHERE ub.book_id = b.id AND ub.user_id = ?
    ) THEN 1 ELSE 0 END), 1)
    FROM books b
    WHERE b.pdf_path = ?
  `).pluck().get(userId, userId, pdfPath) === 1;
}

module.exports = { legacyBookDownload, canDownloadBookPdf };
