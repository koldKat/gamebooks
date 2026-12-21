import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';
import { getBookAgeRating, hasAdaptationLabel, hasFanTranslationLabel, hasNsfwLabel } from '../content/nsfw.js';
import { bookContentTags } from '../content/book-labels.js';

export function publicBookTags(item) {
  if (item?.isSeries || item?.is_series || item?.isContainer || item?.is_container) return '';
  return bookContentTags({
    age: getBookAgeRating(item),
    adapted: item?.is_adaptation || hasAdaptationLabel(item),
    nsfw: item?.is_nsfw || hasNsfwLabel(item),
    translated: item?.is_fan_translation || hasFanTranslationLabel(item),
  });
}

export function combinedReadingBadge(readers) {
  if (!readers.length || readers.some(book => !book.restrictedReadingBadge)) return false;
  return readers.some(book => book.restrictedReadingBadge === 'external') ? 'external' : true;
}

export function liveReadingBadge(restricted, { cover = false, offset = false } = {}) {
  const badgeClass = cover ? 'cover-livereading-badge' : 'book-livereading-badge';
  const status = restricted === 'external' ? ' data-restricted="external"' : restricted ? ' data-restricted="1"' : '';
  const position = offset ? ' data-badge-offset="1"' : '';
  const size = cover ? 11 : 12;
  const tooltip = escapeHtml(t(restricted === 'external' ? 'covers.external_live_reading'
    : restricted ? 'covers.restricted_live_reading' : 'covers.has_live_reading'));
  return `<span class="${badgeClass}"${status}${position} data-tooltip="${tooltip}"><svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h7z"/></svg></span>`;
}

export function _seriesRowBadges(b) {
  const battleSim = b.hasBattleSim
    ? `<span class="book-battlesim-badge" data-tooltip="${escapeHtml(t('covers.has_battle_sim'))}"><svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="4" x2="20" y2="20"/><line x1="20" y1="4" x2="4" y2="20"/><line x1="4" y1="4" x2="8" y2="4"/><line x1="4" y1="4" x2="4" y2="8"/><line x1="20" y1="4" x2="16" y2="4"/><line x1="20" y1="4" x2="20" y2="8"/></svg></span>`
    : '';
  const liveReading = b.hasLiveReading ? liveReadingBadge(b.restrictedReadingBadge) : '';
  const pdf = b.pdfPath
    ? `<span class="book-pdf-badge" data-tooltip="${escapeHtml(t('books.has_pdf'))}"><svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></span>`
    : '';
  return battleSim + liveReading + pdf;
}

export function childBookRowDetails(book, count, label) {
  return `<span class="child-row-badges">${publicBookTags(book)}<span class="child-row-media">${_seriesRowBadges(book)}</span></span>
    <span class="child-row-sections">${count ? `${Number(count).toLocaleString('en-US')} ${label}` : ''}</span>`;
}
