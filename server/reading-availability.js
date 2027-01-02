'use strict';

function readingAvailability(readerIds, denied, marked) {
  let restrictedReadingBadge = false;
  let inApp = false;
  for (const id of readerIds) {
    if (denied.has(id)) continue;
    if (!marked.has(id)) return { hasLiveReading: true, restrictedReadingBadge: false };
    const policy = marked.get?.(id);
    if (policy !== 'external') inApp = true;
    if (policy === 'external' || policy === 'external-import') restrictedReadingBadge = 'external';
    else if (!restrictedReadingBadge) restrictedReadingBadge = true;
  }
  const result = { hasLiveReading: !!restrictedReadingBadge, restrictedReadingBadge };
  if (restrictedReadingBadge === 'external' && !inApp) result.externalOnly = true;
  return result;
}

// Imported text stays installed while its reader entry point is hidden for this viewer.
function visibleReadingBook(book, denied, marked) {
  const children = book.children?.map(child => visibleReadingBook(child, denied, marked));
  const readers = book.isContainer && children?.length
    ? children.filter(child => child.hasLiveReading)
    : (book.hasLiveReading || marked.get?.(book.id) === 'external') && !denied.has(book.id)
      ? [readingAvailability([book.id], denied, marked)] : [];
  const hasLiveReading = readers.length > 0;
  const result = children ? { ...book, children, hasLiveReading } : { ...book, hasLiveReading };
  if (hasLiveReading && readers.every(reader => reader.restrictedReadingBadge)) {
    result.restrictedReadingBadge = readers.some(reader => reader.restrictedReadingBadge === 'external') ? 'external' : true;
    if (readers.every(reader => reader.externalOnly)) result.externalOnly = true;
  }
  if (Object.hasOwn(result, 'has_live_reading')) result.has_live_reading = hasLiveReading ? 1 : 0;
  return result;
}

module.exports = { readingAvailability, visibleReadingBook };
