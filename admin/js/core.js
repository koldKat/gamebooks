// Shared admin helpers and sortable, searchable, paginated tables.
// The confirm overlay must exist before these bindings run.

import { renderRoleBadge } from '/js/account/role-badges.js';

let _confirmCb = null;
let _confirmOpener = null;
function closeConfirm() {
  document.getElementById('confirm-overlay').classList.remove('active');
  _confirmCb = null;
  _confirmOpener?.focus();
}
export function showAlert(message) {
  showConfirm(message, () => {}, { label: 'OK', variant: '' });
  document.getElementById('confirm-cancel').hidden = true;
  document.getElementById('confirm-ok').focus();
}
export function showConfirm(message, onOk, { label = 'Confirm', variant = 'danger' } = {}) {
  _confirmOpener = document.activeElement;
  document.getElementById('confirm-message').textContent = message;
  const ok = document.getElementById('confirm-ok');
  ok.className = variant;
  ok.textContent = label;
  document.getElementById('confirm-cancel').hidden = false;
  _confirmCb = onOk;
  document.getElementById('confirm-overlay').classList.add('active');
  document.getElementById('confirm-cancel').hidden ? ok.focus() : document.getElementById('confirm-cancel').focus();
}
document.getElementById('confirm-ok').addEventListener('click', async () => {
  const action = _confirmCb;
  closeConfirm();
  try { await action?.(); }
  catch (error) { showAlert(error.message || 'The action failed. Please retry.'); }
});
document.getElementById('confirm-cancel').addEventListener('click', closeConfirm);
document.getElementById('confirm-overlay').addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeConfirm(); }
  if (event.key === 'Tab') {
    const buttons = [...document.querySelectorAll('#confirm-dialog button')].filter(button => !button.hidden);
    const index = buttons.indexOf(document.activeElement);
    const next = (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
    event.preventDefault(); buttons[next].focus();
  }
});

export async function api(method, path, body, { session = false } = {}) {
  const opts = { method, headers: {} };
  const token = session ? localStorage.getItem('gamebook_auth_token') : null;
  if (token) opts.headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    opts.body    = JSON.stringify(body);
    opts.headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, opts);
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}`);
  return res.json();
}

// ── Formatting ────────────────────────────────────────────────────────────────

export function fmtBytes(n) {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  const dp = Math.max(0, i - 1);
  return `${dp === 0 ? Math.round(n) : n.toFixed(dp)} ${units[i]}`;
}

export function fmtDuration(s) {
  if (!s || s < 1) return '0s';
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

export function fmtDate(ts) {
  if (!ts) return '-';
  return new Date(ts * 1000).toLocaleString('en-GB', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

export function fmtDateTime(ms) {
  if (!ms) return '-';
  const d = new Date(ms);
  const dd   = String(d.getDate()).padStart(2, '0');
  const mm   = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const HH   = String(d.getHours()).padStart(2, '0');
  const min  = String(d.getMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${HH}:${min}`;
}

export function pdfUrl(path) {
  const token = localStorage.getItem('gamebook_auth_token');
  return token ? `/books/${path}?token=${encodeURIComponent(token)}` : `/books/${path}`;
}

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function fmtMsgBody(str) {
  return esc(str)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

const IMG_ATT_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif']);
export function fmtAttachments(attachments) {
  if (!attachments?.length) return '';
  const items = attachments.map(a => {
    const ext = a.filename.slice(a.filename.lastIndexOf('.')).toLowerCase();
    if (IMG_ATT_EXTS.has(ext)) {
      return `<img src="/attachments/${esc(a.filename)}" class="att-image" alt="${esc(a.original_name)}" title="${esc(a.original_name)}" loading="lazy">`;
    }
    return `<a href="/attachments/${esc(a.filename)}" target="_blank" class="att-file-link">${esc(a.original_name)}</a>`;
  }).join('');
  return `<div class="msg-attachments">${items}</div>`;
}

// In-app full-size image viewer for attachment images; click backdrop or Esc to close.
function openImageLightbox(src, alt = '') {
  let overlay = document.getElementById('img-lightbox');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'img-lightbox';
    overlay.className = 'img-lightbox';
    overlay.innerHTML = '<img class="img-lightbox-img" alt="">';
    overlay.addEventListener('click', () => overlay.classList.remove('active'));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') overlay.classList.remove('active'); });
    document.body.appendChild(overlay);
  }
  const img = overlay.querySelector('.img-lightbox-img');
  img.src = src;
  img.alt = alt;
  overlay.classList.add('active');
}
document.addEventListener('click', e => {
  const img = e.target.closest('.att-image');
  if (img) openImageLightbox(img.getAttribute('src'), img.alt);
});

export function fmtDaysInactive(days) {
  if (days === null || days === undefined) return '-';
  if (days === 0) return 'Today';
  if (days === 1) return '1 day';
  return `${days} days`;
}

export function daysInactiveClass(days) {
  if (days === null || days === undefined) return 'muted';
  if (days <= 7)  return 'act-fresh';
  if (days <= 30) return 'act-mid';
  return 'act-stale';
}

// Keep _esc distinct: esc's single-quote encoding would double-escape these onclick strings.
export function _esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Use the DB admin flag so renaming an account does not change its badge.
export function adminBadge(isAdmin) {
  return isAdmin ? renderRoleBadge('admin') : '';
}
export function authorBadge(isAuthor) {
  return isAuthor ? renderRoleBadge('author') : '';
}
export function contributorBadge(isContributor) {
  return isContributor ? renderRoleBadge('contributor') : '';
}

// ── DOM builders ──────────────────────────────────────────────────────────────

export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function badge(text, cls) { return el('span', 'badge ' + cls, text); }

export function mkBtn(label, cls, onClick) {
  const b = el('button', 'btn ' + cls, label);
  b.addEventListener('click', onClick);
  return b;
}

export function appendCell(tr, content, className) {
  const td = tr.insertCell();
  if (className) td.className = className;
  if (content instanceof Node) td.appendChild(content);
  else if (typeof content === 'number') td.textContent = content.toLocaleString();
  else td.textContent = (content !== null && content !== undefined) ? content : '-';
  return td;
}

export function emptyRow(tbody, colspan, msg) {
  const tr = tbody.insertRow();
  const td = tr.insertCell();
  td.colSpan = colspan; td.className = 'empty'; td.textContent = msg;
}

export function mkEditBtn(onClick) {
  return mkBtn('Edit', 'btn-info admin-edit-btn', onClick);
}

export function mkLevelCell(u) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;min-width:80px';
  const lvl = u.level || 0;
  const badgeEl = document.createElement('span');
  badgeEl.textContent = `Lvl ${lvl}${u.title ? '  ' + u.title : ''}`;
  badgeEl.style.cssText = 'font-size:0.8rem;font-weight:600;color:#f5a623;white-space:nowrap';
  wrap.appendChild(badgeEl);
  if (u.nextLevelXp) {
    const pct = Math.min(100, Math.round(((u.xp - u.levelXp) / (u.nextLevelXp - u.levelXp)) * 100));
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:5px';
    const track = document.createElement('div');
    track.style.cssText = 'height:4px;border-radius:2px;background:#1f2937;width:60px;flex-shrink:0';
    const fill = document.createElement('div');
    fill.style.cssText = `height:100%;border-radius:2px;background:#f5a623;width:${pct}%`;
    track.appendChild(fill);
    const pctLabel = document.createElement('span');
    pctLabel.textContent = `${pct}%`;
    pctLabel.style.cssText = 'font-size:0.7rem;color:#6b7280;white-space:nowrap';
    row.appendChild(track);
    row.appendChild(pctLabel);
    wrap.appendChild(row);
  } else if (lvl >= 100) {
    const maxLabel = document.createElement('span');
    maxLabel.textContent = 'MAX';
    maxLabel.style.cssText = 'font-size:0.7rem;color:#4ade80;font-weight:600';
    wrap.appendChild(maxLabel);
  }
  return wrap;
}

export function mkJobLevelCell(u) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'margin-top:4px;color:#c084fc;font-size:0.8rem;white-space:nowrap';
  const level = u.jobLevel || 0;
  const xp = u.jobXp || 0;
  wrap.textContent = `Job Lvl ${level}${u.jobTitle ? '  ' + u.jobTitle : ''}`;
  wrap.title = `${xp.toLocaleString()} / ${(1000*(level+1)*(level+2)/2).toLocaleString()} Job XP; cap: ${u.jobLevelCap || 0}`;
  return wrap;
}

export function userProgressTooltipHtml(u) {
  const number = value => Number.isFinite(+value) ? Math.max(0, +value) : 0;
  const section = (label, level, title, xp, start, next, cls, unit = 'XP') => {
    const pct = next > start ? Math.min(100, Math.max(0, (xp-start)/(next-start)*100)) : 100;
    return `<section class="admin-progress-section ${cls}">
      <div class="admin-progress-heading">${label} ${level} <span>${esc(title)}</span></div>
      <div class="admin-progress-track"><span style="width:${pct}%"></span></div>
      <div class="admin-progress-caption"><span>${xp.toLocaleString()}${next ? ' / '+next.toLocaleString() : ''} ${unit}</span><span>${Math.floor(pct)}%</span></div>
    </section>`;
  };
  const job = number(u.jobLevel);
  const fact = (label, value, cls = '') => `<dt>${label}</dt><dd class="${cls}">${esc(value)}</dd>`;
  const upgrade = (label, count, bonus) => `<tr><th scope="row">${label}</th><td>${number(count).toLocaleString()}</td><td>${esc(bonus)}</td></tr>`;
  const percent = (count, step = 0.1) => `+${(number(count) * step).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
  const balance = Number.isFinite(+u.coinsBalance) ? +u.coinsBalance : 0;
  const luckyCoinChance = ((number(u.level) + Math.min(number(u.bonusGcChancePurchased), number(u.level))) * 0.01).toFixed(2);
  const heartbeatRate = ((number(u.bonusHeartbeatXp) + number(u.bonusHeartbeatXpFree ?? u.level)) * 0.1)
    .toLocaleString(undefined, { maximumFractionDigits: 1 });
  return `<div class="admin-progress-tooltip"><strong>${esc(u.username)}</strong>`
    + (u.display_name && u.display_name !== u.username ? `<div class="admin-progress-alias">${esc(u.display_name)}</div>` : '')
    + section('Level', number(u.level), u.title, number(u.xp), number(u.levelXp), number(u.nextLevelXp), 'admin-progress-main')
    + section('Job Level', job, u.jobTitle, number(u.jobXp), 1000*job*(job+1)/2, 1000*(job+1)*(job+2)/2, 'admin-progress-job', 'EV')
    + `<div class="admin-progress-caption"><span>XP boost: ${number(u.xpBoostPct)}%</span><span>Heartbeat: +${heartbeatRate} XP/min</span></div>`
    + '<dl class="admin-progress-facts">'
    + fact('Bronze coins', number(u.bronzeBalance).toLocaleString(), 'val-bronze')
    + fact('Silver coins', number(u.silverBalance).toLocaleString(), 'val-silver')
    + fact('GC balance', balance.toLocaleString(), 'val-amber')
    + fact('Diamonds', number(u.rubiesBalance).toLocaleString(), 'val-ruby')
    + fact('Rubies', number(u.diamondsBalance).toLocaleString(), 'val-gem-red')
    + fact('Emeralds', number(u.emeraldsBalance).toLocaleString(), 'val-green')
    + fact('Coin mint bonus', `${number(u.gcMintPct).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`, 'val-amber')
    + fact('XP from boosts', number(u.xpFromBoost).toLocaleString())
    + fact('Lucky coin chance', `${luckyCoinChance}% per XP event`, 'val-amber')
    + fact('Lucky coin', u.pendingBonusGc ? 'Ready to claim' : 'None waiting', u.pendingBonusGc ? 'val-amber' : '')
    + '</dl><table class="admin-progress-upgrades"><caption>Shop upgrades</caption><thead><tr><th>Upgrade</th><th>Bought</th><th>Bonus</th></tr></thead><tbody>'
    + upgrade('XP Boost', u.xpBoostPurchased, percent(u.xpBoostPurchased))
    + upgrade('Heartbeat XP', u.bonusHeartbeatXp, `+${(number(u.bonusHeartbeatXp) * 0.1).toLocaleString(undefined, { maximumFractionDigits: 1 })} XP/min`)
    + upgrade('Lucky Coin Chance', u.bonusGcChancePurchased, percent(u.bonusGcChancePurchased, 0.01))
    + upgrade('Coin Mint', u.bonusGcMintPurchased, percent(u.bonusGcMintPurchased))
    + upgrade('Ruby Digging', u.diamondDigPurchased, percent(u.diamondDigPurchased))
    + upgrade('Extra Undo', u.bonusUndos, `+${number(u.bonusUndos).toLocaleString()}/run`)
    + upgrade('Extra Fast Travel', u.bonusFastTravels, `+${number(u.bonusFastTravels).toLocaleString()}/run`)
    + '</tbody></table></div>';
}

const _countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

export function countryName(code) {
  try { return _countryNames.of(code); } catch { return code; }
}

export function mkGeoCell(country, city) {
  if (!country && !city) return null;
  const wrap = document.createElement('span');
  wrap.style.cssText = 'display:inline-flex;align-items:center;gap:0.4rem;white-space:nowrap';
  if (country) {
    const img = document.createElement('img');
    img.src    = `https://flagcdn.com/w20/${country.toLowerCase()}.png`;
    img.width  = 20;
    img.height = 15;
    img.dataset.tooltip = countryName(country);
    img.style.cssText = 'border-radius:2px;object-fit:cover;vertical-align:middle;flex-shrink:0';
    wrap.appendChild(img);
  }
  if (city) {
    const s = document.createElement('span');
    s.textContent = city;
    s.style.color = '#9ca3af';
    wrap.appendChild(s);
  }
  return wrap;
}

export function addMetaItem(container, label, value) {
  const wrap = el('div', 'meta-item');
  wrap.appendChild(el('div', 'label', label));
  wrap.appendChild(el('div', 'value', String(value)));
  container.appendChild(wrap);
}

export function flashSaved(el) {
  el.classList.add('visible');
  setTimeout(() => el.classList.remove('visible'), 1800);
}

export function addStatCard(grid, label, value) {
  const card = el('div', 'stat-card');
  card.appendChild(el('div', 'label', label));
  card.appendChild(el('div', 'value', typeof value === 'number' ? value.toLocaleString() : String(value)));
  grid.appendChild(card);
}

// Default table sorts; unlisted tables are initialized by storeData().
export const _sortState = { users: { col: 'last_active', dir: -1 }, books: { col: 'name', dir: 1 }, pts: { col: 'lastActionAt', dir: -1 }, ubooks: { col: 'last_run_at', dir: -1 } };
export const _tableData  = {}; // tableId → data[]

const _naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export const foldForSearch = value => (value == null ? '' : String(value)).normalize('NFC').toLocaleLowerCase();
export const naturalCompare = (a, b) => _naturalCollator.compare(a == null ? '' : String(a), b == null ? '' : String(b));
export const naturalCompareByName = (a, b) => naturalCompare(a?.name, b?.name);

export function storeData(tableId, data) {
  _tableData[tableId] = data;
  if (!_sortState[tableId]) _sortState[tableId] = { col: null, dir: 1 };
}

export function getSorted(tableId) {
  const { col, dir } = _sortState[tableId] || { col: null, dir: 1 };
  const data = _tableData[tableId] || [];
  if (!col) return [...data];
  return [...data].sort((a, b) => {
    const va = a[col], vb = b[col];
    if (va == null && vb == null) return naturalCompare(a.name, b.name);
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === 'string') return naturalCompare(va, vb) * dir;
    const primary = (va - vb) * dir;
    if (primary !== 0) return primary;
    if (col === 'level') return ((a.xp || 0) - (b.xp || 0)) * dir;
    return 0;
  });
}

// ── Search (layers on top of getSorted; same tableId keys as _tableData) ──────

export const _searchState = {}; // tableId → { query, fields: [...] }
export const _rowFilters  = {}; // tableId → (row) => boolean, applied after search

export function setSearchFields(tableId, fields) {
  _searchState[tableId] = { query: '', fields };
}

// Compose row filters with search, sorting, and pagination.
export function setRowFilter(tableId, fn) {
  _rowFilters[tableId] = fn;
}

export function matchesQuery(text, q) {
  return foldForSearch(text).includes(foldForSearch(q));
}

export function getFiltered(tableId) {
  const sorted = getSorted(tableId);
  const search = _searchState[tableId];
  let rows = (search && search.query)
    ? sorted.filter(row => search.fields.some(f => matchesQuery(row[f], search.query)))
    : sorted;
  const rowFilter = _rowFilters[tableId];
  if (rowFilter) rows = rows.filter(rowFilter);
  return rows;
}

// Reset pagination and render through the table filter pipeline on search/clear.
export function wireTableSearch(tableId, inputId, clearId, renderFn, { paginate = true } = {}) {
  const input = document.getElementById(inputId);
  const clearBtn = document.getElementById(clearId);
  const apply = () => {
    _searchState[tableId].query = input.value.trim();
    clearBtn.style.display = input.value ? 'inline-block' : 'none';
    if (_pageState[tableId]) _pageState[tableId].page = 0;
    const rows = getFiltered(tableId);
    if (paginate) renderPaged(tableId, rows, renderFn);
    else renderFn(rows);
  };
  input.addEventListener('input', apply);
  clearBtn.addEventListener('click', () => { input.value = ''; apply(); input.focus(); });
}

export function applySortIndicator(tableId) {
  const s = _sortState[tableId];
  document.querySelectorAll(`th[data-table="${tableId}"]`).forEach(h => h.classList.remove('sort-asc', 'sort-desc'));
  if (s?.col) {
    const th = document.querySelector(`th[data-table="${tableId}"][data-col="${s.col}"]`);
    if (th) th.classList.add(s.dir === 1 ? 'sort-asc' : 'sort-desc');
  }
}

export function initSortHeaders(tableId, renderFn, { paginate = true } = {}) {
  document.querySelectorAll(`th[data-table="${tableId}"][data-col]`).forEach(th => {
    th.classList.add('sortable');
    th.addEventListener('click', () => {
      const s = _sortState[tableId] || (_sortState[tableId] = { col: null, dir: 1 });
      const col = th.dataset.col;
      if (s.col === col) s.dir *= -1;
      else { s.col = col; s.dir = 1; }
      applySortIndicator(tableId);
      if (_pageState[tableId]) _pageState[tableId].page = 0;
      const rows = getFiltered(tableId);
      if (paginate) renderPaged(tableId, rows, renderFn);
      else renderFn(rows);
    });
  });
  applySortIndicator(tableId);
}

// ── Pagination ────────────────────────────────────────────────────────────────

export const PAGE_SIZE  = 50;
export const _pageState = {}; // tableId → { page }

// Render the current page from cached data; pagination must not refetch.
export function renderPaged(tableId, fullData, renderFn, pageSize = PAGE_SIZE) {
  if (!_pageState[tableId]) _pageState[tableId] = { page: 0 };
  const state = _pageState[tableId];
  const totalPages = Math.max(1, Math.ceil(fullData.length / pageSize));
  if (state.page >= totalPages) state.page = totalPages - 1;
  if (state.page < 0) state.page = 0;
  const start = state.page * pageSize;
  renderFn(fullData.slice(start, start + pageSize));
  renderPaginationControls(tableId, state.page, totalPages, fullData.length, () => renderPaged(tableId, fullData, renderFn, pageSize));
}

export function renderPaginationControls(tableId, page, totalPages, total, onChange) {
  const el = document.getElementById(`${tableId}-pagination`);
  if (!el) return;
  if (totalPages <= 1) { el.innerHTML = ''; return; }
  el.innerHTML =
    `<button class="btn" id="${tableId}-page-prev"${page === 0 ? ' disabled' : ''}>&larr; Prev</button>` +
    `<span aria-live="polite">Page ${page + 1} of ${totalPages} (${total.toLocaleString()} total)</span>` +
    `<button class="btn" id="${tableId}-page-next"${page >= totalPages - 1 ? ' disabled' : ''}>Next &rarr;</button>`;
  document.getElementById(`${tableId}-page-prev`)?.addEventListener('click', () => { if (_pageState[tableId]) _pageState[tableId].page = page - 1; onChange(page - 1); });
  document.getElementById(`${tableId}-page-next`)?.addEventListener('click', () => { if (_pageState[tableId]) _pageState[tableId].page = page + 1; onChange(page + 1); });
}

export function moderatorBadge(value) { return value ? renderRoleBadge('moderator') : ''; }

export function squireBadge(value) { return value ? renderRoleBadge('squire') : ''; }
