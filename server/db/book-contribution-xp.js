'use strict';

const { db } = require('./connection');
const { awardXp } = require('./xp');

function bookContributionEvents(book) {
  const events = ['add_book'];
  if (book.isbn) events.push('add_isbn');
  if (book.issn) events.push('add_issn');
  if (book.asin) events.push('add_asin');
  if (book.pages) events.push('add_pages');
  if (book.authors?.trim()) events.push('add_authors');
  if (book.description?.trim()) events.push('add_description');
  if (book.is_public) events.push('make_book_public');
  if (book.series_id) events.push('add_book_to_series');
  if (book.series_id && book.series_number?.trim()) events.push('add_series_number');
  if (book.parent_book_id) events.push('add_book_to_anthology');
  if (book.parent_book_id && book.book_order != null) events.push('add_anthology_order');
  if (book.cover_path) events.push('upload_cover');
  return events;
}

const eventExists = db.prepare('SELECT 1 FROM xp_events WHERE user_id=? AND event=? AND ref=?');
const snapshot = db.prepare(`SELECT xp, COALESCE((SELECT xp FROM user_job_xp WHERE user_id=users.id),0) AS jobXp
  FROM users WHERE id=?`);

const findSeries = db.prepare(`SELECT id, created_by, description, published_at FROM series
  WHERE id=? AND is_public=1 AND published_at>0 AND created_by=?`);

function creditSeriesForBook(book) {
  if (!book.series_id) return null;
  const series = findSeries.get(book.series_id, book.created_by);
  if (!series) return null;
  const events = ['create_series', 'make_series_public'];
  if (series.description?.trim()) events.splice(1, 0, 'add_series_description');
  const ref = String(series.id);
  const earnedAt = new Date(series.published_at * 1000);
  const granted = [];
  const unavailable = [];
  for (const event of events) {
    if (eventExists.get(series.created_by, event, ref)) continue;
    if (awardXp(series.created_by, event, ref, null, earnedAt)) granted.push(event);
    else unavailable.push(event);
  }
  return { seriesId: series.id, granted, unavailable };
}

const creditPublishedBook = db.transaction(book => {
  const before = snapshot.get(book.created_by);
  const ref = String(book.id);
  const earnedAt = new Date(book.published_at * 1000);
  const granted = [];
  const unavailable = [];
  for (const event of bookContributionEvents(book)) {
    if (eventExists.get(book.created_by, event, ref)) continue;
    if (awardXp(book.created_by, event, ref, null, earnedAt)) granted.push(event);
    else unavailable.push(event);
  }
  const seriesCredit = creditSeriesForBook(book);
  const after = snapshot.get(book.created_by);
  return { granted, unavailable, xpDelta: after.xp - before.xp, jobXpDelta: after.jobXp - before.jobXp,
    ...(seriesCredit ? { seriesCredit } : {}) };
});

module.exports = { bookContributionEvents, creditPublishedBook };
