import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';

const ageBands = new Set([3, 7, 12, 16, 18]);
const ageBandsByTag = new Map([...ageBands].map(age => [`${age}+`, age]));
export const bookAgeRatingTags = [...ageBandsByTag.keys()];
export const bookRatingTags = [...bookAgeRatingTags, 'nr'];

export function ageRatingFromTag(tag) {
  return tag === 'nr' ? tag : ageBandsByTag.get(tag);
}

function ageRatingTag(age) {
  if (!ageBands.has(age) && age !== 'nr') return '';
  const guidance = `books.age_guidance.${age}`;
  const label = age === 'nr' ? 'NR' : `${age}+`;
  return ` <span class="book-age-tag" data-age="${age}" data-i18n-tooltip="${guidance}" data-tooltip="${escapeHtml(t(guidance))}" data-tooltip-wrap="true">${label}</span>`;
}

export function nsfwTag(flagged, className = 'pub-nsfw-tag') {
  return flagged ? ` <span class="${className}" data-tooltip="${escapeHtml(t('feed.nsfw_tooltip'))}" data-tooltip-wrap="true">${escapeHtml(t('feed.nsfw'))}</span>` : '';
}

function fanTranslationTag(flagged) {
  return flagged ? ` <span class="book-ft-tag" data-tooltip="${escapeHtml(t('books.fan_translation_tooltip'))}">${escapeHtml(t('books.fan_translation_tag'))}</span>` : '';
}

function adaptationTag(flagged) {
  return flagged ? ` <span class="book-adaptation-tag" data-tooltip="${escapeHtml(t('books.adaptation_tooltip'))}">${escapeHtml(t('books.adaptation_tag'))}</span>` : '';
}

function exclusiveTag(flagged) {
  return flagged ? ` <span class="book-gte-tag" data-tooltip="${escapeHtml(t('books.exclusive_tooltip'))}">${escapeHtml(t('books.exclusive_tag'))}</span>` : '';
}

export function bookContentTags({ age, adapted, exclusive, nsfw, translated, nsfwClass }) {
  return exclusiveTag(exclusive) + fanTranslationTag(translated) + adaptationTag(adapted) + nsfwTag(nsfw, nsfwClass) + ageRatingTag(nsfw && age === 18 ? undefined : age);
}
