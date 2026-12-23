import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';
import { formatAnnBody, formatFeedDay } from './formatting.js';
import { createDayRenderer } from './groups.js';

export function renderFeedContents(entries, pinned, feedHeaderHtml, emptyMessage = t('feed.empty'),
    { dayLimit = Infinity, expandedGroups = null } = {}) {
  const renderDayItems = createDayRenderer({ asRows: true, expandedGroups });
  const now       = new Date();
  const firstDay  = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
  const todayStr  = now.toDateString();
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  const yestStr   = yesterday.toDateString();

  // Build one group and format one heading per calendar day.
  const days = new Map();
  for (const e of entries) {
    const date = new Date(e.completedAt);
    if (date < firstDay) continue;
    const key = date.toDateString();
    let day = days.get(key);
    if (!day) {
      day = { key, date, items: [] };
      days.set(key, day);
    }
    day.items.push(e);
  }
  const groups = [];
  for (const day of days.values()) {
    const { key, date, items } = day;
    const label = key === todayStr ? t('feed.day_today')
      : key === yestStr ? t('feed.day_yesterday')
        : formatFeedDay(date);
    groups.push({ key, label, items });
  }

  // Aggregate shared anthology artwork so each distinct cover appears once per cycle.
  function _dayCovers(items) {
    const counts = new Map(); // cover URL -> { n, cover, firstIndex }
    let order = 0;
    for (const e of items) {
      if (!e.bookId || !e.bookIsPublic) continue;
      const cover = e.coverUrl || e.parentCoverUrl;
      if (!cover) continue;
      const cur = counts.get(cover) || { n: 0, cover, firstIndex: order++ };
      cur.n++;
      counts.set(cover, cur);
    }
    return [...counts.values()]
      .sort((a, b) => b.n - a.n || a.firstIndex - b.firstIndex)
      .map(c => c.cover);
  }

  let html = '';
  const blocks = [];
  if (pinned) {
    html += `<fieldset class="feed-pinned-card"><legend class="feed-pinned-legend"><svg class="feed-pin-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>${escapeHtml(pinned.title)}</legend><div class="feed-pinned-body">${formatAnnBody(pinned.body, pinned.bookCovers, pinned.authorPortraits)}</div></fieldset>`;
  }
  if (html) blocks.push({ key: 'pinned', html });
  blocks.push({ key: 'header', html: feedHeaderHtml });
  html += feedHeaderHtml;
  const _lastDayCoverLists = [];
  for (const g of groups.slice(0, dayLimit)) {
    g.items.sort((a, b) => b.completedAt - a.completedAt);
    const start = html.length;
    const covers = _dayCovers(g.items);
    const header = `<div class="feed-day-header">${g.label}</div>`;
    const rows = [header, ...renderDayItems(g.items, g.key)];
    let attr = '';
    let stackHtml = '';
    let cardCls = 'feed-day-card';
    if (covers.length) {
      attr = ` data-day-index="${_lastDayCoverLists.length}"`;
      stackHtml = `<div class="feed-day-cover-stack"></div>`;
      _lastDayCoverLists.push(covers);
    } else {
      // Use the glass-card treatment when no eligible day cover exists.
      cardCls += ' feed-day-card--glass';
    }
    html += `<div class="${cardCls}"${attr}>${stackHtml}<div class="feed-day-content">${rows.join('')}</div></div>`;
    blocks.push({ key: 'day:' + g.key, html: html.slice(start), covers, rows, cardCls, dayIndex: covers.length ? _lastDayCoverLists.length - 1 : null });
  }
  if (!groups.length && !pinned) {
    const empty = `<p class="feed-empty">${escapeHtml(emptyMessage)}</p>`;
    html += empty;
    blocks.push({ key: 'empty', html: empty });
  }
  if (groups.length > dayLimit) {
    const more = `<button type="button" class="feed-filter-btn feed-more-days">${t('feed.more_days')}</button>`;
    html += more;
    blocks.push({ key: 'more-days', html: more });
  }
  return { html, blocks, dayCoverLists: _lastDayCoverLists };
}
