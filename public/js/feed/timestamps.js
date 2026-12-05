// Render activity timestamps and keep their relative labels current without re-rendering the feed.
import { t } from '../i18n.js';

const selector = '.feed-entry-time';
let timer;

export function renderFeedTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= 0) return '';
  return `<time class="feed-entry-time" datetime="${date.toISOString()}"></time>`;
}

function refreshLabels(root) {
  const now = Date.now();
  for (const time of root.querySelectorAll(selector)) {
    const minutes = Math.max(0, Math.floor((now - Date.parse(time.dateTime)) / 60000));
    const age = minutes < 1 ? t('feed.age.now')
      : minutes < 60 ? t('feed.age.minutes', { n: minutes })
        : minutes < 1440 ? t('feed.age.hours', { n: Math.floor(minutes / 60) })
          : t('feed.age.days', { n: Math.floor(minutes / 1440) });
    if (time.textContent !== age) time.textContent = age;
    if (!time.title) time.title = new Date(time.dateTime).toLocaleString();
  }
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
