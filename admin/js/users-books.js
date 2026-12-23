import { formatDisplayDateTime } from '/js/core/date-format.js';
import { coverThumbnailUrl } from '/js/covers/thumbnail.js';
// User/book drill-down views and the shared gift dialog.

import {
  api, el, badge, mkBtn, mkEditBtn, appendCell, emptyRow, mkLevelCell, mkJobLevelCell, mkGeoCell, addMetaItem, addStatCard,
  fmtDate, fmtDateTime, fmtBytes, pdfUrl, esc, adminBadge, authorBadge, contributorBadge, moderatorBadge, squireBadge,
  daysInactiveClass, fmtDaysInactive, flashSaved, showAlert, showConfirm,
  storeData, getSorted, getFiltered, foldForSearch, naturalCompare, naturalCompareByName, _tableData,
  setSearchFields, wireTableSearch, initSortHeaders, renderPaged, setRowFilter, renderPaginationControls, _sortState, applySortIndicator, _pageState,
} from './core.js';
import { loadAll, loadStats } from './dashboard.js';
import { openEditor } from './editor.js';
import { prepareBookEditor, prepareUserEditor } from './editor-layout.js';

let _userEditor = null;
let _bookEditor = null;
let _bookEditGeneration = 0;
let _openingBookEditor = false;
let _openingUserEditor = false;
prepareUserEditor();
prepareBookEditor();
document.getElementById('user-edit-form').style.display = 'none';
document.getElementById('user-edit-form').lastElementChild.classList.add('admin-editor-actions');
document.getElementById('book-edit-form').lastElementChild.classList.add('admin-editor-actions');

function populateUserEditForm(user) {
  document.getElementById('ue-username').value = user.username;
  document.getElementById('ue-display-name').value = user.display_name || '';
  document.getElementById('ue-password').value = '';
  document.getElementById('ue-email').value = user.email || '';
  document.getElementById('ue-public-profile').checked = !!user.public_profile;
  document.getElementById('ue-hide-feed').checked = !!user.hide_from_feed;
  document.getElementById('ue-display-name-row').style.display = user.is_author ? 'block' : 'none';
  document.getElementById('ue-status').textContent = '';
  document.getElementById('ue-error').style.display = 'none';
}

async function editAdminUser(userId) {
  if (_openingUserEditor || _userEditor?.dialog.open) return;
  _openingUserEditor = true;
  try {
    const { user } = await api('GET', `/api/admin/users/${userId}?metadata=1`);
    _currentUserId = userId;
    populateUserEditForm(user);
    openUserEditor();
  } catch (error) { showAlert(error.message || 'Could not load the editor.'); }
  finally { _openingUserEditor = false; }
}

function openUserEditor() {
  const form = document.getElementById('user-edit-form');
  document.getElementById('ue-error').style.display = 'none';
  document.getElementById('ue-status').textContent = '';
  document.getElementById('ue-password').value = '';
  const controls = [...form.querySelectorAll('input')];
  const original = controls.map(input => ({ input, value: input.value, checked: input.checked }));
  _userEditor = openEditor({
    title: `Edit Player: ${document.getElementById('ue-username').value}`,
    content: form,
    actions: form.lastElementChild,
    onClose: () => {
      original.forEach(({ input, value, checked }) => { input.value = value; input.checked = checked; });
      document.getElementById('ue-password').value = '';
      _userEditor = null;
    },
  });
  _userEditor.userId = _currentUserId;
}

function openBookEditor() {
  if (!_bookDetailData) return;
  _populateBookEditForm(_bookDetailData);
  _bookEditor = openEditor({
    title: `Edit ${_bookDetailData.is_container ? 'Anthology' : 'Book'}: ${_bookDetailData.name}`,
    content: document.getElementById('book-edit-form'),
    actions: document.getElementById('book-edit-form').lastElementChild,
    isDirty: () => !!(_pendingAdminPdf || _pendingAdminCover || _removeAdminPdf || _removeAdminCover),
    focus: '#bef-name',
    onClose: () => { _pendingAdminPdf = null; _pendingAdminCover = null; _bookEditor = null; },
  });
  _bookEditor.bookId = _bookDetailData.id;
  _bookEditor.data = _bookDetailData;
}

export async function editAdminBook(bookId) {
  if (_openingBookEditor || _bookEditor?.dialog.open) return;
  _openingBookEditor = true;
  try {
    const data = await api('GET', `/api/admin/books/${bookId}/stats?metadata=1`, undefined, { session: true });
    _currentBookId = bookId;
    _bookDetailData = data;
    openBookEditor();
  } catch (error) { showAlert(error.message || 'Could not load the editor.'); }
  finally { _openingBookEditor = false; }
}

// ── Gift modal ────────────────────────────────────────────────────────────────

let _giftBookId     = null;
let _giftSourceId   = null;
let _giftSugIdx     = -1;

const _giftInput = document.getElementById('gift-input');
const _giftSugs  = document.getElementById('gift-suggestions');
const _giftStat  = document.getElementById('gift-status');

function _setGiftStatus(msg, type) {
  _giftStat.textContent = msg;
  _giftStat.className   = type || '';
}

function _hideSuggestions() {
  _giftSugs.style.display = 'none';
  _giftSugs.innerHTML = '';
  _giftSugIdx = -1;
}

function _showSuggestions(matches) {
  _giftSugs.innerHTML = '';
  _giftSugIdx = -1;
  if (!matches.length) { _hideSuggestions(); return; }
  matches.forEach((u, i) => {
    const item = document.createElement('div');
    item.className   = 'gift-sug-item';
    item.textContent = u.username;
    item.addEventListener('mousedown', e => {
      e.preventDefault();
      _giftInput.value = u.username;
      _hideSuggestions();
      _setGiftStatus('', '');
    });
    _giftSugs.appendChild(item);
  });
  _giftSugs.style.display = 'block';
}

_giftInput.addEventListener('input', () => {
  const q = foldForSearch(_giftInput.value.trim());
  _setGiftStatus('', '');
  if (!q) { _hideSuggestions(); return; }
  const users = _tableData['users'] || [];
  const matches = users.filter(u => foldForSearch(u.username).includes(q)).slice(0, 8);
  _showSuggestions(matches);
});

_giftInput.addEventListener('keydown', e => {
  const items = _giftSugs.querySelectorAll('.gift-sug-item');
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    _giftSugIdx = Math.min(_giftSugIdx + 1, items.length - 1);
    items.forEach((el, i) => el.classList.toggle('active', i === _giftSugIdx));
    if (items[_giftSugIdx]) _giftInput.value = items[_giftSugIdx].textContent;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    _giftSugIdx = Math.max(_giftSugIdx - 1, -1);
    items.forEach((el, i) => el.classList.toggle('active', i === _giftSugIdx));
    if (_giftSugIdx >= 0 && items[_giftSugIdx]) _giftInput.value = items[_giftSugIdx].textContent;
  } else if (e.key === 'Escape') {
    _hideSuggestions();
  } else if (e.key === 'Enter') {
    _hideSuggestions();
    _submitGift();
  }
});

_giftInput.addEventListener('blur', () => { setTimeout(_hideSuggestions, 150); });

function showGiftModal(bookId, bookName, sourceUserId) {
  _giftBookId   = bookId;
  _giftSourceId = sourceUserId || null;
  document.getElementById('gift-book-name').textContent = bookName;
  _giftInput.value = '';
  _setGiftStatus('', '');
  _hideSuggestions();
  document.getElementById('gift-overlay').classList.add('active');
  setTimeout(() => _giftInput.focus(), 50);
}

async function _submitGift() {
  const username = _giftInput.value.trim();
  if (!username) { _setGiftStatus('Enter a username.', 'error'); return; }
  const users  = _tableData['users'] || [];
  const usernameFold = foldForSearch(username);
  const target = users.find(u => foldForSearch(u.username) === usernameFold);
  if (!target) { _setGiftStatus(`Player "${username}" not found. Open the Players tab first if needed.`, 'error'); return; }
  if (target.id === _giftSourceId) { _setGiftStatus('Source and target are the same player.', 'error'); return; }
  _setGiftStatus('', '');
  try {
    await api('POST', `/api/admin/books/${_giftBookId}/gift`, { sourceUserId: _giftSourceId, targetUserId: target.id });
    _setGiftStatus(`Gifted to ${target.username}.`, 'ok');
    setTimeout(() => {
      document.getElementById('gift-overlay').classList.remove('active');
      _giftBookId = _giftSourceId = null;
    }, 1200);
  } catch (e) {
    _setGiftStatus(e.message || 'Error gifting book.', 'error');
  }
}

document.getElementById('gift-ok').addEventListener('click', _submitGift);
document.getElementById('gift-cancel').addEventListener('click', () => {
  _hideSuggestions();
  document.getElementById('gift-overlay').classList.remove('active');
  _giftBookId = _giftSourceId = null;
});

// ── Navigation ────────────────────────────────────────────────────────────────

let _backCtx       = null;
let _currentUserId = null;
let _currentBookId = null;
let _detailGeneration = 0;

export function showView(name) {
  ++_detailGeneration;
  ++_userBooksRequest;
  clearTimeout(_userBooksSearchTimer);
  document.getElementById('user-books-body').removeAttribute('aria-busy');
  document.getElementById('view-main').style.display = name === 'main' ? '' : 'none';
  document.getElementById('view-user').style.display = name === 'user' ? '' : 'none';
  document.getElementById('view-book').style.display = name === 'book' ? '' : 'none';
}

document.getElementById('user-back-btn').addEventListener('click', () => {
  document.getElementById('user-gift-gc-row').style.display = 'none';
  showView('main'); loadAll();
});

document.getElementById('ue-save').addEventListener('click', async () => {
  if (!_userEditor || _userEditor.dialog.getAttribute('aria-busy') === 'true') return;
  const editor = _userEditor;
  const status  = document.getElementById('ue-status');
  const errEl   = document.getElementById('ue-error');
  const body = {
    username:      document.getElementById('ue-username').value.trim(),
    displayName:   document.getElementById('ue-display-name').value.trim() || null,
    password:      document.getElementById('ue-password').value,
    email:         document.getElementById('ue-email').value.trim(),
    publicProfile: document.getElementById('ue-public-profile').checked,
    hideFeed:      document.getElementById('ue-hide-feed').checked,
  };
  status.textContent = 'Saving…';
  errEl.style.display = 'none';
  editor.setBusy(true);
  try {
    await api('POST', `/api/admin/users/${editor.userId}/edit`, body);
    document.getElementById('ue-password').value = '';
    status.textContent = 'Saved';
    editor.setBusy(false);
    editor.close();
    if (document.getElementById('view-user').style.display !== 'none') {
      await loadUserDetail(editor.userId);
    } else {
      await loadUsers();
    }
  } catch (err) {
    status.textContent = '';
    errEl.textContent = err.message || 'Error saving';
    errEl.style.display = '';
  } finally { editor.setBusy(false); }
});

document.getElementById('ue-cancel').addEventListener('click', () => {
  _userEditor?.requestClose();
});
document.getElementById('book-back-btn').addEventListener('click', () => {
  if (_backCtx && _backCtx.view === 'user') loadUserDetail(_backCtx.userId);
  else { showView('main'); loadAll(); }
});
export function refreshCurrentView({ background = false } = {}) {
  if (background && (document.querySelector('dialog[open], #confirm-overlay.active')
    || document.activeElement?.matches('textarea, table select, [contenteditable="true"]'))) return;
  if (document.getElementById('view-book').style.display !== 'none') {
    return loadBookDetail(_currentBookId, _backCtx);
  }
  if (document.getElementById('view-user').style.display !== 'none') {
    if (background && (document.getElementById('gift-gc-amount').value
      || document.getElementById('gift-gc-message').value
      || document.getElementById('gift-gc-btn').disabled)) return;
    return loadUserDetail(_currentUserId);
  }
  return loadAll({ background });
}
document.getElementById('refresh-btn').addEventListener('click', () => refreshCurrentView());

// ── Main view - Users ─────────────────────────────────────────────────────────

export function renderUsersTable(data) {
  const tbody = document.getElementById('users-body');
  // Use the live column count so empty rows span the whole table.
  const colCount = document.querySelectorAll('#users-table thead th').length;
  const searching = !!document.getElementById('users-search')?.value.trim();
  tbody.innerHTML = '';
  if (!data.length) { emptyRow(tbody, colCount, searching ? 'No players found.' : 'No players yet.'); return; }

  const visible = searching ? data : data.filter(u => daysInactiveClass(u.days_inactive) !== 'act-stale');
  const hidden  = searching ? [] : data.filter(u => daysInactiveClass(u.days_inactive) === 'act-stale');

  for (const u of visible) renderUserRow(tbody, u);

  if (hidden.length) {
    const moreTr = tbody.insertRow();
    const moreTd = moreTr.insertCell();
    moreTd.colSpan = colCount;
    moreTd.style.textAlign = 'center';
    moreTd.style.padding = '10px';
    const moreBtn = mkBtn(`Show ${hidden.length} inactive player${hidden.length !== 1 ? 's' : ''} (31+ days)`, 'btn-info', () => {
      moreTr.remove();
      for (const u of hidden) renderUserRow(tbody, u);
    });
    moreTd.appendChild(moreBtn);
  }
}

function platformUsageLabel({ desktop_minutes = 0, mobile_minutes = 0 }) {
  const total = desktop_minutes + mobile_minutes;
  if (!total) return el('span', 'muted', '-');
  const desktop = Math.round(100 * desktop_minutes / total);
  const label = el('span', 'platform-usage');
  label.append(
    el('span', 'platform-desktop', `${desktop}% desk`),
    ' / ',
    el('span', 'platform-mobile', `${100 - desktop}% mob`),
  );
  return label;
}

function renderUserRow(tbody, u) {
    const tr = tbody.insertRow();

    const nameCell = tr.insertCell();
    const link = el('span', 'link', u.username);
    link.addEventListener('click', () => loadUserDetail(u.id));
    nameCell.appendChild(link);
    link.dataset.tooltip = u.username;
    link._adminProgress = u;
    if (u.is_admin) nameCell.insertAdjacentHTML('beforeend', adminBadge(true));
    if (u.is_author) nameCell.insertAdjacentHTML('beforeend', authorBadge(true));
    if (u.is_contributor) nameCell.insertAdjacentHTML('beforeend', contributorBadge(true));
    if (u.is_moderator) nameCell.insertAdjacentHTML('beforeend', moderatorBadge(true));
    if (u.is_squire) nameCell.insertAdjacentHTML('beforeend', squireBadge(true));

    appendCell(tr, fmtDate(u.created_at), 'muted');
    appendCell(tr, fmtDate(u.last_active), 'muted');

    const daysCell = tr.insertCell();
    daysCell.className = daysInactiveClass(u.days_inactive);
    daysCell.textContent = fmtDaysInactive(u.days_inactive);

    appendCell(tr, badge(u.book_count, 'badge-blue'));

    const runsCell    = appendCell(tr, u.runs    || 0, 'muted');
    const activeCell  = appendCell(tr, u.active  || 0, 'muted');
    const winsCell    = appendCell(tr, u.wins    || 0, 'muted');
    const deathsCell  = appendCell(tr, u.deaths  || 0, 'muted');
    const battlesCell = appendCell(tr, u.battles || 0, 'muted');
    const simsCell = appendCell(tr, (u.simBattlesFought || 0).toLocaleString('en-US'), 'muted');
    if (u.runs    > 0) runsCell.style.color    = '#f5a623';
    if (u.active  > 0) activeCell.style.color  = '#60a5fa';
    if (u.wins    > 0) winsCell.style.color    = '#4ade80';
    if (u.deaths  > 0) deathsCell.style.color  = '#f87171';
    if (u.battles > 0) battlesCell.style.color = '#fb923c';
    if (u.simBattlesFought > 0) simsCell.style.color = '#fb923c';

    const earnedCell = tr.insertCell();
    if (u.coinsEarned > 0) {
      earnedCell.innerHTML = `<span style="color:#f59e0b;font-variant-numeric:tabular-nums">${u.coinsEarned.toLocaleString()}</span>`;
    } else {
      earnedCell.textContent = '-';
      earnedCell.className = 'muted';
    }

    const spentCell = tr.insertCell();
    if (u.coinsSpent > 0) {
      spentCell.innerHTML = `<span style="color:#f87171;font-variant-numeric:tabular-nums">${u.coinsSpent.toLocaleString()}</span>`;
    } else {
      spentCell.textContent = '-';
      spentCell.className = 'muted';
    }

    const giftedCell = tr.insertCell();
    if (u.adminGiftedCoins > 0) {
      giftedCell.innerHTML = `<span style="color:#a78bfa;font-variant-numeric:tabular-nums">${u.adminGiftedCoins.toLocaleString()}</span>`;
    } else {
      giftedCell.textContent = '-';
      giftedCell.className = 'muted';
    }

    const luckyCell = tr.insertCell();
    if (u.luckyClaimed > 0) {
      luckyCell.innerHTML = `<span style="color:#f59e0b;font-variant-numeric:tabular-nums">${u.luckyClaimed.toLocaleString('en-US')}</span>`;
    } else {
      luckyCell.textContent = '-';
      luckyCell.className = 'muted';
    }

    appendCell(tr, badge(u.session_count, u.session_count > 0 ? 'badge-green' : 'badge-grey'));

    const locTd = tr.insertCell();
    const locEl = mkGeoCell(u.active_country || u.last_country, u.active_country ? u.active_city : u.last_city);
    if (locEl) locTd.appendChild(locEl); else locTd.textContent = '-';
    locTd.style.fontSize = '0.85rem';

    const platformTd = tr.insertCell();
    platformTd.appendChild(platformUsageLabel(u));
    platformTd.style.fontSize = '0.85rem';

    const group = el('div', 'btn-group');
    group.appendChild(mkEditBtn(() => editAdminUser(u.id)));
    group.appendChild(mkBtn('Clear sessions', 'btn-warn',   () => confirmClearSessions(u.id, u.username)));
    group.appendChild(mkBtn('Impersonate', 'btn-info', async () => {
      const r = await fetch(`/api/admin/users/${u.id}/impersonate`, { method: 'POST' });
      const { url } = await r.json();
      window.open(url, '_blank');
    }));
    if (!u.is_protected) {
      if (u.locked_until) {
        group.appendChild(mkBtn('Unlock', 'btn-info', async () => {
          await api('POST', `/api/admin/users/${u.id}/unlock`);
          loadUsers();
        }));
      } else {
        group.appendChild(mkBtn('Lock', 'btn-danger', () => {
          showConfirm(`Lock ${u.username}? They will not be able to log in until unlocked.`, async () => {
            await api('POST', `/api/admin/users/${u.id}/lock`);
            loadUsers();
          });
        }));
      }
      if (!u.is_author && !u.is_contributor) {
        group.appendChild(mkBtn('Delete', 'btn-danger', () => confirmDeleteUser(u.id, u.username)));
      }
    }
    appendCell(tr, group);
}

function renderLockedTable(users, now) {
  const locked = users.filter(u => u.locked_until);
  const section = document.getElementById('locked-section');
  const tbody   = document.getElementById('locked-body');
  section.style.display = locked.length ? '' : 'none';
  tbody.innerHTML = '';
  if (!locked.length) return;
  for (const u of locked) {
    const tr = tbody.insertRow();
    const nameCell = tr.insertCell();
    const link = el('span', 'link', u.username);
    link.addEventListener('click', () => loadUserDetail(u.id));
    nameCell.appendChild(link);
    requestAnimationFrame(() => { if (link.scrollWidth > link.clientWidth) link.dataset.tooltip = u.username; });

    const isHard = u.locked_until === -1;
    appendCell(tr, isHard ? 'Gamemaster lock' : 'Auto (failed attempts)', isHard ? '' : 'muted');

    const detailCell = tr.insertCell();
    if (isHard) {
      detailCell.textContent = 'Requires admin unlock';
      detailCell.style.color = '#f87171';
    } else {
      const minsLeft = Math.max(0, Math.ceil((u.locked_until - now) / 60));
      detailCell.textContent = minsLeft > 0 ? `${minsLeft} min remaining` : 'Expired (will clear on next login)';
      detailCell.className = 'muted';
    }

    appendCell(tr, u.failed_login_attempts || 0, 'muted');

    const group = el('div', 'btn-group');
    group.appendChild(mkEditBtn(() => editAdminUser(u.id)));
    group.appendChild(mkBtn('Unlock', 'btn-info', async () => {
      await api('POST', `/api/admin/users/${u.id}/unlock`);
      loadUsers();
    }));
    appendCell(tr, group);
  }
}

export async function loadUsers() {
  const meta = document.getElementById('users-meta');
  try {
    const now   = Date.now() / 1000;
    const users = await api('GET', '/api/admin/users');
    for (const u of users) {
      u.days_inactive = u.last_active ? Math.floor((now - u.last_active) / 86400) : null;
      u.coinsSpent    = u.nonTradeCoinsSpent ?? u.coinsSpent ?? 0;
    }
    meta.textContent = `${users.length} player${users.length !== 1 ? 's' : ''}`;
    storeData('users', users);
    renderUsersTable(getFiltered('users'));
    renderLockedTable(users, now);
  } catch (e) { meta.textContent = 'Error loading players.'; console.error(e); }
}

// ── Main view - Books ─────────────────────────────────────────────────────────

export function renderBooksTable(data) {
  const tbody = document.getElementById('books-body');
  tbody.innerHTML = '';
  if (!data.length) { emptyRow(tbody, 8, 'No books yet.'); return; }

  for (const b of data) {
    const tr = tbody.insertRow();
    const nameCell = tr.insertCell();
    const link = el('span', 'link', b.name);
    link.addEventListener('click', () => loadBookDetail(b.id, null));
    nameCell.appendChild(link);

    appendCell(tr, b.owner,          'muted');
    appendCell(tr, b.total_sections, 'muted');
    const winsCell    = appendCell(tr, b.wins    || 0, 'muted');
    const deathsCell  = appendCell(tr, b.deaths  || 0, 'muted');
    const battlesCell = appendCell(tr, b.battles || 0, 'muted');
    if (b.wins    > 0) winsCell.style.color    = '#4ade80';
    if (b.deaths  > 0) deathsCell.style.color  = '#f87171';
    if (b.battles > 0) battlesCell.style.color = '#fb923c';
    appendCell(tr, fmtDate(b.updated_at), 'muted');
    const actions = el('div', 'btn-group');
    actions.appendChild(mkEditBtn(() => editAdminBook(b.id)));
    actions.appendChild(mkBtn('Delete', 'btn-danger', () => confirmDeleteBook(b.id, b.name, null)));
    appendCell(tr, actions);
  }
}

export async function loadBooks() {
  const meta = document.getElementById('books-meta');
  try {
    const books = await api('GET', '/api/admin/books');
    meta.textContent = `${books.length} book${books.length !== 1 ? 's' : ''}`;
    storeData('books', books);
    renderPaged('books', getFiltered('books'), renderBooksTable);
  } catch (e) { meta.textContent = 'Error loading books.'; console.error(e); }
}

// ── User detail view ──────────────────────────────────────────────────────────

export function renderUserBooksTable(data, userId) {
  const tbody = document.getElementById('user-books-body');
  tbody.innerHTML = '';
  if (!data.length) { emptyRow(tbody, 10, 'No books yet.'); return; }

  for (const b of data) {
    const tr = tbody.insertRow();
    const nameCell = tr.insertCell();
    const link = el('span', 'link', b.name);
    link.addEventListener('click', () => loadBookDetail(b.id, { view: 'user', userId }));
    nameCell.appendChild(link);

    appendCell(tr, b.total_sections, 'muted');
    appendCell(tr, b.mapped,         'muted');
    appendCell(tr, b.discovered,     'muted');
    const runsCell    = appendCell(tr, b.playthroughs || 0, 'muted');
    const winsCell    = appendCell(tr, b.wins         || 0, 'muted');
    const deathsCell  = appendCell(tr, b.deaths       || 0, 'muted');
    const battlesCell = appendCell(tr, b.battles      || 0, 'muted');
    if (b.playthroughs > 0) runsCell.style.color    = '#f5a623';
    if (b.wins         > 0) winsCell.style.color    = '#4ade80';
    if (b.deaths       > 0) deathsCell.style.color  = '#f87171';
    if (b.battles      > 0) battlesCell.style.color = '#fb923c';
    appendCell(tr, fmtDate(b.updated_at), 'muted');
    const actCell = tr.insertCell();
    actCell.style.cssText = 'white-space:nowrap';
    actCell.appendChild(mkEditBtn(() => editAdminBook(b.id)));
    actCell.appendChild(document.createTextNode('\u00a0'));
    actCell.appendChild(mkBtn('Watch', 'btn-watch', () => window.open(`/admin/watch?userId=${userId}&bookId=${b.id}`, '_blank')));
    actCell.appendChild(document.createTextNode('\u00a0'));
    actCell.appendChild(mkBtn('Gift', 'btn-info', () => showGiftModal(b.id, b.name, userId)));
    actCell.appendChild(document.createTextNode('\u00a0'));
    actCell.appendChild(mkBtn('Delete', 'btn-danger', () => confirmDeleteBook(b.id, b.name, userId)));
  }
}

let _userBooksPage = 0;
let _userBooksRequest = 0;
_sortState.ubooks = { col: 'updated_at', dir: -1 };
function fetchUserBooks(userId) {
  const sort = _sortState.ubooks;
  const params = new URLSearchParams({ page: _userBooksPage, pageSize: 50,
    query: document.getElementById('ubooks-search').value.trim(), sort: sort.col,
    dir: sort.dir === 1 ? 'asc' : 'desc' });
  return api('GET', `/api/admin/users/${userId}?${params}`);
}
function renderUserBooksPage(books, pagination, userId) {
  _userBooksPage = pagination.page;
  renderUserBooksTable(books, userId);
  renderPaginationControls('ubooks', pagination.page, Math.max(1, Math.ceil(pagination.total / pagination.pageSize)),
    pagination.total, page => { _userBooksPage = page; loadUserBooksPage(); });
}
async function loadUserBooksPage() {
  const generation = ++_userBooksRequest;
  const userId = _currentUserId;
  const body = document.getElementById('user-books-body');
  body.setAttribute('aria-busy', 'true');
  try {
    const result = await fetchUserBooks(userId);
    if (generation !== _userBooksRequest || userId !== _currentUserId) return;
    renderUserBooksPage(result.books, result.pagination, userId);
  } catch (error) {
    if (generation === _userBooksRequest) showAlert('Could not load books. Use Refresh to retry.');
  } finally { if (generation === _userBooksRequest) body.removeAttribute('aria-busy'); }
}
let _userBooksSearchTimer;
const userBooksSearch = document.getElementById('ubooks-search');
userBooksSearch.addEventListener('input', () => {
  clearTimeout(_userBooksSearchTimer);
  ++_userBooksRequest;
  document.getElementById('ubooks-search-clear').style.display = userBooksSearch.value ? 'inline-block' : 'none';
  _userBooksSearchTimer = setTimeout(() => { _userBooksPage = 0; loadUserBooksPage(); }, 200);
});
document.getElementById('ubooks-search-clear').addEventListener('click', () => {
  clearTimeout(_userBooksSearchTimer);
  userBooksSearch.value = '';
  document.getElementById('ubooks-search-clear').style.display = 'none';
  _userBooksPage = 0;
  loadUserBooksPage();
  userBooksSearch.focus();
});

export async function loadUserDetail(userId, edit = false) {
  if (edit && (_openingUserEditor || _userEditor?.dialog.open)) return;
  if (edit) _openingUserEditor = true;
  const refreshingAccount = _currentUserId === userId && document.getElementById('view-user').style.display !== 'none';
  const metaBar = document.getElementById('user-meta-bar');
  if (_currentUserId !== userId) {
    _userBooksPage = 0;
    document.getElementById('ubooks-search').value = '';
    document.getElementById('ubooks-search-clear').style.display = 'none';
  }
  ++_userBooksRequest;
  _currentUserId = userId;
  _backCtx = { view: 'main' };
  showView('user');
  const detailRequest = _detailGeneration;
  const libraryRequest = _userBooksRequest;
  document.getElementById('ubooks-pagination').replaceChildren();

  document.getElementById('user-crumb').textContent     = '…';
  if (!refreshingAccount) metaBar.replaceChildren();
  document.getElementById('user-action-bar').innerHTML  = '';
  document.getElementById('user-books-body').innerHTML  = '';
  document.getElementById('gift-gc-amount').value  = '';
  document.getElementById('gift-gc-message').value = '';
  document.getElementById('gift-gc-status').textContent = '';
  document.getElementById('gift-gc-supply').textContent = '';
  document.getElementById('user-gift-gc-row').style.display = 'flex';
  async function refreshGcSupply() {
    try {
      const s = await api('GET', '/api/admin/gc-supply');
      document.getElementById('s-admin-gc-earned').textContent = s.earned;
      document.getElementById('s-admin-gc-avail').textContent  = s.available;
      document.getElementById('gift-gc-supply').textContent = `(${s.available} available)`;
    } catch (_) {}
  }
  refreshGcSupply();
  document.getElementById('gift-gc-btn').onclick = async () => {
    const amount = parseInt(document.getElementById('gift-gc-amount').value);
    const message = document.getElementById('gift-gc-message').value.trim() || null;
    const status = document.getElementById('gift-gc-status');
    if (!amount || amount < 1) { status.style.color = '#f87171'; status.textContent = 'Enter a valid amount.'; return; }
    try {
      document.getElementById('gift-gc-btn').disabled = true;
      const r = await api('POST', `/api/admin/users/${userId}/gift-gc`, { amount, message });
      status.style.color = '#4ade80';
      status.textContent = `Gifted ${amount} GC. New balance: ${r.balance}`;
      document.getElementById('gift-gc-amount').value = '';
      refreshGcSupply();
    } catch (e) {
      status.style.color = '#f87171';
      status.textContent = e.message?.includes('Insufficient') ? 'Not enough admin GC.' : 'Failed.';
    }
    document.getElementById('gift-gc-btn').disabled = false;
  };
  document.getElementById('user-books-meta').textContent = '';

  try {
    const { user, books, totals, bookCount, createdCount, pagination } = await fetchUserBooks(userId);
    if (userId !== _currentUserId || detailRequest !== _detailGeneration) return;

    document.getElementById('user-crumb').innerHTML = esc(user.username) + adminBadge(user.is_admin) + authorBadge(user.is_author) + contributorBadge(user.is_contributor) + moderatorBadge(user.is_moderator) + squireBadge(user.is_squire)
      + (user.display_name ? ` <span style="color:#6b7280;font-size:0.82rem;font-weight:400">(${esc(user.display_name)})</span>` : '');

    populateUserEditForm(user);

    const openCurrencies = new Set(
      Array.from(metaBar.querySelectorAll('details[data-currency][open]'), panel => panel.dataset.currency),
    );
    metaBar.replaceChildren();
    // Use permanent ledger totals, not the live per-book breakdown.
    const totalRuns    = totals.runs;
    const totalWins    = totals.wins;
    const totalDeaths  = totals.deaths;
    const totalBattles = totals.battles;

    addMetaItem(metaBar, 'Joined', fmtDate(user.created_at));
    const booksMeta = el('div', 'meta-item');
    booksMeta.appendChild(el('div', 'label', 'Books'));
    const booksVal = document.createElement('div');
    booksVal.className = 'value';
    booksVal.style.cssText = 'display:flex;align-items:baseline;gap:0.35rem';
    const booksN = el('span', '', String(bookCount));
    booksVal.appendChild(booksN);
    if (createdCount > 0) {
      const createdSpan = el('span', '', `(${createdCount} created)`);
      createdSpan.style.cssText = 'font-size:0.75rem;color:#60a5fa';
      booksVal.appendChild(createdSpan);
    }
    booksMeta.appendChild(booksVal);
    metaBar.appendChild(booksMeta);
    addMetaItem(metaBar, 'Sessions', user.session_count);

    const runsMeta = el('div', 'meta-item');
    runsMeta.appendChild(el('div', 'label', 'Runs'));
    const runsVal = document.createElement('div');
    runsVal.className = 'value';
    runsVal.style.cssText = 'display:flex;align-items:baseline;gap:0.35rem';
    const runsN = el('span', '', totalRuns.toLocaleString());
    runsN.style.color = totalRuns > 0 ? '#f5a623' : '';
    const winsN = el('span', '', `${totalWins.toLocaleString()}W`);
    winsN.style.cssText = 'font-size:0.75rem;color:#4ade80';
    const deathsN = el('span', '', `${totalDeaths.toLocaleString()}L`);
    deathsN.style.cssText = 'font-size:0.75rem;color:#f87171';
    const battlesN = el('span', '', `${totalBattles.toLocaleString()}B`);
    battlesN.style.cssText = 'font-size:0.75rem;color:#fb923c';
    runsVal.appendChild(runsN);
    if (totalRuns > 0) { runsVal.appendChild(winsN); runsVal.appendChild(deathsN); if (totalBattles > 0) runsVal.appendChild(battlesN); }
    runsMeta.appendChild(runsVal);
    metaBar.appendChild(runsMeta);
    const locMeta = el('div', 'meta-item');
    locMeta.appendChild(el('div', 'label', 'Location'));
    const locVal = document.createElement('div');
    locVal.className = 'value';
    const locEl = mkGeoCell(user.active_country || user.last_country, user.active_country ? user.active_city : user.last_city);
    if (locEl) { locVal.style.fontSize = '0.9rem'; locVal.appendChild(locEl); }
    else locVal.textContent = '-';
    locMeta.appendChild(locVal);
    metaBar.appendChild(locMeta);
    const platformMeta = el('div', 'meta-item');
    platformMeta.appendChild(el('div', 'label', 'Platform'));
    const platformVal = el('div', 'value');
    platformVal.appendChild(platformUsageLabel(user));
    platformVal.style.fontSize = '0.9rem';
    platformMeta.appendChild(platformVal);
    metaBar.appendChild(platformMeta);
    const lvlMeta = el('div', 'meta-item');
    lvlMeta.appendChild(el('div', 'label', 'Level'));
    const lvlVal = document.createElement('div');
    lvlVal.className = 'value';
    lvlVal.appendChild(mkLevelCell(user));
    if (user.xp > 0) {
      const xpText = document.createElement('div');
      xpText.style.cssText = 'font-size:0.7rem;color:#6b7280;margin-top:2px;white-space:nowrap';
      xpText.textContent = user.nextLevelXp
        ? `${user.xp.toLocaleString()} / ${user.nextLevelXp.toLocaleString()} XP`
        : `${user.xp.toLocaleString()} XP`;
      lvlVal.appendChild(xpText);
    }
    lvlMeta.appendChild(lvlVal);
    metaBar.appendChild(lvlMeta);

    const jobMeta = el('div', 'meta-item');
    jobMeta.appendChild(el('div', 'label', 'Job Level'));
    jobMeta.appendChild(mkJobLevelCell(user));
    const jobProgress = el('div', 'muted');
    const nextJobXp = 1000*(user.jobLevel+1)*(user.jobLevel+2)/2;
    jobProgress.textContent = `${user.jobXp.toLocaleString()} / ${nextJobXp.toLocaleString()} Job XP`;
    jobMeta.appendChild(jobProgress);
    metaBar.appendChild(jobMeta);

    const currencies = el('div', 'user-shop-purchases user-currency-grid');
    const currencyColumns = new Map();
    function currencyTable(headers, rows) {
      const table = el('table', 'data-table');
      const head = el('thead', ''), heading = el('tr', '');
      for (const text of headers) heading.appendChild(el('th', '', text));
      head.appendChild(heading); table.appendChild(head);
      const body = el('tbody', '');
      for (const values of rows) {
        const row = el('tr', '');
        for (const value of values) appendCell(row, String(value));
        body.appendChild(row);
      }
      table.appendChild(body);
      const wrap = el('div', 'table-wrap');
      wrap.appendChild(table);
      return wrap;
    }
    for (const [currency, title, prefix, rewards] of [
      ['rubies', 'Diamonds', 'ruby', user.diamondWalletRewards || []],
      ['diamonds', 'Rubies', 'diamond', user.diamondRewards || []],
      ['emeralds', 'Emeralds', 'emerald', user.emeraldRewards || []],
    ]) {
      const panel = el('details', `user-trade-history user-trade-history--${currency}`);
      panel.dataset.currency = title.toLowerCase();
      panel.open = openCurrencies.has(panel.dataset.currency);
      panel.appendChild(el('summary', '', title));
      const column = el('div', 'user-currency-column');
      panel.appendChild(column);
      column.appendChild(currencyTable(['Balance', 'Earned', 'Sold', 'Bought', `GC per ${prefix === 'diamond' ? 'ruby' : prefix === 'ruby' ? 'diamond' : 'emerald'}`], [
        ['Balance', 'Earned', 'Exchanged', 'Bought', 'ExchangeRate'].map(key =>
          Number(user[`${key === 'ExchangeRate' ? prefix : currency}${key}`] || 0).toLocaleString()),
      ]));
      const sources = user.crystalRewardSources?.[title.toLowerCase()];
      if (sources) {
        column.appendChild(el('div', 'label', 'Lifetime reward sources'));
        column.appendChild(currencyTable(['Source', 'Earned'], sources.map(reward =>
          [reward.source, Number(reward.amount).toLocaleString('en-US')])));
      }
      const history = el('div', 'user-currency-rewards');
      const identified = user.crystalRewardHistory?.[title.toLowerCase()] || [];
      history.appendChild(el('div', 'label', 'Recent identified rewards'));
      if (identified.length) {
        history.appendChild(currencyTable(['Source', 'Item', 'Date'], identified.map(reward =>
          [reward.source, reward.name, formatDisplayDateTime(reward.timestamp, { seconds: true })])));
      } else {
        history.appendChild(el('p', 'user-trade-empty', 'No identified rewards yet.'));
      }
      if (currency === 'rubies') {
        history.appendChild(el('p', 'user-trade-empty', 'Companions show the latest claim per type. Earlier repeat-claim dates were not retained.'));
      }
      history.appendChild(el('div', 'label', 'Recent wallet gains'));
      if (rewards.length) {
        const rows = rewards.map(reward => {
          const date = formatDisplayDateTime(reward.created_at * 1000, { seconds: true });
          let gain = {};
          try { gain = JSON.parse(reward.payload); } catch (_) {}
          return [Number(gain.amount || 0).toLocaleString(), Number(gain.balance || 0).toLocaleString(), date];
        });
        history.appendChild(currencyTable(['Earned', 'Balance after', 'Date'], rows));
      } else {
        history.appendChild(el('p', 'user-trade-empty', 'No recorded rewards yet.'));
      }
      column.appendChild(history);
      currencies.appendChild(panel);
      currencyColumns.set(currency, column);
    }
    const purchases = user.shopPurchases || [];
    if (purchases.length) {
      const shopMeta = el('div', 'meta-item user-shop-purchases user-refund-details');
      shopMeta.appendChild(el('div', 'label', 'Coin Shop Purchases'));
      const wrap = el('div', 'table-wrap');
      const table = el('table', '');
      table.innerHTML = '<thead><tr><th>Upgrade</th><th>Bought</th><th>Purchased bonus</th><th>Refund</th></tr></thead><tbody></tbody>';
      const labels = {
        xp_boost: ['XP Boost', n => `+${(n * 0.1).toFixed(1)}% XP`],
        heartbeat_xp: ['Heartbeat XP', n => `+${(n * 0.1).toFixed(1)} XP`],
        gc_chance: ['Lucky Coin Chance', n => `+${(n * 0.01).toFixed(2)}%`],
        gc_mint: ['Coin Mint', n => `+${(n * 0.1).toFixed(1)}%`],
        diamond_dig: ['Ruby Digging', n => `+${(n * 0.1).toFixed(1)}%`],
        undo: ['Extra Undo', n => `+${n} undo slots`],
        fast_travel: ['Fast Travel', n => `+${n} fast travel slots`],
      };
      for (const purchase of purchases) {
        const { id, count, refundOne, refundAll } = purchase;
        if (!labels[id]) continue;
        const [label, effect] = labels[id];
        const row = el('tr', '');
        appendCell(row, label); appendCell(row, String(count)); appendCell(row, effect(count));
        const actions = el('div', 'btn-group');
        const refund = (all, value) => showConfirm(
          `Refund ${all ? 'all ' + count : 'one'} ${label} ${all ? 'purchases' : 'purchase'} for ${user.username}? Refunds ${value} GC.`
            + (id === 'gc_mint' ? ' Its bonus on past XP is removed too, so the net balance change may be smaller.' : ''),
          async () => {
            await api('POST', `/api/admin/users/${user.id}/refund`, { item: id, ...(all ? { all: true } : {}) });
            await loadUserDetail(user.id);
            loadStats();
          }, { label: all ? 'Refund all' : 'Refund', variant: all ? 'danger' : 'warn' });
        actions.appendChild(mkBtn(`Refund 1 (${refundOne} GC)`, 'btn-warn', () => refund(false, refundOne)));
        if (count > 1) actions.appendChild(mkBtn(`Refund all (${refundAll} GC)`, 'btn-danger', () => refund(true, refundAll)));
        const cell = el('td', ''); cell.appendChild(actions); row.appendChild(cell);
        table.querySelector('tbody').appendChild(row);
      }
      wrap.appendChild(table); shopMeta.appendChild(wrap); metaBar.appendChild(shopMeta);
    }

    // Lock status in meta bar
    if (user.locked_until) {
      const now = Math.floor(Date.now() / 1000);
      let lockLabel;
      if (user.locked_until === -1) {
        lockLabel = 'Gamemaster locked';
      } else {
        const minsLeft = Math.ceil((user.locked_until - now) / 60);
        lockLabel = `Temp locked (${minsLeft}m left)`;
      }
      const lockItem = el('div', 'meta-item');
      lockItem.innerHTML = `<span class="meta-label">Login</span><span style="color:#f87171">${lockLabel}</span>`;
      metaBar.appendChild(lockItem);
    }
    if (user.failed_login_attempts > 0) {
      addMetaItem(metaBar, 'Failed logins', user.failed_login_attempts);
    }

    // Keep account facts and purchases in separate, aligned tables.
    const overview = el('div', 'account-overview');
    overview.appendChild(el('div', 'label', 'Account details'));
    const overviewWrap = el('div', 'table-wrap');
    const overviewTable = el('table', 'account-summary-table');
    const overviewBody = el('tbody', '');
    for (const item of [...metaBar.children]) {
      if (item.classList.contains('user-shop-purchases')) continue;
      const row = el('tr', '');
      const heading = el('th', '');
      heading.scope = 'row';
      heading.appendChild(item.firstElementChild);
      const value = el('td', '');
      while (item.firstChild) value.appendChild(item.firstChild);
      row.append(heading, value);
      overviewBody.appendChild(row);
      item.remove();
    }
    overviewTable.appendChild(overviewBody);
    overviewWrap.appendChild(overviewTable);
    overview.appendChild(overviewWrap);
    metaBar.prepend(overview);
    for (const [currency, label, items] of [
      ['rubies', 'Diamond trades', user.rubyTrades || []],
      ['diamonds', 'Ruby trades', user.diamondTrades || []],
      ['emeralds', 'Emerald trades', user.emeraldTrades || []],
    ]) {
      const history = el('details', `user-trade-history user-trade-history--${currency}`);
      history.appendChild(el('summary', '', label));
      if (items.length) {
        history.appendChild(el('div', 'user-trade-limit', 'Latest 20 trades'));
        const table = el('table', 'data-table');
        const head = el('thead', ''), heading = el('tr', '');
        const singular = currency === 'rubies' ? 'diamond' : currency === 'diamonds' ? 'ruby' : 'emerald';
        for (const text of ['Trade', currency === 'rubies' ? 'Diamonds' : currency === 'diamonds' ? 'Rubies' : 'Emeralds', `GC per ${singular}`, 'GC', 'Date']) {
          heading.appendChild(el('th', '', text));
        }
        head.appendChild(heading); table.appendChild(head);
        const body = el('tbody', '');
        for (const item of items) {
          const row = el('tr', '');
          for (const value of [item.direction === 'buy' ? 'Buy' : 'Sell',
            item[currency].toLocaleString(), item.rate.toLocaleString(), item.gold_coins.toLocaleString(),
            formatDisplayDateTime(item.created_at * 1000, { seconds: true })]) appendCell(row, value);
          body.appendChild(row);
        }
        table.appendChild(body);
        const wrap = el('div', 'table-wrap');
        wrap.appendChild(table); history.appendChild(wrap);
      } else {
        history.appendChild(el('p', 'user-trade-empty', 'No trades yet.'));
      }
      currencyColumns.get(currency).appendChild(history);
    }
    metaBar.appendChild(currencies);

    const actionBar = document.getElementById('user-action-bar');
    actionBar.appendChild(mkEditBtn(openUserEditor));
    actionBar.appendChild(mkBtn('Clear sessions', 'btn-warn', () => confirmClearSessions(user.id, user.username)));
    {
      const authorLabel = user.is_author ? 'Remove Fateweaver' : 'Mark as Fateweaver';
      actionBar.appendChild(mkBtn(authorLabel, user.is_author ? 'btn-warn' : 'btn-info', async () => {
        await api('POST', `/api/admin/users/${user.id}/author`, { isAuthor: !user.is_author });
        loadUserDetail(user.id);
      }));
      const contribLabel = user.is_contributor ? 'Remove Pathmaker' : 'Mark as Pathmaker';
      actionBar.appendChild(mkBtn(contribLabel, user.is_contributor ? 'btn-warn' : 'btn-info', async () => {
        await api('POST', `/api/admin/users/${user.id}/contributor`, { isContributor: !user.is_contributor });
        loadUserDetail(user.id);
      }));
      actionBar.appendChild(mkBtn(user.is_moderator ? 'Remove Lorekeeper' : 'Mark as Lorekeeper', user.is_moderator ? 'btn-warn' : 'btn-info', async () => {
        await api('POST', `/api/admin/users/${user.id}/moderator`, { isModerator: !user.is_moderator });
        loadUserDetail(user.id);
      }));
      if (Object.hasOwn(user, 'is_squire')) {
        actionBar.appendChild(mkBtn(user.is_squire ? 'Remove Squire' : 'Mark as Squire', user.is_squire ? 'btn-warn' : 'btn-info', async () => {
          await api('POST', `/api/admin/users/${user.id}/squire`, { isSquire: !user.is_squire });
          loadUserDetail(user.id);
        }));
      }
    }
    if (!user.is_protected) {
      if (user.locked_until) {
        actionBar.appendChild(mkBtn('Unlock', 'btn-info', async () => {
          await api('POST', `/api/admin/users/${user.id}/unlock`);
          loadUserDetail(user.id);
        }));
      } else {
        actionBar.appendChild(mkBtn('Lock', 'btn-danger', () => {
          showConfirm(`Lock ${user.username}? They will not be able to log in until unlocked.`, async () => {
            await api('POST', `/api/admin/users/${user.id}/lock`);
            loadUserDetail(user.id);
          });
        }));
      }
      if (!user.is_author && !user.is_contributor) {
        actionBar.appendChild(mkBtn('Delete player', 'btn-danger', () => confirmDeleteUser(user.id, user.username)));
      }
    }

    document.getElementById('user-books-meta').textContent =
      `${bookCount} book${bookCount !== 1 ? 's' : ''}`;
    if (libraryRequest === _userBooksRequest) renderUserBooksPage(books, pagination, user.id);
    if (edit) openUserEditor();
  } catch (e) { document.getElementById('user-books-meta').textContent = 'Could not load account. Use Refresh to retry.'; console.error('User detail:', e); }
  finally { if (edit) _openingUserEditor = false; }
}

// ── Book detail view ──────────────────────────────────────────────────────────

export function renderPtsTable(data) {
  const tbody = document.getElementById('book-pts-body');
  tbody.innerHTML = '';
  if (!data.length) { emptyRow(tbody, 6, 'No playthroughs yet.'); return; }

  for (const pt of data) {
    const tr = tbody.insertRow();
    appendCell(tr, `Run ${pt.index}`);
    const uCell = tr.insertCell();
    const uLink = el('span', 'link', pt.username);
    uLink.addEventListener('click', () => loadUserDetail(pt.owner_id));
    uCell.appendChild(uLink);
    appendCell(tr, pt.pathLength,  'muted');
    appendCell(tr, pt.lastSection, 'muted');
    appendCell(tr, fmtDateTime(pt.lastActionAt), 'muted');

    const resultCell = tr.insertCell();
    if (!pt.completed)
      resultCell.appendChild(badge('In progress', 'badge-amber'));
    else if (pt.result === 'death')
      resultCell.appendChild(badge('Lost ✝', 'badge-red'));
    else if (pt.result === 'success')
      resultCell.appendChild(badge('Victory ★', 'badge-green'));
    else if (pt.result === 'battle')
      resultCell.appendChild(badge('Battle Death ⚔', 'badge-amber'));
    else
      resultCell.appendChild(badge('Completed', 'badge-grey'));
  }
}

let _bookDetailData  = null;
let _pendingAdminPdf = null;
let _pendingAdminCover = null;
let _removeAdminPdf = false;
let _removeAdminCover = false;

function _populateBookEditForm(d) {
  const generation = ++_bookEditGeneration;
  document.getElementById('bef-name').value           = d.name || '';
  document.getElementById('bef-sections').value       = d.total_sections || '';
  document.getElementById('bef-max-section').value = d.max_section_number ?? d.total_sections ?? '';
  document.getElementById('bef-discoverable').value   = d.discoverable_sections ?? '';
  document.getElementById('bef-isbn').value           = d.isbn || '';
  document.getElementById('bef-asin').value           = d.asin || '';
  document.getElementById('bef-issn').value           = d.issn || '';
  document.getElementById('bef-pages').value          = d.pages || '';
  document.getElementById('bef-authors').value        = d.authors || '';
  document.getElementById('bef-description').value    = d.description || '';
  document.getElementById('bef-public').checked       = !!d.is_public;
  document.getElementById('bef-nsfw').checked         = !!d.is_nsfw;
  document.getElementById('bef-container').checked    = !!d.is_container;
  document.getElementById('bef-series').value         = d.series_name || '';
  document.getElementById('bef-series-num').value     = d.series_number || '';
  document.getElementById('bef-order').value          = d.book_order != null ? d.book_order : '';
  document.getElementById('bef-error').textContent    = '';
  document.getElementById('bef-pdf-file').value       = '';
  document.getElementById('bef-cover-file').value     = '';
  document.getElementById('bef-pdf-name').textContent = '';
  _pendingAdminPdf   = null;
  _pendingAdminCover = null;
  _removeAdminPdf = false;
  _removeAdminCover = false;

  // Populate series datalist
  api('GET', '/api/admin/series').then(series => {
    if (generation !== _bookEditGeneration || !_bookEditor) return;
    const dl = document.getElementById('bef-series-list');
    dl.replaceChildren(...[...series].sort(naturalCompareByName).map(s => new Option(s.name, s.name)));
  }).catch(() => {});

  // Preserve the current association even if the catalog fetch fails or is slow.
  const parentSelect = document.getElementById('bef-parent');
  parentSelect.replaceChildren(new Option('- None -', ''));
  if (d.parent_book_id != null) {
    parentSelect.append(new Option(`Anthology #${d.parent_book_id}`, String(d.parent_book_id), true, true));
  }
  // Populate parent anthology dropdown
  api('GET', '/api/admin/anthologies').then(books => {
    if (generation !== _bookEditGeneration || !_bookEditor) return;
    const sel = document.getElementById('bef-parent');
    const selected = sel.value;
    const options = [new Option('- None -', '')];
    [...books]
      .filter(b => b.id !== d.id)
      .sort(naturalCompareByName)
      .forEach(b => {
        const o = document.createElement('option');
        o.value = b.id; o.textContent = b.name;
        if (String(b.id) === selected) o.selected = true;
        options.push(o);
      });
    if (selected && !options.some(option => option.value === selected)) {
      options.push(new Option(`Anthology #${selected}`, selected, true, true));
    }
    sel.replaceChildren(...options);
    sel.value = selected;
  }).catch(() => {});

  // Cover
  const coverImg    = document.getElementById('bef-cover-img');
  const coverPh     = document.getElementById('bef-cover-ph');
  const coverRemove = document.getElementById('bef-cover-remove');
  coverPh.textContent = 'No cover';
  if (d.cover_path) {
    coverImg.src           = coverThumbnailUrl(`/covers/${d.cover_path}`);
    coverImg.style.display = 'block';
    coverPh.style.display  = 'none';
    coverRemove.style.display = '';
  } else {
    coverImg.src           = '';
    coverImg.style.display = 'none';
    coverPh.style.display  = '';
    coverRemove.style.display = 'none';
  }

  // PDF
  const pdfLink   = document.getElementById('bef-pdf-link');
  const pdfRemove = document.getElementById('bef-pdf-remove');
  if (d.pdf_path) {
    pdfLink.href        = pdfUrl(d.pdf_path);
    pdfLink.textContent = d.pdf_size ? `PDF (${fmtBytes(d.pdf_size)})` : 'Current PDF';
    pdfLink.style.display   = '';
  } else {
    pdfLink.removeAttribute('href');
    pdfLink.style.display   = 'none';
  }
  pdfRemove.style.display = d.hasPdfAttachment ? '' : 'none';

}

document.getElementById('book-edit-btn').addEventListener('click', () => {
  openBookEditor();
});

document.getElementById('bef-cancel').addEventListener('click', () => {
  _bookEditor?.requestClose();
});

// Cover upload
document.getElementById('bef-cover-btn').addEventListener('click', () => {
  document.getElementById('bef-cover-file').value = '';
  document.getElementById('bef-cover-file').click();
});
document.getElementById('bef-cover-file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  _pendingAdminCover = file;
  _removeAdminCover = false;
  const reader = new FileReader();
  const generation = _bookEditGeneration;
  reader.onload = ev => {
    if (generation !== _bookEditGeneration || !_bookEditor || _pendingAdminCover !== file) return;
    const img = document.getElementById('bef-cover-img');
    const ph  = document.getElementById('bef-cover-ph');
    img.src = ev.target.result;
    img.style.display = 'block';
    ph.style.display  = 'none';
    document.getElementById('bef-cover-remove').style.display = '';
  };
  reader.readAsDataURL(file);
});
document.getElementById('bef-cover-remove').addEventListener('click', () => {
  if (!_currentBookId || !_bookEditor) return;
    const img = document.getElementById('bef-cover-img');
    const ph  = document.getElementById('bef-cover-ph');
    img.src = ''; img.style.display = 'none'; ph.style.display = '';
    document.getElementById('bef-cover-remove').style.display = 'none';
    _pendingAdminCover = null;
    _removeAdminCover = !!_bookEditor.data.cover_path;
    ph.textContent = _removeAdminCover ? 'Removed on save' : 'No cover';
});

// PDF upload
document.getElementById('bef-pdf-btn').addEventListener('click', () => {
  document.getElementById('bef-pdf-file').value = '';
  document.getElementById('bef-pdf-file').click();
});
document.getElementById('bef-pdf-file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 256 * 1024 * 1024) {
    document.getElementById('bef-error').textContent = 'PDF is too large (maximum 256 MB).';
    e.target.value = '';
    return;
  }
  _pendingAdminPdf = file;
  _removeAdminPdf = false;
  document.getElementById('bef-pdf-remove').style.display = '';
  document.getElementById('bef-pdf-name').textContent = file.name;
});
document.getElementById('bef-pdf-remove').addEventListener('click', () => {
  if (!_currentBookId || !_bookEditor) return;
    document.getElementById('bef-pdf-link').style.display   = 'none';
    document.getElementById('bef-pdf-remove').style.display = 'none';
    document.getElementById('bef-pdf-name').textContent = _bookEditor.data.hasPdfAttachment ? 'Removed on save' : '';
    _pendingAdminPdf = null;
    _removeAdminPdf = !!_bookEditor.data.hasPdfAttachment;
});

document.getElementById('bef-save').addEventListener('click', async () => {
  if (!_bookEditor || _bookEditor.dialog.getAttribute('aria-busy') === 'true') return;
  const editor = _bookEditor;
  const errEl    = document.getElementById('bef-error');
  const name     = document.getElementById('bef-name').value.trim();
  const isContainer = document.getElementById('bef-container').checked;
  const sections = isContainer ? 0 : parseInt(document.getElementById('bef-sections').value, 10);
  if (!name || (!isContainer && !(sections >= 1))) { errEl.textContent = 'Name and sections are required.'; return; }
  const maxRaw = document.getElementById('bef-max-section').value.trim();
  const maxSectionNumber = isContainer || !maxRaw ? null : Number(maxRaw);
  if (maxSectionNumber != null && (!Number.isSafeInteger(maxSectionNumber) || maxSectionNumber < sections)) { errEl.textContent = 'Highest section number must be a whole number at least total sections.'; return; }
  const discoverableInput = document.getElementById('bef-discoverable').value.trim();
  const discoverable = isContainer || !discoverableInput ? null : Number(discoverableInput);
  if (discoverable != null && (!Number.isInteger(discoverable) || discoverable < 1 || discoverable > sections)) {
    errEl.textContent = 'Discoverable sections must be a whole number between 1 and total sections.';
    return;
  }
  errEl.textContent = '';
  editor.setBusy(true);
  try {
    // Upload cover if pending
    if (_pendingAdminCover) {
      const buf = await _pendingAdminCover.arrayBuffer();
      const cr = await fetch(`/api/books/${editor.bookId}/cover`, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: buf,
      });
      if (!cr.ok) { errEl.textContent = 'Cover upload failed.'; return; }
      _pendingAdminCover = null;
    }

    // Save metadata
    const r = await fetch(`/api/books/${editor.bookId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        total_sections:  sections,
        max_section_number: maxSectionNumber,
        discoverable_sections: discoverable,
        isbn:            document.getElementById('bef-isbn').value.trim() || null,
        asin:            document.getElementById('bef-asin').value.trim() || null,
        issn:            document.getElementById('bef-issn').value.trim() || null,
        pages:           parseInt(document.getElementById('bef-pages').value, 10) || null,
        authors:         document.getElementById('bef-authors').value.trim() || null,
        description:     document.getElementById('bef-description').value.trim() || null,
        is_public:       document.getElementById('bef-public').checked,
        is_container:    isContainer ? 1 : 0,
        series_name:     document.getElementById('bef-series').value.trim() || null,
        series_number:   document.getElementById('bef-series-num').value.trim() || null,
        parent_book_id:  parseInt(document.getElementById('bef-parent').value, 10) || null,
        book_order:      document.getElementById('bef-order').value.trim() === '' ? null : parseInt(document.getElementById('bef-order').value, 10),
      }),
    });
    if (!r.ok) { const j = await r.json(); errEl.textContent = j.error || 'Save failed.'; return; }

    if (document.getElementById('bef-nsfw').checked !== !!editor.data.is_nsfw) {
      const response = await fetch(`/api/admin/books/${editor.bookId}/nsfw`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isNsfw: document.getElementById('bef-nsfw').checked }),
      });
      if (!response.ok) { errEl.textContent = 'Could not save NSFW classification.'; return; }
      editor.data.is_nsfw = document.getElementById('bef-nsfw').checked;
    }

    // Upload PDF if pending
    if (_pendingAdminPdf) {
      const buf = await _pendingAdminPdf.arrayBuffer();
      const pr = await fetch(`/api/books/${editor.bookId}/pdf`, {
        method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: buf,
      });
      if (!pr.ok) {
        let msg = `PDF upload failed (${pr.status})`;
        try { const j = await pr.json(); if (j.error) msg += `: ${j.error}`; } catch {}
        errEl.textContent = msg; return;
      }
      _pendingAdminPdf = null;
    }

    if (_removeAdminCover) {
      const response = await fetch(`/api/books/${editor.bookId}/cover/delete`, { method: 'POST' });
      if (!response.ok) throw new Error('Details saved, but cover removal failed. Try Save again.');
      _removeAdminCover = false;
      editor.data.cover_path = null;
    }
    if (_removeAdminPdf) {
      const response = await fetch(`/api/books/${editor.bookId}/pdf`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Details saved, but PDF removal failed. Try Save again.');
      _removeAdminPdf = false;
      editor.data.pdf_path = null;
      editor.data.hasPdfAttachment = false;
    }

    editor.setBusy(false);
    editor.close();
    if (document.getElementById('view-book').style.display !== 'none') {
      await loadBookDetail(editor.bookId, _backCtx);
      flashSaved(document.getElementById('book-edit-saved'));
    } else if (document.getElementById('view-user').style.display !== 'none') {
      await loadUserDetail(_currentUserId);
    } else {
      await loadAll();
    }
  } catch (e) { errEl.textContent = 'Error: ' + e.message; }
  finally { editor.setBusy(false); }
});

export async function loadBookDetail(bookId, backCtx, edit = false) {
  _currentBookId = bookId;
  _backCtx = backCtx;
  showView('book');
  const detailRequest = _detailGeneration;

  document.getElementById('book-back-btn').textContent    = '←';
  document.getElementById('book-crumb').innerHTML          = '';
  document.getElementById('book-stats-grid').innerHTML     = '';
  document.getElementById('book-pts-body').innerHTML       = '';
  document.getElementById('book-edit-form').style.display  = 'none';
  document.getElementById('book-edit-btn').style.display   = '';
  document.getElementById('book-pdf-open-btn').style.display = 'none';
  document.getElementById('book-meta-bar').innerHTML        = '';
  document.getElementById('book-pts-meta').textContent     = '';
  document.getElementById('book-ratings-body').innerHTML   = '';
  document.getElementById('book-ratings-meta').textContent = '';

  try {
    const d = await api('GET', `/api/admin/books/${bookId}/stats`, undefined, { session: true });
    if (bookId !== _currentBookId || detailRequest !== _detailGeneration) return;

    document.getElementById('book-back-btn').textContent =
      backCtx && backCtx.view === 'user' ? `← ${d.owner}` : '← Books';

    _bookDetailData = d;

    const crumb = document.getElementById('book-crumb');
    const ownerLink = el('span', 'link', d.owner);
    ownerLink.addEventListener('click', () => loadUserDetail(d.owner_id));
    crumb.appendChild(ownerLink);
    crumb.appendChild(document.createTextNode(' / '));
    crumb.appendChild(el('strong', null, d.name));

    // Meta bar
    const metaBar = document.getElementById('book-meta-bar');

    // Cover thumbnail
    if (d.cover_path) {
      const coverWrap = document.createElement('div');
      coverWrap.style.cssText = 'flex-shrink:0;align-self:center';
      const coverImg = document.createElement('img');
      coverImg.src = coverThumbnailUrl(`/covers/${d.cover_path}`);
      coverImg.alt = d.name;
      coverImg.style.cssText = 'width:72px;height:96px;object-fit:cover;border-radius:5px;border:1px solid #374151;display:block';
      coverWrap.appendChild(coverImg);
      metaBar.appendChild(coverWrap);
    }

    const metaFields = document.createElement('div');
    metaFields.style.cssText = 'display:flex;gap:2.5rem;flex-wrap:wrap;align-items:flex-start';
    if (d.authors)     addMetaItem(metaFields, 'Author(s)', d.authors);
    if (d.isbn)        addMetaItem(metaFields, 'ISBN',      d.isbn);
    if (d.asin)        addMetaItem(metaFields, 'ASIN',      d.asin);
    if (d.issn)        addMetaItem(metaFields, 'ISSN',      d.issn);
    if (d.pages)       addMetaItem(metaFields, 'Pages',     d.pages);
    addMetaItem(metaFields, 'Public', d.is_public ? 'Yes' : 'No');
    const pdfOpenBtn = document.getElementById('book-pdf-open-btn');
    if (d.pdf_path) {
      pdfOpenBtn.href = pdfUrl(d.pdf_path);
      pdfOpenBtn.style.display = '';
    } else {
      pdfOpenBtn.removeAttribute('href');
      pdfOpenBtn.style.display = 'none';
    }
    if (d.description) addMetaItem(metaFields, 'Description', d.description);
    metaBar.appendChild(metaFields);

    const grid = document.getElementById('book-stats-grid');
    addStatCard(grid, 'Total Sections', d.total_sections);
    addStatCard(grid, 'Mapped',         d.mapped);
    addStatCard(grid, 'Discovered',     d.discovered);
    addStatCard(grid, 'Total Runs',     d.totalPts);
    addStatCard(grid, 'In Progress',    d.inProgress);
    addStatCard(grid, 'Losses',          d.deaths);
    addStatCard(grid, 'Victories',      d.victories);

    document.getElementById('book-pts-meta').textContent =
      `${d.totalPts} run${d.totalPts !== 1 ? 's' : ''}`;

    // Add sort key for result column
    for (const pt of d.playthroughs) {
      pt.resultOrder = !pt.completed ? 0 : pt.result === 'death' ? 1 : 2;
    }

    storeData('pts', d.playthroughs);
    renderPaged('pts', getFiltered('pts'), renderPtsTable);

    loadBookRatings(bookId);
    if (edit) openBookEditor();
  } catch (e) { console.error('Book detail:', e); }
}

export async function loadBookRatings(bookId) {
  const generation = _detailGeneration;
  const tbody = document.getElementById('book-ratings-body');
  const meta  = document.getElementById('book-ratings-meta');
  try {
    const ratings = await api('GET', `/api/admin/books/${bookId}/ratings`);
    if (generation !== _detailGeneration || bookId !== _currentBookId) return;
    meta.textContent = `${ratings.length} vote${ratings.length !== 1 ? 's' : ''}`;
    tbody.innerHTML = '';
    if (!ratings.length) { emptyRow(tbody, 4, 'No ratings yet.'); return; }
    for (const r of ratings) {
      const tr = tbody.insertRow();
      const uCell = tr.insertCell();
      const uLink = el('span', 'link', r.username);
      uLink.addEventListener('click', () => loadUserDetail(r.user_id));
      uCell.appendChild(uLink);
      appendCell(tr, r.rating % 1 === 0 ? r.rating.toFixed(1) : r.rating, 'muted');
      appendCell(tr, fmtDateTime(r.updated_at), 'muted');
      const actCell = tr.insertCell();
      const delBtn = mkBtn('Delete', 'btn-danger', () => {
        showConfirm(
          `Delete ${r.username}'s rating of ${r.rating % 1 === 0 ? r.rating.toFixed(1) : r.rating} stars?`,
          async () => {
            await api('DELETE', `/api/admin/books/${bookId}/ratings/${r.user_book_id}`);
            loadBookRatings(bookId);
          }
        );
      });
      actCell.appendChild(delBtn);
    }
  } catch (e) { console.error('Book ratings:', e); }
}

// ── Confirm actions ───────────────────────────────────────────────────────────

function confirmClearSessions(id, username) {
  showConfirm(
    `Clear all sessions for "${username}"? They will be logged out of all devices.`,
    async () => {
      await api('POST', `/api/admin/users/${id}/clear-sessions`);
      if (document.getElementById('view-user').style.display !== 'none')
        loadUserDetail(id);
      else
        loadAll();
    },
    { label: 'Clear', variant: 'warn' },
  );
}

function confirmDeleteUser(id, username) {
  showConfirm(
    `Delete player "${username}"? This permanently removes the account and all their books.`,
    async () => {
      await api('DELETE', `/api/admin/users/${id}`);
      showView('main'); loadAll();
    },
    { label: 'Delete', variant: 'danger' },
  );
}

export function confirmDeleteBook(id, name, returnUserId) {
  showConfirm(
    `Delete "${name}"? All progress and run history will be lost.`,
    async () => {
      const res = await fetch(`/api/admin/books/${id}`, { method: 'DELETE' });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (r?.error === 'has_readers') {
          const who = r.names?.join(', ') || '';
          showAlert(`Cannot delete - ${r.count} reader(s) still have this book: ${who}. Remove it from their libraries first.`);
        } else {
          showAlert(`Delete failed: ${r?.error || res.status}`);
        }
        return;
      }
      if (returnUserId) loadUserDetail(returnUserId);
      else { showView('main'); loadAll(); }
    },
    { label: 'Delete', variant: 'danger' },
  );
}

// ── Self-wiring (sort headers + Books search) ─────────────────────────────────

initSortHeaders('users', renderUsersTable, { paginate: false });
initSortHeaders('books',  renderBooksTable);
document.querySelectorAll('th[data-table="ubooks"][data-col]').forEach(th => {
  th.classList.add('sortable');
  th.addEventListener('click', () => {
    const sort = _sortState.ubooks;
    sort.dir = sort.col === th.dataset.col ? -sort.dir : 1;
    sort.col = th.dataset.col;
    applySortIndicator('ubooks');
    _userBooksPage = 0;
    loadUserBooksPage();
  });
});
applySortIndicator('ubooks');
initSortHeaders('pts',    renderPtsTable);

setSearchFields('users', ['username', 'display_name']);
wireTableSearch('users', 'users-search', 'users-search-clear', renderUsersTable, { paginate: false });

setSearchFields('books', ['name', 'owner']);
wireTableSearch('books', 'books-search', 'books-search-clear', renderBooksTable);

// Compose the missing-PDF filter with the table pipeline.
const _booksPdfFilterSel = document.getElementById('books-pdf-filter');
setRowFilter('books', b => _booksPdfFilterSel?.value !== 'missing' || !b.pdf_path);
_booksPdfFilterSel?.addEventListener('change', () => {
  if (_pageState.books) _pageState.books.page = 0;
  renderPaged('books', getFiltered('books'), renderBooksTable);
});

setSearchFields('pts', ['username', 'lastSection']);
wireTableSearch('pts', 'pts-search', 'pts-search-clear', renderPtsTable);
