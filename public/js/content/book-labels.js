import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';

export function nsfwTag(flagged, className = 'pub-nsfw-tag') {
  return flagged ? ` <span class="${className}" data-tooltip="${escapeHtml(t('feed.nsfw_tooltip'))}">${escapeHtml(t('feed.nsfw'))}</span>` : '';
}

export function fanTranslationTag(flagged) {
  return flagged ? ` <span class="book-ft-tag" data-tooltip="${escapeHtml(t('books.fan_translation_tooltip'))}">${escapeHtml(t('books.fan_translation_tag'))}</span>` : '';
}

export function adaptationTag(flagged) {
  return flagged ? ` <span class="book-adaptation-tag" data-tooltip="${escapeHtml(t('books.adaptation_tooltip'))}">${escapeHtml(t('books.adaptation_tag'))}</span>` : '';
}
