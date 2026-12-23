import { escapeHtml } from '../core/util.js';

export function authorPortraitAttributes(author, forButton = false) {
  if (!author?.portraitUrl) return '';
  return ` data-tooltip="${escapeHtml(author.name)}" data-author-portrait="${escapeHtml(author.portraitUrl)}"` +
    (forButton ? ' data-tooltip-focus' : ' tabindex="0" data-tooltip-focus data-tooltip-tap="1"');
}
