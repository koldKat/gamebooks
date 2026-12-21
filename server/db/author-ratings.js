'use strict';

const authorKey = name => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
function splitAuthors(field) {
  return String(field ?? '').split(',').map(name => name.trim()).filter(Boolean).flatMap(name => {
    const credits = name.split(/\s+and\s+/i);
    // Keep bylines with a shared surname together when the credits are incomplete.
    return credits.every(credit => /\s/.test(credit)) ? credits : [name];
  });
}

function createAuthorRatings(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS author_rating_aliases (
      name_key TEXT PRIMARY KEY,
      identity_key TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS book_author_rating_identities (
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      name_key TEXT NOT NULL,
      identity_key TEXT NOT NULL,
      PRIMARY KEY (book_id, name_key)
    );
  `);
  const links = db.prepare(`
    SELECT NULL AS book_id, name_key, identity_key FROM author_rating_aliases
    UNION ALL SELECT book_id, name_key, identity_key FROM book_author_rating_identities
  `);
  const votes = db.prepare(`
    SELECT b.id, b.authors, SUM(ub.rating) AS rating_sum, COUNT(ub.rating) AS vote_count
    FROM books b JOIN user_books ub ON ub.book_id = b.id
    WHERE b.is_public = 1 AND b.authors IS NOT NULL AND ub.rating IS NOT NULL
    GROUP BY b.id
  `);
  const readBook = db.prepare("SELECT authors FROM books WHERE id = ?");
  const writeAlias = db.prepare(`
    INSERT INTO author_rating_aliases (name_key, identity_key) VALUES (?, ?)
    ON CONFLICT(name_key) DO UPDATE SET identity_key = excluded.identity_key
  `);
  const writeCredit = db.prepare(`
    INSERT INTO book_author_rating_identities (book_id, name_key, identity_key) VALUES (?, ?, ?)
    ON CONFLICT(book_id, name_key) DO UPDATE SET identity_key = excluded.identity_key
  `);

  function getAuthorRatings(bookId, authorsField) {
    const names = splitAuthors(authorsField);
    if (!names.length) return [];
    const aliases = new Map(), credits = new Map();
    for (const link of links.all()) {
      if (link.book_id === null) aliases.set(link.name_key, link.identity_key);
      else credits.set(`${link.book_id}:${link.name_key}`, link.identity_key);
    }
    function identityFor(name, id) {
      const key = authorKey(name);
      return credits.get(`${id}:${key}`) ?? aliases.get(key) ?? key;
    }
    const identities = names.map(name => identityFor(name, bookId));
    const totals = new Map(identities.map(identity => [identity, { sum: 0, count: 0 }]));
    for (const book of votes.all()) {
      const identitiesForBook = new Set(splitAuthors(book.authors).map(name => identityFor(name, book.id)));
      for (const identity of identitiesForBook) {
        const total = totals.get(identity);
        if (!total) continue;
        total.sum += book.rating_sum;
        total.count += book.vote_count;
      }
    }
    return names.map((name, index) => {
      const { sum, count } = totals.get(identities[index]);
      return { name, avgRating: count ? sum / count : null, voteCount: count };
    });
  }

  // A specific credit can distinguish two different people with the same byline.
  const linkAuthors = db.transaction(groups => {
    if (!Array.isArray(groups) || !groups.length) throw new TypeError("Author groups are required");
    let aliases = 0, credits = 0;
    for (const { identity, names = [], books = [] } of groups) {
      if (typeof identity !== "string" || !authorKey(identity) || !Array.isArray(names) || !Array.isArray(books)
          || (!names.length && !books.length)) throw new TypeError("Invalid author group");
      const identityKey = authorKey(identity);
      for (const name of names) {
        if (typeof name !== "string" || !authorKey(name)) throw new TypeError("Invalid author name");
        writeAlias.run(authorKey(name), identityKey);
        aliases++;
      }
      for (const { bookId, name } of books) {
        if (!Number.isSafeInteger(bookId) || bookId < 1 || typeof name !== "string"
            || !splitAuthors(readBook.get(bookId)?.authors).some(credit => authorKey(credit) === authorKey(name))) {
          throw new TypeError(`The author credit does not match book ${bookId}`);
        }
        writeCredit.run(bookId, authorKey(name), identityKey);
        credits++;
      }
    }
    return { groups: groups.length, aliases, credits };
  });

  return { getAuthorRatings, linkAuthors };
}

module.exports = { createAuthorRatings };
