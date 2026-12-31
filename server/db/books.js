'use strict';

// Book, library, stash, series, run, enemy, and rating persistence.

const { db, _foldForSearch, _naturalCompare, _naturalCompareByName, _getPdfSize } = require('./connection');
const { createAuthorRatings } = require('./author-ratings');
const {
  awardXp, awardCoins, reportGemReward, _discoveredSet, _mappedSet, _checkGroupMilestone,
} = require('./xp');
const { awardRatingVote } = require('./vote-gems');
const { getPublicAdaptationSeriesIds } = require('./reader-adaptations');
require('./book-exclusives');
const { leaveParty } = require('./parties');
const { uncountedReadingSections, supplementalSectionSql, restoreCompletedEndingMappings } = require('./reading-section-counts');
const { getAuthorRatings: _getAuthorRatings, getAuthorPortraits, getAuthorBookIds, linkAuthors } = createAuthorRatings(db);

// Live reading is account-unrestricted; retain one gate for any future access policy.
function _canLiveRead(_userId) {
  return true;
}

// Read shared imported prose, not per-player graphs; missing sections return null.
function getBookSection(bookId, sectionId) {
  const row = db.prepare('SELECT html, choices FROM book_sections WHERE book_id = ? AND section_id = ?').get(bookId, String(sectionId));
  if (!row) {
    // Printed setup passages can return to the rules without adding a graph section.
    if (String(sectionId) === 'rules') {
      const matter = db.prepare('SELECT rules_text FROM book_frontmatter WHERE book_id = ?').get(bookId);
      if (matter?.rules_text) return { html: matter.rules_text, choices: [] };
    }
    return null;
  }
  let choices = [];
  try { choices = JSON.parse(row.choices); } catch {}
  return { html: row.html, choices };
}

function getBookNumberingMinimum(book, totalSections) {
  const extra = Math.max(0, book.total_sections - (book.max_section_number ?? book.total_sections));
  if (!extra) return totalSections;
  const rows = db.prepare('SELECT section_id FROM book_sections WHERE book_id = ?').all(book.id);
  let lettered = 0, highestNumeric = 0;
  for (const row of rows) {
    if (/^(?:\p{L}+\d+|\d+\p{L}+)$/u.test(row.section_id)) lettered++;
    else if (/^\d+$/.test(row.section_id) && Number.isSafeInteger(Number(row.section_id))) highestNumeric = Math.max(highestNumeric, Number(row.section_id));
  }
  return Math.max(1, highestNumeric, totalSections - Math.min(extra, lettered));
}

function getBooks(userId, hasPdfAccess = false) {
  const canLiveRead = _canLiveRead(userId);
  const rows = db.prepare(`
    SELECT b.id, b.name, b.total_sections, b.max_section_number, b.discoverable_sections,
           b.isbn, b.issn, b.asin, b.cover_path, b.pdf_path, b.created_at, b.created_by, b.is_public, b.is_nsfw,
           b.pages, b.authors, b.description, b.language,
           CASE WHEN rank_review.book_id IS NOT NULL THEN COALESCE(rank_review.age, 'nr') ELSE age.age END AS age_rating,
           EXISTS(SELECT 1 FROM book_exclusives e WHERE e.book_id = b.id) AS is_exclusive,
           EXISTS(SELECT 1 FROM custom_book_translations t WHERE t.book_id = b.id) AS is_fan_translation,
           EXISTS(SELECT 1 FROM book_reader_adaptations a WHERE a.book_id = b.id) AS is_adaptation,
           b.series_id, b.series_number, b.is_container, b.parent_book_id, b.book_order, b.has_battle_sim, b.has_live_reading,
           s.name AS series_name,
           CASE WHEN e.counts_as_section = 0 THEN e.section_id END AS uncounted_entry,
           ub.state_data, ub.created_at AS ub_created_at, ub.updated_at AS ub_updated_at, ub.rating AS user_rating,
           ub.party_id, ub.bg_hidden, ub.bg_pos_y
    FROM user_books ub
    JOIN books b ON b.id = ub.book_id
    LEFT JOIN series s ON s.id = b.series_id
    LEFT JOIN book_reading_entries e ON e.book_id = b.id
    LEFT JOIN book_age_ratings age ON age.book_id = b.id AND b.is_container = 0
      AND EXISTS (SELECT 1 FROM book_sections imported WHERE imported.book_id = b.id)
    LEFT JOIN book_unimported_rating_reviews rank_review ON rank_review.book_id = b.id AND b.is_container = 0
      AND NOT EXISTS (SELECT 1 FROM book_sections imported WHERE imported.book_id = b.id)
    WHERE ub.user_id = ?
    ORDER BY ub.created_at ASC
  `).all(userId);
  const ratings = new Map(db.prepare(`
    SELECT book_id, AVG(rating) AS avg_rating, COUNT(rating) AS vote_count
    FROM user_books WHERE rating IS NOT NULL
      AND book_id IN (SELECT book_id FROM user_books WHERE user_id = ?)
    GROUP BY book_id
  `).all(userId).map(row => [row.book_id, row]));
  const extraAnthologyIds = {};
  const supplementalByBook = new Map();
  for (const { book_id, section_id } of db.prepare(`SELECT book_id,section_id FROM book_sections
    WHERE book_id IN (SELECT book_id FROM user_books WHERE user_id=?) AND ${supplementalSectionSql('book_sections.section_id', 'book_sections.book_id')}`).all(userId)) {
    if (!supplementalByBook.has(book_id)) supplementalByBook.set(book_id, []);
    supplementalByBook.get(book_id).push(section_id);
  }
  const extraAnthologyOrders = {};
  for (const row of db.prepare(`SELECT book_id, anthology_id, book_order FROM book_anthology_memberships
    WHERE book_id IN (SELECT book_id FROM user_books WHERE user_id = ?)`).all(userId)) {
    (extraAnthologyIds[row.book_id] ??= []).push(row.anthology_id);
    (extraAnthologyOrders[row.book_id] ??= {})[row.anthology_id] = row.book_order;
  }
  return rows.map(({ state_data, ub_created_at, ub_updated_at, user_rating, bg_hidden, bg_pos_y, has_live_reading, uncounted_entry, ...b }) => {
    let visited = 0;
    let last_run_at = null;
    try {
      const s = JSON.parse(state_data || '{}');
      restoreCompletedEndingMappings(s);
      const pts = s.playthroughs || [];
      // Library completion represents the same mapped nodes as the play area.
      // Run paths include newly entered destinations whose choices are still unknown.
      const excluded = [...(supplementalByBook.get(b.id) || []), ...(uncounted_entry == null ? [] : [uncounted_entry])];
      const mapped = _mappedSet(s.graph || {}, excluded);
      for (const pt of pts) {
        const ts = pt.completedAt || pt.lastActionAt || pt.startedAt || null;
        if (ts && (last_run_at === null || ts > last_run_at)) last_run_at = ts;
      }
      // Fallback for old playthroughs that predate completedAt/startedAt fields
      if (pts.length > 0 && last_run_at === null && ub_updated_at) {
        last_run_at = ub_updated_at * 1000; // SQLite epoch seconds → ms
      }
      visited = mapped.size;
    } catch {}
    const rating = ratings.get(b.id);
    const avgRating = rating?.avg_rating ?? null;
    const voteCount = rating?.vote_count || 0;
    return {
      ...b,
      pdf_path: hasPdfAccess ? b.pdf_path : null,
      pdf_size: hasPdfAccess ? _getPdfSize(b.pdf_path) : null,
      visited,
      last_run_at,
      userRating: user_rating ?? null,
      avgRating,
      voteCount,
      bgHidden: !!bg_hidden,
      bgPosY: bg_pos_y ?? 50,
      extra_anthology_ids: extraAnthologyIds[b.id] || [],
      extra_anthology_orders: extraAnthologyOrders[b.id] || {},
      // Combine book availability with the reading-access policy.
      hasLiveReading: canLiveRead && !!has_live_reading,
    };
  });
}

function getStashes(userId) {
  const stashes = db.prepare(`
    SELECT id, name, created_at
    FROM user_stashes
    WHERE user_id = ?
    ORDER BY created_at ASC, id ASC
  `).all(userId).map(s => ({ id: s.id, name: s.name, createdAt: (s.created_at || 0) * 1000, bookIds: [], seriesIds: [], excludedBookIds: [] }));
  if (!stashes.length) return [];
  const byId = new Map(stashes.map(s => [s.id, s]));
  db.prepare('SELECT stash_id, book_id FROM stash_books WHERE user_id = ? ORDER BY stash_id, book_id').all(userId)
    .forEach(row => { byId.get(row.stash_id)?.bookIds.push(row.book_id); });
  db.prepare('SELECT stash_id, series_id FROM stash_series WHERE user_id = ? ORDER BY stash_id, series_id').all(userId)
    .forEach(row => { byId.get(row.stash_id)?.seriesIds.push(row.series_id); });
  db.prepare('SELECT stash_id, book_id FROM stash_excluded_books WHERE user_id = ? ORDER BY stash_id, book_id').all(userId)
    .forEach(row => { byId.get(row.stash_id)?.excludedBookIds.push(row.book_id); });
  return stashes;
}

function createStash(userId, name, bookIds = [], seriesIds = [], excludedBookIds = []) {
  const trimmed = String(name || '').trim();
  const uniqBookIds = [...new Set((Array.isArray(bookIds) ? bookIds : []).map(Number).filter(Number.isInteger))];
  const uniqSeriesIds = [...new Set((Array.isArray(seriesIds) ? seriesIds : []).map(Number).filter(Number.isInteger))];
  const uniqExcludedBookIds = [...new Set((Array.isArray(excludedBookIds) ? excludedBookIds : []).map(Number).filter(Number.isInteger))];
  if (!trimmed) return { ok: false, error: 'name required' };

  const ownedBookIds = new Set(db.prepare('SELECT book_id FROM user_books WHERE user_id = ?').all(userId).map(r => r.book_id));
  const ownedSeriesIds = new Set(db.prepare('SELECT series_id FROM user_series WHERE user_id = ?').all(userId).map(r => r.series_id));
  if (uniqBookIds.some(id => !ownedBookIds.has(id))) return { ok: false, error: 'book not in library' };
  if (uniqSeriesIds.some(id => !ownedSeriesIds.has(id))) return { ok: false, error: 'series not in library' };
  if (uniqExcludedBookIds.some(id => !ownedBookIds.has(id))) return { ok: false, error: 'excluded book not in library' };

  const stashedBookIds = new Set(db.prepare('SELECT book_id FROM stash_books WHERE user_id = ?').all(userId).map(r => r.book_id));
  const stashedSeriesIds = new Set(db.prepare('SELECT series_id FROM stash_series WHERE user_id = ?').all(userId).map(r => r.series_id));
  if (uniqBookIds.some(id => stashedBookIds.has(id))) return { ok: false, error: 'book already in a stash' };
  if (uniqSeriesIds.some(id => stashedSeriesIds.has(id))) return { ok: false, error: 'series already in a stash' };

  const run = db.transaction(() => {
    const stashId = db.prepare('INSERT INTO user_stashes (user_id, name) VALUES (?, ?)').run(userId, trimmed).lastInsertRowid;
    const insBook = db.prepare('INSERT INTO stash_books (stash_id, user_id, book_id) VALUES (?, ?, ?)');
    const insSeries = db.prepare('INSERT INTO stash_series (stash_id, user_id, series_id) VALUES (?, ?, ?)');
    const insExcluded = db.prepare('INSERT INTO stash_excluded_books (stash_id, user_id, book_id) VALUES (?, ?, ?)');
    for (const bookId of uniqBookIds) insBook.run(stashId, userId, bookId);
    for (const seriesId of uniqSeriesIds) insSeries.run(stashId, userId, seriesId);
    for (const bookId of uniqExcludedBookIds) insExcluded.run(stashId, userId, bookId);
    return stashId;
  });

  return { ok: true, id: run() };
}

function updateStash(userId, stashId, name, bookIds = [], seriesIds = [], excludedBookIds = []) {
  const row = db.prepare('SELECT id FROM user_stashes WHERE id = ? AND user_id = ?').get(stashId, userId);
  if (!row) return { ok: false, error: 'not found' };
  const trimmed = String(name || '').trim();
  const uniqBookIds = [...new Set((Array.isArray(bookIds) ? bookIds : []).map(Number).filter(Number.isInteger))];
  const uniqSeriesIds = [...new Set((Array.isArray(seriesIds) ? seriesIds : []).map(Number).filter(Number.isInteger))];
  const uniqExcludedBookIds = [...new Set((Array.isArray(excludedBookIds) ? excludedBookIds : []).map(Number).filter(Number.isInteger))];
  if (!trimmed) return { ok: false, error: 'name required' };

  const ownedBookIds = new Set(db.prepare('SELECT book_id FROM user_books WHERE user_id = ?').all(userId).map(r => r.book_id));
  const ownedSeriesIds = new Set(db.prepare('SELECT series_id FROM user_series WHERE user_id = ?').all(userId).map(r => r.series_id));
  if (uniqBookIds.some(id => !ownedBookIds.has(id))) return { ok: false, error: 'book not in library' };
  if (uniqSeriesIds.some(id => !ownedSeriesIds.has(id))) return { ok: false, error: 'series not in library' };
  if (uniqExcludedBookIds.some(id => !ownedBookIds.has(id))) return { ok: false, error: 'excluded book not in library' };

  const otherStashedBookIds = new Set(db.prepare('SELECT book_id FROM stash_books WHERE user_id = ? AND stash_id != ?').all(userId, stashId).map(r => r.book_id));
  const otherStashedSeriesIds = new Set(db.prepare('SELECT series_id FROM stash_series WHERE user_id = ? AND stash_id != ?').all(userId, stashId).map(r => r.series_id));
  if (uniqBookIds.some(id => otherStashedBookIds.has(id))) return { ok: false, error: 'book already in another stash' };
  if (uniqSeriesIds.some(id => otherStashedSeriesIds.has(id))) return { ok: false, error: 'series already in another stash' };

  db.transaction(() => {
    db.prepare('UPDATE user_stashes SET name = ? WHERE id = ? AND user_id = ?').run(trimmed, stashId, userId);
    db.prepare('DELETE FROM stash_books WHERE stash_id = ? AND user_id = ?').run(stashId, userId);
    db.prepare('DELETE FROM stash_series WHERE stash_id = ? AND user_id = ?').run(stashId, userId);
    db.prepare('DELETE FROM stash_excluded_books WHERE stash_id = ? AND user_id = ?').run(stashId, userId);
    const insBook = db.prepare('INSERT INTO stash_books (stash_id, user_id, book_id) VALUES (?, ?, ?)');
    const insSeries = db.prepare('INSERT INTO stash_series (stash_id, user_id, series_id) VALUES (?, ?, ?)');
    const insExcluded = db.prepare('INSERT INTO stash_excluded_books (stash_id, user_id, book_id) VALUES (?, ?, ?)');
    for (const bookId of uniqBookIds) insBook.run(stashId, userId, bookId);
    for (const seriesId of uniqSeriesIds) insSeries.run(stashId, userId, seriesId);
    for (const bookId of uniqExcludedBookIds) insExcluded.run(stashId, userId, bookId);
  })();
  return { ok: true };
}

function deleteStash(userId, stashId) {
  const row = db.prepare('SELECT id FROM user_stashes WHERE id = ? AND user_id = ?').get(stashId, userId);
  if (!row) return false;
  db.prepare('DELETE FROM user_stashes WHERE id = ? AND user_id = ?').run(stashId, userId);
  return true;
}

function setBookBgPref(userId, bookId, hidden, posY) {
  const clamped = Math.max(0, Math.min(100, posY ?? 50));
  db.prepare('UPDATE user_books SET bg_hidden = ?, bg_pos_y = ? WHERE user_id = ? AND book_id = ?')
    .run(hidden ? 1 : 0, clamped, userId, bookId);
}

// Include cover/visibility/position metadata so watch matches the player's background.
function getBookBgPref(userId, bookId) {
  const row  = db.prepare('SELECT bg_hidden, bg_pos_y FROM user_books WHERE user_id = ? AND book_id = ?').get(userId, bookId);
  const book = db.prepare('SELECT cover_path FROM books WHERE id = ?').get(bookId);
  return {
    bgHidden: !!row?.bg_hidden,
    bgPosY:   row?.bg_pos_y ?? 50,
    coverUrl: book?.cover_path ? `/covers/${book.cover_path}` : null,
  };
}


function setBookPdf(bookId, pdfPath) {
  const book = db.prepare('SELECT pdf_path FROM books WHERE id = ?').get(bookId);
  if (!book) return;
  if (book.pdf_path) {
    try { require('fs').unlinkSync(require('path').join(__dirname, '..', '..', 'public', 'books', book.pdf_path)); } catch (_) {}
  }
  db.prepare('UPDATE books SET pdf_path = ? WHERE id = ?').run(pdfPath, bookId);
}



function removeBookCover(bookId) {
  const book = db.prepare('SELECT cover_path FROM books WHERE id = ?').get(bookId);
  if (!book?.cover_path) return;
  try { require('fs').unlinkSync(require('path').join(__dirname, '..', '..', 'public', 'covers', book.cover_path)); } catch (_) {}
  db.prepare("UPDATE books SET cover_path = NULL, updated_at = strftime('%s','now') WHERE id = ?").run(bookId);
}

function removeBookPdf(bookId) {
  const book = db.prepare('SELECT pdf_path FROM books WHERE id = ?').get(bookId);
  if (!book?.pdf_path) return;
  try { require('fs').unlinkSync(require('path').join(__dirname, '..', '..', 'public', 'books', book.pdf_path)); } catch (_) {}
  db.prepare('UPDATE books SET pdf_path = NULL WHERE id = ?').run(bookId);
}


function setBookCover(userId, bookId, coverPath, isAdmin = false) {
  const book = db.prepare('SELECT cover_path, created_by FROM books WHERE id = ?').get(bookId);
  if (!book) return;
  if (!isAdmin) {
    const ub = db.prepare('SELECT book_id FROM user_books WHERE book_id = ? AND user_id = ?').get(bookId, userId);
    if (!ub) return;
    if (book.created_by !== null && book.created_by !== userId) return;
  }
  // Delete old cover file if present
  if (book?.cover_path) {
    try { require('fs').unlinkSync(require('path').join(__dirname, '..', '..', 'public', 'covers', book.cover_path)); } catch (_) {}
  }
  db.prepare('UPDATE books SET cover_path = ?, updated_at = strftime(\'%s\',\'now\') WHERE id = ?').run(coverPath, bookId);
}

function getBookContainerFields(bookId) {
  return db.prepare('SELECT series_id, series_number, is_container, parent_book_id, book_order FROM books WHERE id = ?').get(bookId) ?? null;
}

// Authorize secondary membership edits like primary-parent edits: anthology creator or admin.
function addAnthologyMember(userId, anthologyId, bookId, bookOrder, isAdmin = false) {
  const anthology = db.prepare('SELECT id, created_by, is_container FROM books WHERE id = ?').get(anthologyId);
  if (!anthology || !anthology.is_container) return { error: 'not_an_anthology' };
  if (!isAdmin && anthology.created_by !== null && anthology.created_by !== userId) return { error: 'forbidden' };
  const book = db.prepare('SELECT id, is_container, parent_book_id, created_by FROM books WHERE id = ?').get(bookId);
  if (!book || book.is_container) return { error: 'invalid_book' };
  if (bookId === anthologyId) return { error: 'invalid_book' };
  if (book.parent_book_id === anthologyId) return { error: 'already_primary' };
  const isNew = !db.prepare('SELECT 1 FROM book_anthology_memberships WHERE book_id = ? AND anthology_id = ?').get(bookId, anthologyId);
  db.prepare(
    'INSERT OR REPLACE INTO book_anthology_memberships (book_id, anthology_id, book_order) VALUES (?, ?, ?)'
  ).run(bookId, anthologyId, bookOrder ?? null);
  return { ok: true, isNew, bookCreatedBy: book.created_by, bookOrderSet: bookOrder != null };
}

function removeAnthologyMember(userId, anthologyId, bookId, isAdmin = false) {
  const anthology = db.prepare('SELECT id, created_by, is_container FROM books WHERE id = ?').get(anthologyId);
  if (!anthology || !anthology.is_container) return { error: 'not_an_anthology' };
  if (!isAdmin && anthology.created_by !== null && anthology.created_by !== userId) return { error: 'forbidden' };
  db.prepare('DELETE FROM book_anthology_memberships WHERE book_id = ? AND anthology_id = ?').run(bookId, anthologyId);
  return { ok: true };
}

// Remove secondary memberships duplicating an authorized primary-parent change.
function _pruneRedundantAnthologyMembership(bookId, parentBookId) {
  if (!parentBookId) return;
  db.prepare('DELETE FROM book_anthology_memberships WHERE book_id = ? AND anthology_id = ?').run(bookId, parentBookId);
}

// A single anthology's secondary members only (not its parent_book_id
// children) - callers combine this with their own primary-children query.
function getAnthologyExtraMembers(anthologyId, publicOnly = false) {
  return db.prepare(
    `SELECT b.id, b.name, b.total_sections, b.max_section_number, b.has_battle_sim, b.has_live_reading, m.book_order FROM book_anthology_memberships m
     JOIN books b ON b.id = m.book_id
     WHERE m.anthology_id = ? AND (? = 0 OR b.is_public = 1)`
  ).all(anthologyId, publicOnly ? 1 : 0);
}

function getOrCreateSeries(name, userId, addToLibrary = false) {
  if (!name || !name.trim()) return null;
  const trimmed = name.trim();
  const folded = _foldForSearch(trimmed);
  const existing = getSeriesAutocomplete(userId)
    .find(row => _foldForSearch(row.name) === folded);
  if (existing) {
    if (userId && addToLibrary) db.prepare('INSERT OR IGNORE INTO user_series (user_id, series_id) VALUES (?, ?)').run(userId, existing.id);
    return existing.id;
  }
  const id = db.prepare('INSERT INTO series (name, created_by) VALUES (?, ?)').run(trimmed, userId).lastInsertRowid;
  if (userId) db.prepare('INSERT OR IGNORE INTO user_series (user_id, series_id) VALUES (?, ?)').run(userId, id);
  return id;
}

// Public series plus private series already belonging to this account.
function getSeriesAutocomplete(userId = null) {
  return db.prepare(`
    SELECT s.id, s.name, s.description, s.is_public, s.is_open_world,
           u.username AS created_by_username
    FROM series s LEFT JOIN users u ON u.id = s.created_by
    WHERE s.is_public = 1 OR s.created_by = ?
      OR EXISTS (SELECT 1 FROM user_series us WHERE us.series_id = s.id AND us.user_id = ?)
    ORDER BY CASE WHEN s.created_by = ? OR EXISTS (
      SELECT 1 FROM user_series us WHERE us.series_id = s.id AND us.user_id = ?
    ) THEN 0 ELSE 1 END, s.id
  `).all(userId, userId, userId, userId).map(row => ({ ...row, is_open_world: !!row.is_open_world }));
}

function getAllSeries(userId, seriesId = null) {
  if (userId) {
    const adaptedSeries = new Set(getPublicAdaptationSeriesIds(db));
    return db.prepare(`
      SELECT s.id, s.name, s.description, s.is_public, s.is_open_world, s.is_nsfw, us.rating AS userRating,
             CASE WHEN s.created_by = ? THEN 1 ELSE 0 END AS is_owner
      FROM series s
      JOIN user_series us ON us.series_id = s.id AND us.user_id = ?
      WHERE (? IS NULL OR s.id = ?)
    `).all(userId, userId, seriesId, seriesId)
      .map(r => ({ ...r, is_owner: !!r.is_owner, is_open_world: !!r.is_open_world, is_adaptation: adaptedSeries.has(r.id) }))
      .sort(_naturalCompareByName);
  }
  return db.prepare(`
    SELECT s.id, s.name, s.description, s.is_public, s.is_open_world, u.username AS created_by_username
    FROM series s LEFT JOIN users u ON u.id = s.created_by
    WHERE (? IS NULL OR s.id = ?)
  `).all(seriesId, seriesId).sort(_naturalCompareByName).map(r => ({ ...r, is_open_world: !!r.is_open_world }));
}

function getBookEnemies(bookId) {
  return require('./enemy-rosters').getBookEnemyRows(db, bookId);
}

function addSeriesToLibrary(userId, seriesId) {
  db.prepare('INSERT OR IGNORE INTO user_series (user_id, series_id) VALUES (?, ?)').run(userId, seriesId);
}

function getSeriesById(id) {
  const r = db.prepare('SELECT id, name, description, is_public, is_open_world, created_by FROM series WHERE id = ?').get(id) ?? null;
  if (r) r.is_open_world = !!r.is_open_world;
  return r;
}

function updateSeries(id, name, description, isPublic, isOpenWorld = null) {
  if (!name?.trim()) return false;
  const old = db.prepare('SELECT is_public, published_at FROM series WHERE id = ?').get(id);
  if (!old) return false;
  const firstPublish = old.is_public !== 1 && !!isPublic && old.published_at == null;
  const owVal = isOpenWorld !== null ? (isOpenWorld ? 1 : 0) : undefined;
  if (owVal !== undefined) {
    db.prepare(`
      UPDATE series
      SET name = ?, description = ?, is_public = ?, is_open_world = ?,
          published_at = CASE WHEN ? THEN strftime('%s','now') ELSE published_at END
      WHERE id = ?
    `).run(name.trim(), description?.trim() || null, isPublic ? 1 : 0, owVal, firstPublish ? 1 : 0, id);
  } else {
    db.prepare(`
      UPDATE series
      SET name = ?, description = ?, is_public = ?,
          published_at = CASE WHEN ? THEN strftime('%s','now') ELSE published_at END
      WHERE id = ?
    `).run(name.trim(), description?.trim() || null, isPublic ? 1 : 0, firstPublish ? 1 : 0, id);
  }
  if (isPublic && !old.is_public) {
    const member=db.prepare(`SELECT b.id FROM books b LEFT JOIN books p ON p.id=b.parent_book_id
      WHERE b.is_container=0 AND (b.series_id=? OR (b.series_id IS NULL AND p.series_id=?)) LIMIT 1`).get(id,id);
    if (member) for (const reward of require('./completion-reward-conversion').backfillCompletionGemsForBook(db,member.id,true)) {
      reportGemReward(reward.userId,reward);
    }
  }
  return true;
}

function getSeriesCharacter(userId, seriesId) {
  const row = db.prepare('SELECT char_data FROM series_characters WHERE user_id = ? AND series_id = ?').get(userId, seriesId);
  try { return JSON.parse(row?.char_data || '{"fields":[]}'); } catch { return { fields: [] }; }
}

function saveSeriesCharacter(userId, seriesId, charData) {
  db.prepare(`
    INSERT INTO series_characters (user_id, series_id, char_data, updated_at)
    VALUES (?, ?, ?, strftime('%s','now'))
    ON CONFLICT(user_id, series_id) DO UPDATE SET char_data = excluded.char_data, updated_at = excluded.updated_at
  `).run(userId, seriesId, JSON.stringify(charData));
}

function getSeriesRuns(userId, seriesId) {
  const rows = db.prepare('SELECT run_index, char_data, started_at, last_book_id, last_section, completed, result, is_public FROM series_runs WHERE user_id = ? AND series_id = ? ORDER BY run_index ASC').all(userId, seriesId);
  return rows.map(r => ({
    run_index:    r.run_index,
    char_data:    (() => { try { return JSON.parse(r.char_data || '{"fields":[]}'); } catch { return { fields: [] }; } })(),
    started_at:   r.started_at,
    last_book_id: r.last_book_id || null,
    last_section: r.last_section || null,
    completed:    !!r.completed,
    result:       r.result || null,
    is_public:    !!r.is_public,
  }));
}

function updateSeriesRunPosition(userId, seriesId, runIndex, bookId, section) {
  db.prepare(`UPDATE series_runs SET last_book_id = ?, last_section = ? WHERE user_id = ? AND series_id = ? AND run_index = ?`)
    .run(bookId, String(section), userId, seriesId, runIndex);
}

function completeSeriesRun(userId, seriesId, runIndex, result) {
  db.prepare(`UPDATE series_runs SET completed = 1, result = ?, last_book_id = NULL, last_section = NULL, completed_at = strftime('%s','now') WHERE user_id = ? AND series_id = ? AND run_index = ?`)
    .run(result, userId, seriesId, runIndex);
}

function correctSeriesRunEnding(userId, seriesId, runIndex, previous, run, bookId) {
  const reopened = !run.completed;
  db.prepare(`UPDATE series_runs SET completed = ?, result = ?, last_book_id = ?, last_section = ?,
      completed_at = CASE WHEN ? THEN NULL ELSE completed_at END
    WHERE user_id = ? AND series_id = ? AND run_index = ? AND completed = 1 AND result = ?
      AND ABS(completed_at - ?) <= 1`)
    .run(run.completed ? 1 : 0, run.result, reopened ? bookId : null,
      reopened ? String(run.path.at(-1)) : null, reopened ? 1 : 0,
      userId, seriesId, runIndex, previous.result, Math.floor(previous.completedAt / 1000));
}

function updateSeriesRunPublic(userId, seriesId, runIndex, isPublic) {
  db.prepare(`UPDATE series_runs SET is_public = ? WHERE user_id = ? AND series_id = ? AND run_index = ?`)
    .run(isPublic ? 1 : 0, userId, seriesId, runIndex);
  if (isPublic) {
    const run = db.prepare('SELECT started_at FROM series_runs WHERE user_id=? AND series_id=? AND run_index=?')
      .get(userId,seriesId,runIndex);
    if (run) reportGemReward(userId, require('./shared-run-gems').awardSharedRun(db,userId,`series:${seriesId}:${run.started_at*1000}`));
  }
}

// When a series is first marked open world, migrate all existing standalone runs
// in its books to preSeriesRuns so they don't get misidentified as series runs.
function migratePreSeriesRuns(seriesId) {
  const minRow = db.prepare(
    'SELECT MIN(started_at) AS min FROM series_runs WHERE series_id = ?'
  ).get(seriesId);
  const minTs = minRow?.min ? minRow.min * 1000 : 0; // 0 = everything is pre-series

  const rows = db.prepare(`
    SELECT ub.user_id, ub.book_id, ub.state_data
    FROM user_books ub JOIN books b ON b.id = ub.book_id
    WHERE b.series_id = ?
  `).all(seriesId);

  const upd = db.prepare('UPDATE user_books SET state_data = ? WHERE user_id = ? AND book_id = ?');
  const migrate = db.transaction(() => {
    for (const row of rows) {
      let s;
      try { s = JSON.parse(row.state_data); } catch { continue; }
      if (s.preSeriesRuns !== undefined) continue; // already migrated
      const pts = s.playthroughs || [];
      const toMigrate = pts.filter(p =>
        p.startedAt && (minTs === 0 || p.startedAt < minTs) &&
        (p.path?.length > 0 || p.completed)
      );
      s.preSeriesRuns = toMigrate;
      if (toMigrate.length > 0) {
        // Adjust activePtIndex after migration so it cannot refer to a different run.
        const toMigrateSet = new Set(toMigrate);
        const activePt = typeof s.activePtIndex === 'number' ? pts[s.activePtIndex] : null;
        s.playthroughs = pts.filter(p => !toMigrateSet.has(p));
        if (activePt && toMigrateSet.has(activePt)) {
          s.activePtIndex = null;
        } else if (activePt) {
          s.activePtIndex = s.playthroughs.indexOf(activePt);
        }
      }
      upd.run(JSON.stringify(s), row.user_id, row.book_id);
    }
  });
  migrate();
}

// When disabling open world, restore earlier runs, remove untouched placeholders, and reset the active index.
// Retain series_runs history for re-enabling.
function reverseSeriesOpenWorld(seriesId) {
  const rows = db.prepare(`
    SELECT ub.user_id, ub.book_id, ub.state_data
    FROM user_books ub JOIN books b ON b.id = ub.book_id
    WHERE b.series_id = ?
  `).all(seriesId);

  const upd = db.prepare('UPDATE user_books SET state_data = ? WHERE user_id = ? AND book_id = ?');
  db.transaction(() => {
    for (const row of rows) {
      let s;
      try { s = JSON.parse(row.state_data); } catch { continue; }
      const realRuns = (s.playthroughs || []).filter(
        p => p.startedAt !== null || (p.path?.length > 0) || p.completed
      );
      const preRuns = s.preSeriesRuns || [];
      s.playthroughs = [...preRuns, ...realRuns];
      s.activePtIndex = null;
      delete s.preSeriesRuns;
      upd.run(JSON.stringify(s), row.user_id, row.book_id);
    }
  })();
}

function createSeriesRun(userId, seriesId) {
  const next = (db.prepare('SELECT COALESCE(MAX(run_index) + 1, 0) AS n FROM series_runs WHERE user_id = ? AND series_id = ?').get(userId, seriesId).n);
  db.prepare('INSERT INTO series_runs (user_id, series_id, run_index) VALUES (?, ?, ?)').run(userId, seriesId, next);
  return next;
}

function getActiveSeriesRunsForUser(userId) {
  // Return active series runs with a current book for library activity badges.
  const runs = db.prepare(`
    SELECT sr.series_id, sr.run_index, sr.last_book_id, sr.last_section, s.name AS series_name
    FROM series_runs sr
    JOIN series s ON s.id = sr.series_id
    JOIN user_series us ON us.series_id = sr.series_id AND us.user_id = sr.user_id
    WHERE sr.user_id = ?
      AND sr.completed = 0
      AND sr.last_book_id IS NOT NULL
      AND s.is_open_world = 1
  `).all(userId);
  if (!runs.length) return runs;
  // Parse each parked book once, even when it holds several series runs.
  const ids = [...new Set(runs.map(run => run.last_book_id))];
  const states = new Map(db.prepare(`SELECT book_id, state_data FROM user_books
    WHERE user_id = ? AND book_id IN (${ids.map(() => '?').join(',')})`).all(userId, ...ids)
    .map(row => {
      let state = {};
      try { state = JSON.parse(row.state_data || '{}') || {}; } catch {}
      return [row.book_id, state];
    }));
  const current = run => states.get(run.last_book_id)?.activePtIndex === run.run_index ? 1 : 0;
  const recent = run => {
    const pt = states.get(run.last_book_id)?.playthroughs?.[run.run_index];
    return Number(pt?.lastActionAt || pt?.startedAt) || 0;
  };
  return runs.sort((a, b) => current(b) - current(a) || recent(b) - recent(a) || b.run_index - a.run_index);
}

function deleteSeriesRun(userId, seriesId, runIndex) {
  db.transaction(() => {
    db.prepare('DELETE FROM series_runs WHERE user_id = ? AND series_id = ? AND run_index = ?').run(userId, seriesId, runIndex);
    db.prepare('UPDATE series_runs SET run_index = run_index - 1 WHERE user_id = ? AND series_id = ? AND run_index > ?').run(userId, seriesId, runIndex);
  })();
}

function patchSeriesRunDeletion(userId, seriesId, runIndex) {
  const bookIds = db.prepare('SELECT id FROM books WHERE series_id = ?').all(seriesId).map(r => r.id);
  for (const bookId of bookIds) {
    const row = db.prepare('SELECT state_data FROM user_books WHERE user_id = ? AND book_id = ?').get(userId, bookId);
    if (!row?.state_data) continue;
    let stateObj;
    try { stateObj = JSON.parse(row.state_data); } catch (e) {
      // Log failed run-state renumbering rather than silently retaining mismatched series indices.
      console.warn(`[series-run-delete] user ${userId} series ${seriesId} book ${bookId}: unparseable state_data, run-index patch skipped:`, e.message);
      continue;
    }
    if (!Array.isArray(stateObj.playthroughs) || stateObj.playthroughs.length <= runIndex) continue;
    stateObj.playthroughs.splice(runIndex, 1);
    if (stateObj.activePtIndex === runIndex) {
      stateObj.activePtIndex = null;
    } else if (typeof stateObj.activePtIndex === 'number' && stateObj.activePtIndex > runIndex) {
      stateObj.activePtIndex -= 1;
    }
    db.prepare('UPDATE user_books SET state_data = ?, updated_at = strftime(\'%s\',\'now\') WHERE user_id = ? AND book_id = ?')
      .run(JSON.stringify(stateObj), userId, bookId);
  }
}

function resetSeriesForUser(userId, seriesId) {
  const bookIds = db.prepare('SELECT id FROM books WHERE series_id = ?').all(seriesId).map(r => r.id);
  db.transaction(() => {
    db.prepare('DELETE FROM series_runs WHERE user_id = ? AND series_id = ?').run(userId, seriesId);
    for (const bookId of bookIds) resetBookProgress(userId, bookId);
    // A whole-series reset may clear series-scoped rewards; a single-book reset must leave them intact.
    const placeholders = RESETTABLE_PROGRESS_EVENTS.map(() => '?').join(',');
    db.prepare(`
      DELETE FROM xp_events
      WHERE user_id = ?
        AND event IN (${placeholders})
        AND ref LIKE ?
    `).run(userId, ...RESETTABLE_PROGRESS_EVENTS, `series:${seriesId}:%`);
  })();
  return bookIds;
}

function updateSeriesRun(userId, seriesId, runIndex, charData) {
  db.prepare(`
    INSERT INTO series_runs (user_id, series_id, run_index, char_data)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, series_id, run_index) DO UPDATE SET char_data = excluded.char_data
  `).run(userId, seriesId, runIndex, JSON.stringify(charData));
}

function deleteSeries(seriesId) {
  // Full admin-level delete - orphan books, remove all user_series, delete row
  db.prepare('UPDATE books SET series_id = NULL, series_number = NULL WHERE series_id = ?').run(seriesId);
  db.prepare('DELETE FROM user_series WHERE series_id = ?').run(seriesId);
  db.prepare('DELETE FROM series WHERE id = ?').run(seriesId);
}

function deleteSeriesRow(seriesId) {
  db.prepare('DELETE FROM series WHERE id = ?').run(seriesId);
}

function countSeriesOtherUsers(seriesId, excludeUserId) {
  return db.prepare('SELECT COUNT(*) AS n FROM user_series WHERE series_id = ? AND user_id != ?').get(seriesId, excludeUserId).n;
}

function countBooksInSeries(seriesId) {
  return db.prepare('SELECT COUNT(*) AS n FROM books WHERE series_id = ?').get(seriesId).n;
}

function getNextSeriesUser(seriesId) {
  return db.prepare('SELECT user_id FROM user_series WHERE series_id = ? ORDER BY added_at ASC LIMIT 1').get(seriesId) ?? null;
}

function transferSeriesOwnership(seriesId, newOwnerId) {
  db.prepare('UPDATE series SET created_by = ? WHERE id = ?').run(newOwnerId, seriesId);
}

function removeSeriesEntryOnly(userId, seriesId) {
  // Remove just the user_series row - books stay in library as standalones
  db.transaction(() => {
    db.prepare('DELETE FROM user_series WHERE user_id = ? AND series_id = ?').run(userId, seriesId);
    db.prepare('DELETE FROM stash_series WHERE user_id = ? AND series_id = ?').run(userId, seriesId);
  })();
}

function removeSeriesFromLibrary(userId, seriesId, { onPartyChanged } = {}) {
  const deletedBooks = [];
  const changedParties = new Set();
  // Remove user_series row and remove series books from the user's library,
  // but preserve anthology children when their anthology parent remains in the library.
  db.transaction(() => {
    removeSeriesEntryOnly(userId, seriesId);

    const candidates = db.prepare(`
      SELECT b.id, b.parent_book_id
      FROM books b
      WHERE b.series_id = ?
         OR EXISTS (SELECT 1 FROM books p WHERE p.id = b.parent_book_id AND p.series_id = ?)
    `).all(seriesId, seriesId);

    const parentStillOwnedStmt = db.prepare(`
      SELECT 1
      FROM user_books ub
      JOIN books p ON p.id = ub.book_id
      WHERE ub.user_id = ?
        AND ub.book_id = ?
        AND (p.series_id IS NULL OR p.series_id != ?)
      LIMIT 1
    `);
    const extraParentStmt = db.prepare(`
      SELECT 1 FROM book_anthology_memberships m
      JOIN user_books ub ON ub.book_id = m.anthology_id AND ub.user_id = ?
      JOIN books p ON p.id = m.anthology_id
      WHERE m.book_id = ? AND (p.series_id IS NULL OR p.series_id != ?)
      LIMIT 1
    `);

    for (const row of candidates) {
      if (row.parent_book_id) {
        const parentStillOwned = parentStillOwnedStmt.get(userId, row.parent_book_id, seriesId);
        if (parentStillOwned) continue;
      }
      const extraParent = extraParentStmt.get(userId, row.id, seriesId);
      if (extraParent) continue;
      if (_removeBookLibraryEntry(userId, row.id, changedParties)) {
        const deleted = _pruneUntrackedBook(row.id, userId);
        if (deleted) deletedBooks.push(deleted);
      }
    }
  })();
  for (const partyId of changedParties) onPartyChanged?.(partyId);
  for (const book of deletedBooks) _removeUnreferencedBookFiles(book);
}

function createSeries(name, description, userId, isPublic = false, isNsfw = false) {
  const trimmed = (name || '').trim();
  if (!trimmed) return null;
  const folded = _foldForSearch(trimmed);
  const existing = getSeriesAutocomplete(userId).find(row => _foldForSearch(row.name) === folded);
  if (existing) {
    if (description?.trim()) {
      db.prepare('UPDATE series SET description = ? WHERE id = ? AND created_by = ? AND (description IS NULL OR description = \'\')').run(description.trim(), existing.id, userId);
    }
    if (userId) db.prepare('INSERT OR IGNORE INTO user_series (user_id, series_id) VALUES (?, ?)').run(userId, existing.id);
    return { id: existing.id, name: existing.name, existed: true, createdByUsername: existing.created_by_username || null };
  }
  const id = db.prepare(`
    INSERT INTO series (name, description, created_by, is_public, published_at, is_nsfw)
    VALUES (?, ?, ?, ?, CASE WHEN ? THEN strftime('%s','now') ELSE NULL END, ?)
  `).run(trimmed, description?.trim() || null, userId, isPublic ? 1 : 0, isPublic ? 1 : 0, isNsfw ? 1 : 0).lastInsertRowid;
  if (userId) db.prepare('INSERT OR IGNORE INTO user_series (user_id, series_id) VALUES (?, ?)').run(userId, id);
  return { id, name: trimmed, existed: false };
}

function getPublicSeriesInfo(seriesId, hasPdfAccess = false, userId = null) {
  const series = db.prepare('SELECT id, name, description, is_public, is_open_world, created_by FROM series WHERE id = ? AND is_public = 1').get(seriesId);
  if (!series) return null;
  // A child can belong to a different series from its anthology. Show it
  // directly unless its public parent already represents it in this series.
  const books = db.prepare(
    `SELECT b.id, b.name, b.total_sections, b.max_section_number, b.cover_path, b.is_container, b.series_number,
            b.isbn, b.issn, b.pages, b.authors, b.has_battle_sim, b.has_live_reading, b.pdf_path,
            (SELECT COUNT(*) FROM books c WHERE c.parent_book_id = b.id AND c.is_public = 1) AS child_count,
            (SELECT MAX(c.has_battle_sim) FROM books c WHERE c.parent_book_id = b.id AND c.is_public = 1) AS child_has_battle_sim
     FROM books b
     WHERE b.series_id = ?
       AND NOT EXISTS (
         SELECT 1 FROM books p WHERE p.id = b.parent_book_id
           AND p.series_id = b.series_id AND p.is_public = 1
       )
       AND b.is_public = 1
     ORDER BY CASE WHEN b.series_number IS NULL OR b.series_number = '' THEN 1 ELSE 0 END,
              CAST(b.series_number AS REAL),
              b.series_number`
  ).all(seriesId);
  const childrenStmt = db.prepare(
    `SELECT b.id, b.name, b.total_sections, b.max_section_number, b.cover_path, b.isbn, b.issn, b.pages,
            b.authors, b.has_battle_sim, b.has_live_reading, b.pdf_path,
            CASE WHEN b.parent_book_id = @parent THEN b.book_order ELSE m.book_order END AS story_order
     FROM books b
     LEFT JOIN book_anthology_memberships m ON m.book_id = b.id AND m.anthology_id = @parent
     WHERE (b.parent_book_id = @parent OR m.book_id IS NOT NULL) AND b.is_public = 1
     ORDER BY COALESCE(story_order, b.id), b.id`
  );
  books.sort((a, b) => {
    const aStr = a.series_number == null ? '' : String(a.series_number).trim();
    const bStr = b.series_number == null ? '' : String(b.series_number).trim();
    // Natural-compare the raw value so numbered-with-suffix orders correctly (2 < 2a < 3 < 3i, 2 < 10).
    const aValid = aStr !== '' && Number.isFinite(parseFloat(aStr));
    const bValid = bStr !== '' && Number.isFinite(parseFloat(bStr));
    if (aValid && bValid) return _naturalCompare(aStr, bStr) || _naturalCompare(a.name, b.name);
    if (aValid !== bValid) return aValid ? -1 : 1;
    return _naturalCompare(a.name, b.name);
  });
  const agg = _getAggregateSeriesRating(series.id);
  return {
    id:          series.id,
    name:        series.name,
    description: series.description || null,
    isPublic:    series.is_public === 1,
    isOwner:     !!userId && series.created_by === userId,
    isOpenWorld: !!series.is_open_world,
    is_adaptation: getPublicAdaptationSeriesIds(db).includes(series.id),
    avgRating:   agg.avgRating,
    voteCount:   agg.voteCount,
    books: books.map(b => {
      const isContainer = b.is_container === 1;
      const children = isContainer
        ? childrenStmt.all({ parent: b.id }).map(c => ({
            id:            c.id,
            name:          c.name,
            bookOrder:     c.story_order,
            totalSections: c.total_sections,
            maxSectionNumber: c.max_section_number,
            coverUrl:      c.cover_path ? `/covers/${c.cover_path}` : null,
            isbn:          c.isbn || null,
            issn:          c.issn || null,
            pages:         c.pages || null,
            authors:       c.authors || null,
            hasBattleSim:  !!c.has_battle_sim,
            hasLiveReading: !!c.has_live_reading,
            pdfPath:       hasPdfAccess ? (c.pdf_path || null) : null,
          }))
        : [];
      return {
        id:            b.id,
        name:          b.name,
        totalSections: b.total_sections,
        maxSectionNumber: b.max_section_number,
        coverUrl:      b.cover_path ? `/covers/${b.cover_path}` : null,
        isContainer,
        seriesNumber:  b.series_number || null,
        childCount:    children.length,
        isbn:          b.isbn || null,
        issn:          b.issn || null,
        pages:         b.pages || null,
        authors:       b.authors || null,
        hasBattleSim:  !!b.has_battle_sim || children.some(c => c.hasBattleSim),
        hasLiveReading: !!b.has_live_reading || children.some(c => c.hasLiveReading),
        pdfPath:       hasPdfAccess ? (b.pdf_path || null) : null,
        children,
      };
    }),
  };
}

function normalizeAuthors(raw) {
  if (!raw) return null;
  const parts = raw.replace(/,\s*(Jr\.?|Sr\.?|II|III|IV)(?=\s*(?:,|$))/gi, ' $1')
    .split(/\s*,\s*/).map(a => a.trim()).filter(Boolean);
  if (!parts.length) return null;
  parts.sort((a, b) => a.localeCompare(b));
  return parts.join(', ');
}

function normalizeSeriesNumber(value) {
  return String(value ?? '').trim().replace(/^(\d+)\.0+$/, '$1') || null;
}

function createBook(userId, name, totalSections, isbn, issn, asin, pages, authors, description, seriesId, seriesNumber, isContainer, parentBookId, bookOrder, isPublic = false, maxSectionNumber = null, isNsfw = false, language = null) {
  maxSectionNumber = isContainer ? null : (maxSectionNumber ?? totalSections);
  const savedSeriesNumber = normalizeSeriesNumber(seriesNumber);
  const initialState = JSON.stringify({
    bookName: name,
    totalSections,
    maxSectionNumber,
    graph: {},
    playthroughs: [],
    activePtIndex: null,
    positions: {},
  });
  const bookResult = db.prepare(
    `INSERT INTO books (
      name, total_sections, max_section_number, isbn, issn, asin, pages, authors, description, created_by,
      series_id, series_number, is_container, parent_book_id, book_order, is_public, published_at, is_nsfw, language
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? THEN strftime('%s','now') ELSE NULL END, ?, ?)`
  ).run(name, totalSections, maxSectionNumber, isbn || null, issn || null, asin || null, pages || null, normalizeAuthors(authors), description || null, userId, seriesId || null, savedSeriesNumber, isContainer ? 1 : 0, parentBookId || null, bookOrder ?? null, isPublic ? 1 : 0, isPublic ? 1 : 0, isNsfw ? 1 : 0, language);
  const bookId = bookResult.lastInsertRowid;
  db.prepare(
    'INSERT INTO user_books (user_id, book_id, state_data) VALUES (?, ?, ?)'
  ).run(userId, bookId, initialState);
  if (seriesId && savedSeriesNumber) awardXp(userId, 'add_series_number', bookId);
  return {
    id: bookId,
    name,
    total_sections: totalSections,
    max_section_number: maxSectionNumber,
    isbn: isbn || null,
    issn: issn || null,
    asin: asin || null,
    pages: pages || null,
    authors: authors || null,
    description: description || null,
    language,
    is_public: isPublic ? 1 : 0,
  };
}

function getBookState(userId, bookId) {
  const ub = db.prepare(
    'SELECT state_data FROM user_books WHERE book_id = ? AND user_id = ?'
  ).get(bookId, userId);
  if (!ub) return null;
  let s;
  try { s = JSON.parse(ub.state_data); } catch { s = {}; }
  restoreCompletedEndingMappings(s);
  // Always use the authoritative values from the books table so that a stale
  // saveState() call cannot overwrite a newer updateBook() result.
  const book = _getBookStateMetadata(bookId);
  if (book) _applyBookStateMetadata(s, bookId, book);
  return s;
}

function _getBookStateMetadata(bookId) {
  return db.prepare(`SELECT b.name, b.total_sections, b.max_section_number,
    CASE WHEN e.counts_as_section = 0 THEN e.section_id END AS uncounted_entry,
    COALESCE(e.start_section_id, e.section_id) AS reading_start_section,
    EXISTS (SELECT 1 FROM book_sections WHERE book_id = b.id AND section_id = '1') AS has_section_one
    FROM books b LEFT JOIN book_reading_entries e ON e.book_id = b.id WHERE b.id = ?`).get(bookId);
}

function _applyBookStateMetadata(state, bookId, book) {
  state.bookName = book.name || '';
  state.totalSections = book.total_sections || 0;
  state.maxSectionNumber = book.max_section_number ?? book.total_sections;
  state.uncountedSections = uncountedReadingSections(db, bookId, book.uncounted_entry);
  const start = book.reading_start_section;
  state.readingStartSection = start == null ? null : /^\d+$/.test(start) ? Number(start) : start;
  if (state.readingStartSection != null && (state.startSection == null || String(state.startSection) === '1')) {
    state.startSection = state.readingStartSection;
  }

  // Recover runs stranded on the pre-fix default. Leave actual section 1
  // mappings, deliberate alternate starts and progressed runs intact.
  if (state.readingStartSection == null || state.startSection !== state.readingStartSection
      || state.startSection === 1 || book.has_section_one) return;
  const graph = state.graph || {};
  const node = graph[1];
  if (node?.choices?.length || Object.keys(node || {}).some(key => key !== 'choices' && key !== 'discovered')
      || Object.values(graph).some(section => section?.choices?.some(choice => String(choice) === '1'))) return;
  const runs = state.playthroughs || [];
  const run = runs[state.activePtIndex];
  if (run && !run.completed && !run.portalEntry && run.path?.length === 1 && String(run.path[0]) === '1'
      && !run.mVisited?.some(section => String(section) !== '1')) {
    run.path[0] = state.readingStartSection;
    if (Array.isArray(run.mVisited)) run.mVisited = [state.readingStartSection];
  }
  if (!runs.some(run => run?.path?.some(section => String(section) === '1') || run?.mVisited?.some(section => String(section) === '1'))) {
    if (state.graph) delete state.graph[1];
    if (state.positions) delete state.positions[1];
  }
}

// Portal-paused books retain activePtIndex; follow the latest unfinished run instead.
function getActiveBookInSeries(userId, seriesId) {
  const rows = db.prepare(
    `SELECT ub.book_id, ub.state_data FROM user_books ub
     JOIN books b ON b.id = ub.book_id
     WHERE ub.user_id = ? AND b.series_id = ?`
  ).all(userId, seriesId);
  let activeBookId = null;
  let latestAction = -Infinity;
  for (const row of rows) {
    let s;
    try { s = JSON.parse(row.state_data); } catch { continue; }
    const pt = s.activePtIndex != null ? s.playthroughs?.[s.activePtIndex] : null;
    if (!pt || pt.completed || pt.result === 'portal') continue;
    const actionAt = Number(pt.lastActionAt || pt.startedAt) || 0;
    if (actionAt > latestAction) {
      activeBookId = row.book_id;
      latestAction = actionAt;
    }
  }
  return activeBookId;
}

function getBookById(bookId) {
  const book = db.prepare(`
    SELECT id, name, total_sections, max_section_number, created_by, is_public, is_container, parent_book_id, cover_path, pdf_path, language
    FROM books
    WHERE id = ?
  `).get(bookId) ?? null;
  if (!book) return null;
  return { ...book, pdf_size: _getPdfSize(book.pdf_path) };
}

// Impersonated saves preserve data but not activity timestamps.
function saveBookState(userId, bookId, stateObj, { skipTimestamp = false } = {}) {
  restoreCompletedEndingMappings(stateObj);
  // Deduplicate each playthrough's path (preserve first visit order) to guard
  // against unbounded growth if the user cycles through sections repeatedly.
  for (const pt of (stateObj.playthroughs || [])) {
    if (Array.isArray(pt.path) && pt.path.length > 500) {
      const seen = new Set();
      pt.path = pt.path.filter(s => { if (seen.has(s)) return false; seen.add(s); return true; });
    }
  }
  const json = JSON.stringify(stateObj);
  const ubResult = db.prepare(`
    UPDATE user_books SET state_data = ?${skipTimestamp ? '' : ", updated_at = strftime('%s','now')"}
    WHERE book_id = ? AND user_id = ?
  `).run(json, bookId, userId);
  return ubResult.changes > 0;
}

// Share progress-event definitions between book and series resets.
const RESETTABLE_PROGRESS_EVENTS = [
  'discover_node',
  'visit_node',
  'discover_all',
  'visit_all',
  'add_note',
  'set_priority',
  'mark_battle',
  'set_color',
  'set_shape',
  'death_run',
  'battle_run',
  'win_run',
  'share_run',
  'charsheet_saved',
  'charsheet_run',
  'run_depth',
  'add_charsheet_field',
  'inventory_started',
  'add_item',
  'equipment_started',
  'equip_item',
];

function resetBookProgress(userId, bookId) {
  const book = _getBookStateMetadata(bookId);
  if (!book) return null;

  const stateObj = {
    graph: {},
    playthroughs: [],
    activePtIndex: null,
    positions: {},
    charSheetTemplate: null,
    alphanumericSections: false,
  };
  _applyBookStateMetadata(stateObj, bookId, book);

  const tx = db.transaction(() => {
    const saved = saveBookState(userId, bookId, stateObj);
    if (!saved) return false;
    const placeholders = RESETTABLE_PROGRESS_EVENTS.map(() => '?').join(',');
    db.prepare(`
      DELETE FROM xp_events
      WHERE user_id = ?
        AND event IN (${placeholders})
        AND (ref = ? OR ref LIKE ?)
    `).run(userId, ...RESETTABLE_PROGRESS_EVENTS, bookId, `${bookId}:%`);
    return true;
  });

  return tx() ? stateObj : null;
}

function updateBook(userId, bookId, name, totalSections, isbn, issn, asin, pages, authors, description, discoverableSections, isPublic, isAdmin = false, seriesId, seriesNumber, isContainer, parentBookId, bookOrder, maxSectionNumber, language) {
  // Verify user tracks this book (or is admin)
  let ub = db.prepare('SELECT state_data FROM user_books WHERE book_id = ? AND user_id = ?').get(bookId, userId);
  if (!ub && isAdmin) {
    // Admin may not track the book - use the first available user_books row for state sync
    ub = db.prepare('SELECT state_data FROM user_books WHERE book_id = ? LIMIT 1').get(bookId);
  }
  if (!ub && isAdmin) ub = { state_data: '{}' };
  if (!ub) return false;
  // Only creator can edit book metadata, unless admin
  const bookMeta = db.prepare('SELECT created_by, max_section_number FROM books WHERE id = ?').get(bookId);
  if (!isAdmin && bookMeta?.created_by !== null && bookMeta?.created_by !== userId) return false;
  let stateObj = {};
  try { stateObj = JSON.parse(ub.state_data); } catch {}
  stateObj.bookName      = name;
  stateObj.totalSections = totalSections;
  maxSectionNumber = isContainer ? null : (maxSectionNumber === undefined ? (bookMeta.max_section_number ?? totalSections) : (maxSectionNumber ?? totalSections));
  stateObj.maxSectionNumber = maxSectionNumber;

  // Capture old discoverable_sections before overwriting
  const oldBook = db.prepare('SELECT discoverable_sections, is_public, published_at FROM books WHERE id = ?').get(bookId);
  const oldDs   = oldBook?.discoverable_sections ?? null;
  const firstPublish = oldBook?.is_public !== 1 && !!isPublic && oldBook?.published_at == null;

  db.prepare(`
    UPDATE books
    SET name = ?, total_sections = ?, max_section_number = ?, isbn = ?, issn = ?, asin = ?, pages = ?, authors = ?,
        description = ?, discoverable_sections = ?, is_public = ?,
        published_at = CASE WHEN ? THEN strftime('%s','now') ELSE published_at END,
        series_id = ?, series_number = ?, is_container = ?, parent_book_id = ?, book_order = ?,
        language = CASE WHEN ? THEN ? ELSE language END,
        updated_at = strftime('%s','now')
    WHERE id = ?
  `).run(name, totalSections, maxSectionNumber, isbn || null, issn || null, asin || null, pages || null,
         normalizeAuthors(authors), description || null, discoverableSections ?? null, isPublic ? 1 : 0, firstPublish ? 1 : 0,
         seriesId ?? null, normalizeSeriesNumber(seriesNumber), isContainer ? 1 : 0, parentBookId ?? null, bookOrder ?? null,
         language !== undefined ? 1 : 0, language ?? null, bookId);
  db.prepare(`
    UPDATE user_books SET state_data = ?, updated_at = strftime('%s','now')
    WHERE book_id = ? AND user_id = ?
  `).run(JSON.stringify(stateObj), bookId, userId);

  // Retroactive XP: fire discover_all / visit_all for every user of this book
  // if discoverable_sections was just set or changed to a new value.
  if (discoverableSections != null && discoverableSections !== oldDs) {
    const entry = db.prepare('SELECT section_id FROM book_reading_entries WHERE book_id = ? AND counts_as_section = 0').get(bookId);
    const excluded = uncountedReadingSections(db, bookId, entry?.section_id);
    const userRows = db.prepare('SELECT user_id, state_data FROM user_books WHERE book_id = ?').all(bookId);
    for (const row of userRows) {
      let s = {}; try { s = JSON.parse(row.state_data || '{}'); } catch {}
      const disc = _discoveredSet(s.graph || {}, excluded);
      const mapped = _mappedSet(s.graph || {}, excluded);
      if (disc.size >= discoverableSections) {
        awardXp(row.user_id, 'discover_all', bookId);
        _checkGroupMilestone(row.user_id, seriesId, parentBookId,
          'discover_all', 'discover_all_series', 'discover_all_anthology');
      }
      if (mapped.size >= discoverableSections) {
        awardXp(row.user_id, 'visit_all', bookId);
        _checkGroupMilestone(row.user_id, seriesId, parentBookId,
          'visit_all', 'visit_all_series', 'visit_all_anthology', true);
      }
    }
  }

  if (isPublic && (!oldBook?.is_public || oldBook.total_sections !== totalSections || oldDs !== (discoverableSections ?? null))) {
    for (const reward of require('./completion-reward-conversion').backfillCompletionGemsForBook(db, bookId, !!isContainer)) {
      reportGemReward(reward.userId, reward);
    }
  }

  return true;
}

function getNotebook(userId, bookId) {
  return require('./series-notebooks').getNotebook(db, userId, bookId);
}

function setNotebook(userId, bookId, text) {
  return require('./series-notebooks').setNotebook(db, userId, bookId, text);
}

function _pruneUntrackedBook(bookId, userId) {
  const book = db.prepare('SELECT id, cover_path, pdf_path, created_by FROM books WHERE id = ?').get(bookId);
  if (!book) return null;
  // Removing a library entry must not prune another creator's catalog book.
  if (book.created_by != null && book.created_by !== userId) return null;
  const next = db.prepare('SELECT user_id FROM user_books WHERE book_id = ? ORDER BY created_at ASC LIMIT 1').get(bookId);
  if (next) {
    if (book.created_by === userId) db.prepare('UPDATE books SET created_by = ? WHERE id = ?').run(next.user_id, bookId);
    return null;
  }
  db.prepare('UPDATE books SET parent_book_id = NULL WHERE parent_book_id = ?').run(bookId);
  db.prepare('DELETE FROM books WHERE id = ?').run(bookId);
  return book;
}

function _removeUnreferencedBookFiles(book) {
  const fs = require('fs'), path = require('path');
  for (const [column, directory] of [['cover_path', 'covers'], ['pdf_path', 'books']]) {
    const filename = book[column];
    if (!filename) continue;
    const shared = directory === 'books'
      ? db.prepare('SELECT 1 FROM books WHERE pdf_path = ? LIMIT 1').get(filename)
      : db.prepare('SELECT 1 FROM books WHERE cover_path = ? LIMIT 1').get(filename);
    if (shared) continue;
    const root = path.resolve(__dirname, '..', '..', 'public', directory);
    const target = path.resolve(root, filename);
    if (!target.startsWith(root + path.sep)) continue;
    try { fs.unlinkSync(target); } catch (error) {
      if (error.code !== 'ENOENT') console.error('Book file cleanup failed:', target, error.message);
    }
  }
}

function _removeBookLibraryEntry(userId, bookId, changedParties) {
  const membership = db.prepare('SELECT party_id FROM user_books WHERE user_id = ? AND book_id = ?').get(userId, bookId);
  if (membership?.party_id) {
    leaveParty(userId, bookId);
    changedParties.add(membership.party_id);
  }
  const removed = db.prepare('DELETE FROM user_books WHERE user_id = ? AND book_id = ?').run(userId, bookId).changes;
  if (removed) {
    db.prepare('DELETE FROM stash_books WHERE user_id = ? AND book_id = ?').run(userId, bookId);
    db.prepare('DELETE FROM stash_excluded_books WHERE user_id = ? AND book_id = ?').run(userId, bookId);
  }
  return removed;
}

function deleteBook(userId, bookId, cascade = true, { onPartyChanged } = {}) {
  const deletedBooks = [];
  const changedParties = new Set();
  const removed = db.transaction(() => {
    if (!db.prepare('SELECT 1 FROM user_books WHERE user_id = ? AND book_id = ?').get(userId, bookId)) return false;
    const isContainer = db.prepare('SELECT is_container FROM books WHERE id = ?').get(bookId)?.is_container;
    if (isContainer && cascade) {
      // Remove anthology AND all its children from user's library.
      const childIds = db.prepare(`SELECT id FROM books WHERE parent_book_id = ?
        UNION SELECT book_id AS id FROM book_anthology_memberships WHERE anthology_id = ?`).all(bookId, bookId).map(r => r.id);
      for (const cid of childIds) {
        if (_removeBookLibraryEntry(userId, cid, changedParties)) {
          const deleted = _pruneUntrackedBook(cid, userId);
          if (deleted) deletedBooks.push(deleted);
        }
      }
    }
    // Without cascading, keep children as standalone library entries.
    _removeBookLibraryEntry(userId, bookId, changedParties);

    const deleted = _pruneUntrackedBook(bookId, userId);
    if (deleted) deletedBooks.push(deleted);
    return true;
  })();
  for (const partyId of changedParties) onPartyChanged?.(partyId);
  for (const book of deletedBooks) _removeUnreferencedBookFiles(book);
  return removed;
}

function addBookToLibrary(userId, bookId) {
  const book = db.prepare('SELECT id, name, total_sections, max_section_number, is_public, created_by, is_container FROM books WHERE id = ?').get(bookId);
  if (!book || !book.is_public) return { ok: false, reason: 'not_public' };
  const existing = db.prepare('SELECT book_id FROM user_books WHERE user_id = ? AND book_id = ?').get(userId, bookId);
  if (!existing) {
    const initialState = JSON.stringify({
      bookName: book.name, totalSections: book.total_sections, maxSectionNumber: book.max_section_number ?? book.total_sections,
      graph: {}, playthroughs: [], activePtIndex: null, positions: {},
    });
    db.prepare('INSERT INTO user_books (user_id, book_id, state_data) VALUES (?, ?, ?)').run(userId, bookId, initialState);
    awardXp(userId, 'add_to_library', String(bookId));
    if (book.created_by && book.created_by !== userId)
      awardXp(book.created_by, 'book_added_by_other', String(bookId) + ':' + String(userId));
  }
  // Cascade: if this is an anthology container, also add all its public children
  if (book.is_container) {
    const children = db.prepare('SELECT id, name, total_sections, max_section_number, is_public, created_by FROM books WHERE parent_book_id = ? AND is_public = 1').all(bookId);
    for (const child of children) {
      const childExists = db.prepare('SELECT book_id FROM user_books WHERE user_id = ? AND book_id = ?').get(userId, child.id);
      if (!childExists) {
        const childState = JSON.stringify({
          bookName: child.name, totalSections: child.total_sections, maxSectionNumber: child.max_section_number ?? child.total_sections,
          graph: {}, playthroughs: [], activePtIndex: null, positions: {},
        });
        db.prepare('INSERT INTO user_books (user_id, book_id, state_data) VALUES (?, ?, ?)').run(userId, child.id, childState);
        awardXp(userId, 'add_to_library', String(child.id));
        if (child.created_by && child.created_by !== userId)
          awardXp(child.created_by, 'book_added_by_other', String(child.id) + ':' + String(userId));
      }
    }
  }
  return { ok: true };
}

// Resolve the player's rating entry, matching ISBN/ISSN when available.
function _getUserBookId(userId, bookId) {
  const row = db.prepare('SELECT book_id FROM user_books WHERE user_id = ? AND book_id = ?').get(userId, bookId);
  return row ? row.book_id : null;
}

function _getAggregateRating(bookId) {
  const row = db.prepare(
    `SELECT AVG(rating) AS avg_rating, COUNT(rating) AS vote_count
     FROM user_books WHERE book_id = ? AND rating IS NOT NULL`
  ).get(bookId);
  return { avgRating: row?.avg_rating ?? null, voteCount: row?.vote_count || 0 };
}

const _RUN_EVENTS = `('win_run','death_run','battle_run')`;

// Returns true if user has completed at least one run of any kind for a standalone book.
function _userHasRun(userId, bookId) {
  return !!db.prepare(
    `SELECT 1 FROM xp_events WHERE user_id = ? AND event IN ${_RUN_EVENTS} AND ref LIKE ? LIMIT 1`
  ).get(userId, `${bookId}:%`);
}

// Returns true if the user may rate the given book or anthology.
function canUserRateBook(userId, bookId) {
  const book = db.prepare('SELECT is_container FROM books WHERE id = ?').get(bookId);
  if (!book) return false;
  if (!book.is_container) return _userHasRun(userId, bookId);
  // Anthology: every child must have at least one run.
  const children = db.prepare('SELECT id FROM books WHERE parent_book_id = ?').all(bookId);
  if (children.length === 0) return false;
  return children.every(c => _userHasRun(userId, c.id));
}

// Returns true if the user may rate the given series.
// Each top-level item must satisfy canUserRateBook (handles books and anthologies correctly).
function canUserRateSeries(userId, seriesId) {
  const items = db.prepare(
    `SELECT id FROM books WHERE series_id = ?
       AND (parent_book_id IS NULL OR parent_book_id = 0)`
  ).all(seriesId);
  if (items.length === 0) return false;
  return items.every(b => canUserRateBook(userId, b.id));
}

// One-time cleanup: clear ratings that no longer satisfy the new rules.
{
  const rated = db.prepare('SELECT DISTINCT user_id, book_id FROM user_books WHERE rating IS NOT NULL').all();
  db.transaction(() => {
    for (const { user_id, book_id } of rated) {
      if (!canUserRateBook(user_id, book_id))
        db.prepare('UPDATE user_books SET rating = NULL WHERE user_id = ? AND book_id = ?').run(user_id, book_id);
    }
    // Series ratings (column just added - nothing to clean yet, but future-proof).
    const ratedSeries = db.prepare('SELECT user_id, series_id FROM user_series WHERE rating IS NOT NULL').all();
    for (const { user_id, series_id } of ratedSeries) {
      if (!canUserRateSeries(user_id, series_id))
        db.prepare('UPDATE user_series SET rating = NULL WHERE user_id = ? AND series_id = ?').run(user_id, series_id);
    }
  })();
}

function getBookRating(userId, bookId) {
  const ownBookId = _getUserBookId(userId, bookId);
  if (ownBookId === null) return null;
  const row = db.prepare('SELECT rating FROM user_books WHERE user_id = ? AND book_id = ?').get(userId, ownBookId);
  const agg = _getAggregateRating(bookId);
  const canRate = canUserRateBook(userId, bookId);
  return { rating: row?.rating ?? null, userBookId: ownBookId, avgRating: agg.avgRating, voteCount: agg.voteCount, canRate };
}

const VALID_RATINGS = new Set([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);

function setBookRating(userId, bookId, rating) {
  if (rating !== null && !VALID_RATINGS.has(rating)) return null;
  const ownBookId = _getUserBookId(userId, bookId);
  if (ownBookId === null) return null;
  if (rating !== null && !canUserRateBook(userId, bookId)) return { blocked: true };
  const gems = db.transaction(() => {
    db.prepare('UPDATE user_books SET rating = ?, rated_at = ? WHERE user_id = ? AND book_id = ?')
      .run(rating, rating !== null ? Math.floor(Date.now() / 1000) : null, userId, ownBookId);
    return rating !== null ? awardRatingVote(db, userId, 'book', ownBookId) : null;
  }).immediate();
  if (gems) reportGemReward(userId, gems);
  const xpAwarded = rating !== null ? awardXp(userId, 'rate_book', ownBookId) : false;
  const agg = _getAggregateRating(bookId);
  return { userBookId: ownBookId, xpAwarded, avgRating: agg.avgRating, voteCount: agg.voteCount, gems };
}

function _getAggregateSeriesRating(seriesId) {
  const row = db.prepare(
    `SELECT AVG(rating) AS avg_rating, COUNT(rating) AS vote_count
     FROM user_series WHERE series_id = ? AND rating IS NOT NULL`
  ).get(seriesId);
  return { avgRating: row?.avg_rating ?? null, voteCount: row?.vote_count || 0 };
}

function getSeriesRating(userId, seriesId) {
  const member = db.prepare('SELECT rating FROM user_series WHERE user_id = ? AND series_id = ?').get(userId, seriesId);
  if (!member) return null;
  const agg = _getAggregateSeriesRating(seriesId);
  const canRate = canUserRateSeries(userId, seriesId);
  return { rating: member.rating ?? null, avgRating: agg.avgRating, voteCount: agg.voteCount, canRate };
}

function setSeriesRating(userId, seriesId, rating) {
  if (rating !== null && !VALID_RATINGS.has(rating)) return null;
  const member = db.prepare('SELECT 1 FROM user_series WHERE user_id = ? AND series_id = ?').get(userId, seriesId);
  if (!member) return null;
  if (rating !== null && !canUserRateSeries(userId, seriesId)) return { blocked: true };
  const gems = db.transaction(() => {
    db.prepare('UPDATE user_series SET rating = ?, rated_at = ? WHERE user_id = ? AND series_id = ?')
      .run(rating, rating !== null ? Math.floor(Date.now() / 1000) : null, userId, seriesId);
    return rating !== null ? awardRatingVote(db, userId, 'series', seriesId) : null;
  }).immediate();
  if (gems) reportGemReward(userId, gems);
  const xpAwarded = rating !== null ? awardXp(userId, 'rate_series', String(seriesId)) : false;
  const agg = _getAggregateSeriesRating(seriesId);
  return { xpAwarded, avgRating: agg.avgRating, voteCount: agg.voteCount, gems };
}

module.exports = {
  getBooks, getStashes, createStash, updateStash, deleteStash,
  setBookBgPref, getBookBgPref, setBookPdf, removeBookCover, removeBookPdf, setBookCover,
  getBookContainerFields, getOrCreateSeries, getAllSeries, getSeriesAutocomplete, getBookEnemies, addSeriesToLibrary,
  addAnthologyMember, removeAnthologyMember, getAnthologyExtraMembers,
  _pruneRedundantAnthologyMembership,
  getBookSection, getBookNumberingMinimum, _canLiveRead,
  getSeriesById, updateSeries, getSeriesCharacter, saveSeriesCharacter, getSeriesRuns,
  updateSeriesRunPosition, completeSeriesRun, correctSeriesRunEnding, updateSeriesRunPublic, migratePreSeriesRuns,
  reverseSeriesOpenWorld, createSeriesRun, getActiveSeriesRunsForUser, deleteSeriesRun,
  patchSeriesRunDeletion, resetSeriesForUser, updateSeriesRun, deleteSeries, deleteSeriesRow,
  countSeriesOtherUsers, countBooksInSeries, getNextSeriesUser, transferSeriesOwnership,
  removeSeriesEntryOnly, removeSeriesFromLibrary, createSeries, getPublicSeriesInfo,
  normalizeAuthors, createBook, getBookState, getActiveBookInSeries, getBookById, saveBookState, resetBookProgress,
  updateBook, getNotebook, setNotebook, deleteBook, addBookToLibrary,
  _getUserBookId, _getAggregateRating, _getAuthorRatings, getAuthorPortraits, getAuthorBookIds, linkAuthors, canUserRateBook, canUserRateSeries,
  getBookRating, setBookRating, _getAggregateSeriesRating, getSeriesRating, setSeriesRating,
};
