const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function fixture(seriesOwner) {
  const events = new Set();
  const series = { id: 21, created_by: seriesOwner, description: 'Series description', published_at: 1700000000 };
  const book = { id: 42, created_by: 1, series_id: 21, is_public: 1, published_at: 1700000001, authors: 'Author', pages: 223, cover_path: 'cover.jpg' };
  const db = {
    prepare(sql) {
      if (sql.startsWith('SELECT 1 FROM xp_events')) return { get: (user, event, ref) => events.has(`${user}:${event}:${ref}`) };
      if (sql.startsWith('SELECT xp,')) return { get: () => ({ xp: events.size, jobXp: events.size }) };
      if (sql.startsWith('SELECT id, created_by')) return { get: (id, owner) => id === series.id && owner === series.created_by ? series : undefined };
      throw Error(sql);
    },
    transaction: fn => fn,
  };
  const context = { module: { exports: {} }, require(name) {
    if (name === './connection') return { db };
    if (name === './xp') return { awardXp(user, event, ref) { events.add(`${user}:${event}:${ref}`); return true; } };
    throw Error(name);
  } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../server/db/book-contribution-xp'), 'utf8'), context);
  return { credit: () => context.module.exports.creditPublishedBook(book), events };
}

test('publishing a staged series member credits missing series events once', () => {
  const f = fixture(1);
  const first = f.credit();
  assert.deepEqual(Array.from(first.seriesCredit.granted), ['create_series', 'add_series_description', 'make_series_public']);
  assert.equal(first.seriesCredit.seriesId, 21);
  assert.equal(first.xpDelta, 3 + first.granted.length);
  const again = f.credit();
  assert.equal(again.xpDelta, 0);
  assert.equal(again.seriesCredit.granted.length, 0);
});

test('book contribution cannot credit another owner’s series', () => {
  const f = fixture(2);
  assert.equal(f.credit().seriesCredit, undefined);
  assert.ok([...f.events].every(key => key.endsWith(':42')));
});
