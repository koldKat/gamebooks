'use strict';

function normalizeAuthor(name) {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

const blockedAuthor = normalizeAuthor('Вилиан Стефанов');
const onlineAuthors = new Set([
  'Робърт Блонд',
  'Елена Павлова',
  'Алън Шарп',
  'Алан Шарп',
  'Allen Sharp',
  'Върджил Дриймънд',
  'Георги Караджов',
  'Georgi Karadzhov',
].map(normalizeAuthor));

// Exact Gamebook.bg matches whose catalog source is missing or belongs to an anthology.
const verifiedPlaySlugs = new Map([
  [507, 'ringlas-i-kristalnata-vrata'],
  [512, 'ringlas-i-chashata-na-bogovete'],
  [693, 'nebeto-vi-chaka'],
  [730, 'valshebnata-arfa'],
  [823, 'zlite-planove-na-gospodin-shtastlivec'],
  [851, 'gradska-veshtica'],
  [852, 'lovec-na-talasami'],
  [1414, 'kaloyan-i-zlatniat-pechat'],
]);
const playUrlPattern = /^https:\/\/gamebook\.bg\/gamebooks\/[a-z0-9][a-z0-9-]*\/?$/;

function createReadingRestrictions(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS book_reading_restrictions (
      book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS restricted_book_readers (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS book_reader_denials (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, book_id)
    );
    CREATE TABLE IF NOT EXISTS book_reading_modes (
      book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
      mode TEXT NOT NULL CHECK(mode IN ('regular', 'external', 'disabled')),
      url TEXT,
      language TEXT,
      message TEXT
    );
    CREATE TABLE IF NOT EXISTS book_source_only_readers (
      book_id INTEGER NOT NULL REFERENCES book_reading_modes(book_id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (book_id, user_id)
    );
  `);
  db.function('reading_author_policy', { deterministic: true }, authors => {
    const names = (authors || '').split(/[,;]/).map(normalizeAuthor);
    if (names.includes(blockedAuthor)) return 'blocked';
    return names.some(name => onlineAuthors.has(name)) ? 'online' : '';
  });
  const alphaBooks = `
    SELECT id FROM books WHERE is_container = 1 AND name LIKE 'Алфа и Омега (%'
  `;
  const alphaReaders = `
    SELECT id FROM books WHERE id IN (${alphaBooks}) OR parent_book_id IN (${alphaBooks})
    UNION SELECT book_id FROM book_anthology_memberships WHERE anthology_id IN (${alphaBooks})
  `;
  db.transaction(() => {
    if (!db.prepare(`INSERT OR IGNORE INTO admin_settings (key, value)
      VALUES ('reading_online_author_policy_v1', '1')`).run().changes) return;
    db.exec(`DELETE FROM book_reading_restrictions WHERE book_id IN (
      SELECT id FROM books WHERE reading_author_policy(authors) = 'online'
        AND id NOT IN (${alphaReaders})
    )`);
    const addSource = db.prepare(`INSERT OR IGNORE INTO book_sources (book_id, url, kind)
      SELECT id, ?, 'play' FROM books WHERE id = ? AND is_container = 0 AND parent_book_id IS NULL
        AND reading_author_policy(authors) = 'online' AND id NOT IN (${alphaReaders})`);
    for (const [id, slug] of verifiedPlaySlugs) addSource.run(`https://gamebook.bg/gamebooks/${slug}`, id);
  })();
  const allowedReader = db.prepare('SELECT 1 FROM restricted_book_readers WHERE user_id = ?');
  const sourceOnly = db.prepare('SELECT 1 FROM book_source_only_readers WHERE book_id = ? AND user_id = ?');
  const importedSources = db.prepare(`SELECT id FROM books
    WHERE id IN (SELECT value FROM json_each(?)) AND has_live_reading = 1
      AND NOT EXISTS (SELECT 1 FROM book_source_only_readers WHERE book_id = books.id AND user_id = ?)`).pluck();
  const deniedReader = db.prepare('SELECT 1 FROM book_reader_denials WHERE user_id = ? AND book_id = ?');
  const readerDenials = db.prepare('SELECT book_id FROM book_reader_denials WHERE user_id = ?').pluck();
  const restrictedBook = db.prepare(`
    SELECT 1 FROM book_reading_restrictions WHERE book_id = ?
    UNION ALL
    SELECT 1 FROM books WHERE id = ? AND (reading_author_policy(authors) = 'blocked'
      OR (reading_author_policy(authors) = 'online' AND id IN (${alphaReaders})))
    LIMIT 1
  `);
  const restrictedBooks = db.prepare(`
    SELECT book_id FROM book_reading_restrictions
    UNION
    SELECT id FROM books WHERE reading_author_policy(authors) = 'blocked'
      OR (reading_author_policy(authors) = 'online' AND id IN (${alphaReaders}))
  `).pluck();
  const onlineCandidates = `
    SELECT b.id, s.url FROM books b
    LEFT JOIN book_sources s ON s.book_id = b.id AND s.kind = 'play'
    WHERE b.is_container = 0 AND reading_author_policy(b.authors) = 'online'
  `;
  const onlineCandidate = db.prepare(`${onlineCandidates} AND b.id = ?`);
  const onlineBooks = db.prepare(`${onlineCandidates} AND b.id NOT IN (${alphaReaders})`);
  const overrideFor = db.prepare('SELECT mode, url, language, message FROM book_reading_modes WHERE book_id = ?');
  const allOverrides = db.prepare('SELECT book_id AS id, mode, url, language, message FROM book_reading_modes');
  const editableBook = db.prepare(`SELECT b.is_container AS isContainer, s.url FROM books b
    LEFT JOIN book_sources s ON s.book_id = b.id AND s.kind = 'play' WHERE b.id = ?`);
  const saveMode = db.prepare(`INSERT INTO book_reading_modes (book_id, mode, url, language, message) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(book_id) DO UPDATE SET mode=excluded.mode, url=excluded.url, language=excluded.language, message=excluded.message`);

  function playLink(book) {
    if (!book) return null;
    const slug = verifiedPlaySlugs.get(book.id);
    if (slug) return `https://gamebook.bg/gamebooks/${slug}`;
    return playUrlPattern.test(book.url) ? book.url : null;
  }

  function isAllowedReader(userId) {
    return userId != null && !!allowedReader.get(userId);
  }

  function canOpenReader(userId, bookId) {
    if (userId != null && deniedReader.get(userId, bookId)) return false;
    const override = overrideFor.get(bookId);
    if (override) return override.mode !== 'disabled' || isAllowedReader(userId);
    return isAllowedReader(userId) || !restrictedBook.get(bookId, bookId);
  }

  function externalPolicy(bookId) {
    const override = overrideFor.get(bookId);
    if (override) return override.mode === 'external' ? override : null;
    if (restrictedBook.get(bookId, bookId)) return null;
    const url = playLink(onlineCandidate.get(bookId));
    return url ? { url, language: 'bg' } : null;
  }

  function canBypassSource(userId, bookId) {
    return isAllowedReader(userId) && !sourceOnly.get(bookId, userId);
  }

  function canRead(userId, bookId) {
    return canOpenReader(userId, bookId) && (!externalPolicy(bookId) || canBypassSource(userId, bookId));
  }

  function readingPolicies() {
    const disabled = new Set(restrictedBooks.all());
    const external = new Map();
    for (const book of onlineBooks.all()) {
      const url = playLink(book);
      if (url && !disabled.has(book.id)) external.set(book.id, { url, language: 'bg' });
    }
    for (const { id, mode, url, language, message } of allOverrides.all()) {
      disabled.delete(id);
      external.delete(id);
      if (mode === 'disabled') {
        disabled.add(id);
      }
      if (mode === 'external') external.set(id, { url, language, message });
    }
    return { disabled, external };
  }

  function view(userId, admin = false) {
    const { disabled, external } = readingPolicies();
    const allowed = admin || isAllowedReader(userId);
    const denied = allowed ? new Set() : disabled;
    const badges = new Map();
    if (allowed) for (const id of disabled) badges.set(id, true);
    for (const id of external.keys()) badges.set(id, 'external');
    // Keep the white badge on desktop even when this reader can use the import.
    if (external.size && isAllowedReader(userId)) {
      for (const id of importedSources.all(JSON.stringify([...external.keys()]), userId)) {
        badges.set(id, 'external-import');
      }
    }
    if (userId != null) {
      for (const id of readerDenials.all(userId)) {
        denied.add(id);
        badges.delete(id);
        external.delete(id);
      }
    }
    return { denied, badges, external };
  }

  function setMode(bookId, input) {
    const book = editableBook.get(bookId);
    if (!book || book.isContainer) return { error: 'not_found' };
    const mode = input?.mode;
    if (!['regular', 'external', 'disabled'].includes(mode)) return { error: 'invalid_mode' };
    let url = null;
    let language = null;
    let message = null;
    if (mode === 'external') {
      const current = externalPolicy(bookId);
      const value = input.url ?? current?.url ?? book.url;
      try {
        if (typeof value !== 'string' || value.length > 2048) return { error: 'invalid_play_url' };
        const parsed = new URL(value);
        if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) return { error: 'invalid_play_url' };
        url = parsed.href;
      } catch {
        return { error: 'invalid_play_url' };
      }
      try {
        language = Intl.getCanonicalLocales(input.language?.trim() || (new URL(url).hostname === 'gamebook.bg' ? 'bg' : current?.language || 'en'))[0];
      } catch {
        return { error: 'invalid_language' };
      }
      const notice = input.message ?? current?.message ?? '';
      if (typeof notice !== 'string' || notice.length > 300 || /[\r\n]/.test(notice)) {
        return { error: 'invalid_message' };
      }
      message = notice.trim() || null;
      if (!message && !['bg', 'en'].includes(language.split('-')[0])) return { error: 'translated_message_required' };
    }
    saveMode.run(bookId, mode, url, language, message);
    return { mode, url, language, message };
  }

  return { canRead, canOpenReader, externalPolicy, canBypassSource, view, setMode };
}

module.exports = { createReadingRestrictions };
