'use strict';

const path = require('node:path');
const Database = require('better-sqlite3');

async function request(route, options = {}) {
  const response = await fetch('http://127.0.0.1:3000' + route, {
    signal: AbortSignal.timeout(10000), ...options,
  });
  if (!response.ok) throw new Error(`${response.status} ${route}: ${await response.text()}`);
  return response.json();
}

async function publishBookContribution(bookId) {
  if (!Number.isSafeInteger(bookId) || bookId < 1) throw new Error('Provide the verified staged book ID');
  const database = new Database(path.join(__dirname, '..', 'database.sqlite'), { readonly: true });
  let book;
  try {
    book = database.prepare(`SELECT b.*,
        EXISTS(SELECT 1 FROM custom_book_translations t WHERE t.book_id=b.id) AS isFanTranslation,
        EXISTS(SELECT 1 FROM book_reading_modes m WHERE m.book_id=b.id) AS hasReadingMode
      FROM books b JOIN users u ON u.id=b.created_by
      JOIN book_import_checklist c ON c.book_id=b.id
      WHERE b.id=? AND lower(u.username)='koldkat' AND u.is_admin=1
        AND b.has_live_reading=1 AND b.is_container=0 AND COALESCE(c.unimportable,0)=0
        AND c.paragraph_implosion_ck=1 AND c.paragraph_explosion_ck=1 AND c.section_glue_ck=1
        AND c.links_conservative_ck=1 AND c.graph_connectivity_ck=1 AND c.frontmatter_done=1
        AND c.enemy_roster_reported=1 AND c.prose_full_read=1 AND c.paragraph_structure_verified=1
        AND (c.sim_applicable=0 OR (c.sim_applicable=1 AND c.sim_registered=1 AND b.has_battle_sim=1))
        AND EXISTS(SELECT 1 FROM book_sections s WHERE s.book_id=b.id)`).get(bookId);
  } finally {
    database.close();
  }
  if (!book) throw new Error('The owner’s staged book must pass its import audit before publication');

  const { isFanTranslation, hasReadingMode, ...catalogFields } = book;
  if (isFanTranslation && !hasReadingMode) {
    const reading = await request(`/api/admin/books/${bookId}/reading-mode`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'regular' }),
    });
    if (reading.mode !== 'regular') throw new Error('The fan translation did not receive regular reading access');
  }

  if (!book.is_public) {
    const updated = await request(`/api/books/${bookId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...catalogFields, is_public: true }),
    });
    if (updated.book?.is_public !== 1) throw new Error('The book did not become public');
  }
  const completion = await request(`/api/admin/books/${bookId}/import-complete`, { method: 'POST' });
  if (!completion.credit) throw new Error('The publication response did not confirm owner contribution credit');
  return completion.credit;
}

if (require.main === module) {
  publishBookContribution(Number(process.argv[2]))
    .then(credit => console.log(JSON.stringify(credit)))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { publishBookContribution };
