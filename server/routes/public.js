'use strict';
const { bookLanguageFlag } = require('../../public/js/content/book-languages.js');
const { formatDisplayDate } = require('../../public/js/core/date-format.js');

// Unauthenticated profile/run APIs and public SSR pages.

const fs   = require('fs');
const path = require('path');
const db   = require('../db');
const { ROOT } = require('../paths');
const { send, addSecurityHeaders } = require('../request-helpers');
const { escapeHtml, escapeJsonString } = require('../html-escape');
const { publicName } = require('../public-name');
const { renderPublicPage, renderCatalogue } = require('../public-seo');
const { serveNotFoundPage } = require('../not-found');

async function handlePublicUser(req, res, username) {
  const profile = db.getPublicProfile(decodeURIComponent(username));
  if (!profile) return send(res, 404, { error: 'Not found' });
  send(res, 200, profile);
}

async function handlePublicRun(req, res, bookId, userId, runIndex) {
  const data = db.getPublicRun(bookId, userId, runIndex);
  if (!data) return send(res, 404, { error: 'Not found' });
  send(res, 200, data);
}

async function handlePublicSeriesRun(req, res, seriesId, userId, runIndex) {
  const data = db.getPublicSeriesRun(seriesId, userId, runIndex);
  if (!data) return send(res, 404, { error: 'Not found' });
  send(res, 200, data);
}

function servePublicCataloguePage(req, res) {
  const query = new URL(req.url, 'http://localhost').searchParams;
  const pageText = query.get('page') || '1';
  const type = query.get('type') || 'books';
  const language = query.get('lang') || '';
  if (!/^[1-9]\d*$/.test(pageText) || !Number.isSafeInteger(Number(pageText)) ||
      !['books', 'series', 'translations'].includes(type) ||
      (language && (type === 'series' || !/^[a-z]{2,3}$/.test(language)))) {
    return serveNotFoundPage(req, res);
  }
  const items = type === 'series' ? db.getAllPublicSeries() : type === 'translations'
    ? require('../db/custom-book-translations').getPublicTranslationEditions()
    : db.getAllPublicBooks();
  const collator = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
  items.sort((a, b) => collator.compare(a.name, b.name) || a.id - b.id);
  const html = renderCatalogue(items, {type, language, page: Number(pageText)});
  if (!html) return serveNotFoundPage(req, res);
  addSecurityHeaders(res);
  res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300'});
  res.end(html);
}

function servePublicContentPage(req, res, meta, kind) {
  if (!meta || (kind === 'anthology' && !meta.isContainer)) {
    return serveNotFoundPage(req, res);
  }
  if (kind === 'book' && meta.isContainer) {
    res.writeHead(301, {Location: '/anthology/' + meta.id}); return res.end();
  }
  fs.readFile(path.join(ROOT, 'index.html'), 'utf8', (err, html) => {
    if (err) {res.writeHead(500, {'Content-Type': 'text/plain'}); return res.end('Unable to load page');}
    addSecurityHeaders(res);
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache'});
    res.end(renderPublicPage(html, meta, kind));
  });
}

function servePublicBookPage(req, res, bookId) {
  servePublicContentPage(req, res, db.getPublicBookMeta(bookId), 'book');
}

function servePublicAnthologyPage(req, res, anthologyId) {
  servePublicContentPage(req, res, db.getPublicBookMeta(anthologyId), 'anthology');
}

function servePublicSeriesPage(req, res, seriesId) {
  servePublicContentPage(req, res, db.getPublicSeriesInfo(seriesId), 'series');
}

// ── Public profile SSR page ───────────────────────────────────────────────────

function servePublicProfilePage(req, res, username) {
  const profile = db.getPublicProfile(decodeURIComponent(username));
  const indexPath = path.join(ROOT, 'index.html');
  fs.readFile(indexPath, 'utf8', (err, html) => {
    if (err) return serveNotFoundPage(req, res);
    if (!profile) {
      return serveNotFoundPage(req, res);
    }

    const SITE      = 'https://pathmap.net';
    const dn        = publicName(profile.displayName || profile.username);
    const profileUrl = `${SITE}/user/${encodeURIComponent(profile.username)}`;
    const title     = `${dn} - Gamebook Tracker`;
    const desc      = `${dn} is level ${profile.level} on Gamebook Tracker, tracking ${profile.totalBooks} gamebook${profile.totalBooks !== 1 ? 's' : ''}.`;
    const imageUrl  = profile.avatarUrl ? `${SITE}${profile.avatarUrl}` : `${SITE}/og-image.png`;
    const imageType = profile.avatarUrl ? 'image/jpeg' : 'image/png';

    const escape  = escapeHtml;
    const jsonEsc = escapeJsonString;

    const ldParts = [
      `"@context":"https://schema.org"`,
      `"@type":"Person"`,
      `"name":"${jsonEsc(dn)}"`,
      `"url":"${jsonEsc(profileUrl)}"`,
      `"identifier":"${jsonEsc(publicName(profile.username))}"`,
      profile.avatarUrl ? `"image":"${jsonEsc(SITE + profile.avatarUrl)}"` : null,
    ].filter(Boolean).join(',');
    const jsonLd = `<script type="application/ld+json">{${ldParts}}</script>`;

    const injected = html
      .replace(
        /<meta property="og:type"[\s\S]*?<meta property="og:locale"[^>]*>/,
        `<meta property="og:type"        content="profile">
  <meta property="og:url"         content="${escape(profileUrl)}">
  <meta property="og:title"       content="${escape(title)}">
  <meta property="og:description" content="${escape(desc)}">
  <meta property="og:image"       content="${escape(imageUrl)}">
  <meta property="og:image:type"  content="${imageType}">
  <meta property="og:site_name"   content="Gamebook Tracker">
  <meta property="og:locale"      content="en_US">
  <meta property="profile:username" content="${escape(publicName(profile.username))}">`
      )
      .replace(
        /<meta name="twitter:card"[\s\S]*?<meta name="twitter:image"[^>]*>/,
        `<meta name="twitter:card"        content="summary">
  <meta name="twitter:url"         content="${escape(profileUrl)}">
  <meta name="twitter:title"       content="${escape(title)}">
  <meta name="twitter:description" content="${escape(desc)}">
  <meta name="twitter:image"       content="${escape(imageUrl)}">`
      )
      .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${escape(profileUrl)}">`)
      .replace(/<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`)
      .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${escape(desc)}">`)
      .replace('</head>', `${jsonLd}\n</head>`);

    addSecurityHeaders(res);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(injected);
  });
}

// ── Public feed SSR page ──────────────────────────────────────────────────────

function servePublicFeedPage(req, res) {
  const SITE    = 'https://pathmap.net';
  const escape     = escapeHtml;
  const ANN_COLORS = {
    red: '#f87171', orange: '#fb923c', amber: '#fbbf24', green: '#4ade80',
    teal: '#2dd4bf', blue: '#60a5fa', purple: '#a78bfa', pink: '#f472b6',
  };
  const fmtAnnBody = s => escape(s)
    .replace(/\{author:([^{}\n]+)\}/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g,     '<em>$1</em>')
    .replace(/__(.+?)__/g,     '<u>$1</u>')
    .replace(/~~(.+?)~~/g,     '<s>$1</s>')
    .replace(/\{color:(red|orange|amber|green|teal|blue|purple|pink)\}(.+?)\{\/color\}/g,
      (_, color, text) => `<span style="color:${ANN_COLORS[color]}">${text}</span>`)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+|\/book\/\d+|\/series\/\d+)\)/g, (_, label, target) =>
      target.startsWith('/')
        ? `<a href="${target}">${label}</a>`
        : `<a href="${target}" target="_blank" rel="noopener noreferrer">${label}</a>`);
  const pinned  = db.getPinnedAnnouncement();
  const entries = db.getFeed();

  // Group entries by day label
  const now       = new Date();
  const firstDay  = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
  const todayStr  = now.toDateString();
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  const yestStr   = yesterday.toDateString();
  function dayLabel(ts) {
    const d = new Date(ts);
    const s = d.toDateString();
    if (s === todayStr) return 'Today';
    if (s === yestStr)  return 'Yesterday';
    return formatDisplayDate(d);
  }
  const groups = [];
  let lastLabel = null;
  for (const e of entries) {
    if (e.completedAt < firstDay.getTime()) continue;
    const body = renderEntryText(e);
    if (!body) continue;
    const label = dayLabel(e.completedAt);
    if (label !== lastLabel) { groups.push({ label, items: [] }); lastLabel = label; }
    groups[groups.length - 1].items.push({ ...e, html: body });
  }

  function renderEntryText(e) {
    const u  = escape(publicName(e.displayName || e.username));
    const title = e.bookId ? `<a class="fb" href="${SITE}/book/${e.bookId}">${escape(e.bookName)}</a>` : `<span class="fb">${escape(e.bookName)}</span>`;
    const bk = title + bookLanguageFlag(e.bookLanguage);
    if (e.type === 'run_completed') {
      const verb = e.result === 'success' ? 'won' : e.result === 'battle' ? 'died' : 'lost';
      return `<span class="fu">${u}</span> <span class="fv fv-${verb}">${verb}</span> in ${bk} run ${e.runIndex + 1}`;
    }
    if (e.type === 'book_created')   return `<span class="fu">${u}</span> added book ${bk}`;
    if (e.type === 'run_started')    return `<span class="fu">${u}</span> began run ${e.runIndex + 1} of ${bk}`;
    if (e.type === 'series_run_started') {
      const sr = e.seriesName ? `<span class="feed-series-tag">${escape(e.seriesName)}</span>` : 'a series';
      return `<span class="fu">${u}</span> began series run ${e.runIndex + 1} in ${sr}`;
    }
    if (e.type === 'level_up') {
      const tmpl = db.getRandomLevelUpTemplate();
      return tmpl
        .replace('{name}',  `<span class="fu">${u}</span>`)
        .replace('{title}', `<span class="ft">${escape(e.levelTitle)}</span>`)
        .replace('{level}', `<span class="fl">level ${e.level}</span>`);
    }
    if (e.type === 'all_visited')    return `<span class="fu">${u}</span> visited every section of ${bk}`;
    if (e.type === 'all_discovered') return `<span class="fu">${u}</span> discovered every section of ${bk}`;
    if (e.type === 'announcement')   return `<div class="ann"><span class="ann-title">${escape(e.title)}</span><div class="ann-body">${fmtAnnBody(e.body)}</div></div>`;
    return '';
  }

  let feedHtml = '';
  if (pinned) {
    feedHtml += `<div class="pinned-card"><div class="pinned-legend">Pinned</div><div class="pinned-title">${escape(pinned.title)}</div><div class="pinned-body">${fmtAnnBody(pinned.body)}</div></div>`;
  }
  if (groups.length === 0 && !pinned) {
    feedHtml += `<p class="empty">No activity in the last 30 days.</p>`;
  }
  for (const g of groups) {
    feedHtml += `<div class="day-card"><div class="day-header">${escape(g.label)}</div>`;
    const activities = g.items.filter(e => e.type !== 'announcement');
    const news = g.items.filter(e => e.type === 'announcement');
    news.sort((a, b) => (b.updatedAt || b.completedAt) - (a.updatedAt || a.completedAt));
    const newsFirst = news.concat(activities);
    for (const e of newsFirst) {
      feedHtml += `<div class="entry">${e.html}</div>`;
    }
    feedHtml += `</div>`;
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Activity Feed - Gamebook Tracker</title>
  <meta name="description" content="Live activity feed for Gamebook Tracker - see what players have been reading, completing, and discovering across hundreds of gamebooks in the last 30 days.">
  <link rel="canonical" href="${SITE}/feed">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <meta name="robots" content="index, follow">
  <link rel="stylesheet" href="/css/pages/feed.css">
</head>
<body>
  <header class="site-header">
    <h1>Gamebook Tracker</h1>
    <span class="sub">Activity - last 30 days</span>
    <a class="back" href="${SITE}/">&#8592; Open app</a>
  </header>
  <main class="feed">
    ${feedHtml}
  </main>
</body>
</html>`;

  addSecurityHeaders(res);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
  res.end(html);
}

module.exports = {
  servePublicCataloguePage,
  handlePublicUser, handlePublicRun, handlePublicSeriesRun,
  servePublicBookPage,
  servePublicAnthologyPage,
  servePublicSeriesPage,
  servePublicProfilePage,
  servePublicFeedPage,
};
