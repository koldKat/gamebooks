import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';

const ageBands = new Set([3, 7, 12, 16, 18]);

function ageRatingTag(age) {
  if (!ageBands.has(age)) return '';
  return ` <span class="book-age-tag" data-age="${age}" data-tooltip="${escapeHtml(t(`books.age_guidance.${age}`))}" data-tooltip-wrap="true">${age}+</span>`;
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

export function bookContentTags({ age, adapted, nsfw, translated, nsfwClass }) {
  return fanTranslationTag(translated) + adaptationTag(adapted) + nsfwTag(nsfw, nsfwClass) + ageRatingTag(age);
}
