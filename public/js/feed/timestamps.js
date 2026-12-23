import { formatDisplayDateTime } from '../core/date-format.js';
// Render activity timestamps and keep their relative labels current without re-rendering the feed.
import { t } from '../i18n.js';

const selector = '.feed-entry-time';
let timer;

export function renderFeedTime(value, { insideButton = false } = {}) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= 0) return '';
  return `<time class="feed-entry-time" datetime="${date.toISOString()}" data-tooltip-focus${insideButton ? '' : ' tabindex="0"'}></time>`;
}

function refreshLabels(root) {
  const now = Date.now();
  for (const time of root.querySelectorAll(selector)) {
    const minutes = Math.max(0, Math.floor((now - Date.parse(time.dateTime)) / 60000));
    const age = formatAge(minutes);
    if (time.textContent !== age) time.textContent = age;
    if (!time.dataset.tooltip) time.dataset.tooltip = formatDisplayDateTime(time.dateTime, { seconds: true });
  }
}

function formatAge(minutes) {
  if (minutes < 1) return t('feed.age.now');
  if (minutes < 60) return t('feed.age.minutes', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('feed.age.hours', { n: hours });
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours
    ? t('feed.age.days_hours', { days, hours: remainingHours })
    : t('feed.age.days', { n: days });
}

export function updateFeedTimes(root, changedRoots) {
  for (const changed of changedRoots) refreshLabels(changed);
  if (timer || !root.querySelector(selector)) return;
  const refresh = () => {
    const current = document.getElementById('feed-content');
    if (!document.hidden && current?.getClientRects().length) refreshLabels(current);
  };
  timer = setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
}
