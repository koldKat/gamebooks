// Mobile reading/navigation and run lifecycle; manual outcomes remain available.
// Avoid desktop play/reading imports; pass lifecycle hooks to separate dialogs.

import {
  state, loadState, saveState, apiFetch, getToken, currentBookId,
  currentPlaythrough, currentSection, isTerminal, isValidSecId, parseSecId,
  setViewingPt, viewingPt, currentUserLevel, bonusUndos, bonusFastTravels,
  isSectionMapped,
} from '../../js/core/state.js';
import { canReach, findPathTo } from '../../js/graph.js';
import { sectionLabel } from '../../js/core/section-labels.js';
import { showAlert, showConfirm } from '../../js/ui-helpers/confirm.js';
import { initGraphView, refreshGraph, applyRemotePositions } from './graph-view.js';
import { ensureGraphLibrary } from '../../js/core/graph-library.js';
import { connectRunSync } from './run-sync.js';
import { openNotebook } from './notebook.js';
import { openMobileItems, closeMobileItems, refreshMobileItems } from './items/panel.js';
import { hasSim, openSimForBook } from './battlesim-dispatch.js';
import { showToast } from './toast.js';
import { floatiesEnabled } from '../../js/progression/floaties.js';
import { openNodeContextMenu, hideNodeContextMenu } from './context-menu.js';
import { openFastTravelDialog } from './fast-travel-dialog.js';
import { t } from '../../js/i18n.js';
import { TROPHY_SVG, BROKEN_SHIELD_SVG, terminalHeadingKey } from '../../js/reading/liveread-shared.js';
import { showReadingGate, externalReaderLabel, renderExternalReaderNotice } from '../../js/reading/access.js';
import { renderReadingMatter } from '../../js/reading/content.js';
import { bindReadingHintEntry, bindReadingMapEntry, isReadingMapSection, readingChoices } from '../../js/reading/map-entry.js';
import { bindReadingPreviousEntry } from '../../js/reading/previous-entry.js';
import { bindReadingSourceFlipbooks } from '../../js/reading/source-flipbook.js';
import { mountReadingSourceSheets } from '../../js/reading/source-sheet.js';

let _stopRunSync = null;

// Debounce reward checks by 750ms to allow deferred server awards to land.
// Merge nearby toast deltas instead of overwriting feedback.
let _lastKnownXp     = null;
let _xpFlushTimer    = null;
let _xpToastPending  = 0;
let _xpToastVisibleUntil = 0;
async function _seedXpBaseline() {
  try {
    const res = await apiFetch('/api/profile');
    if (res.ok) _lastKnownXp = (await res.json()).xp ?? null;
  } catch (_) {}
}
function _checkXpReward() {
  if (_lastKnownXp === null || _xpFlushTimer) return;
  _xpFlushTimer = setTimeout(async () => {
    _xpFlushTimer = null;
    try {
      const res = await apiFetch('/api/profile');
      if (!res.ok) return;
      const xp = (await res.json()).xp;
      if (typeof xp === 'number' && xp > _lastKnownXp) {
        const delta = xp - _lastKnownXp;
        _lastKnownXp = xp;
        if (!floatiesEnabled()) return;
        const now = Date.now();
        _xpToastPending = (now < _xpToastVisibleUntil) ? _xpToastPending + delta : delta;
        _xpToastVisibleUntil = now + 2200; // matches toast.js's own display duration
        showToast(t('mobile.xp_toast', { n: _xpToastPending }));
      }
    } catch (_) {}
  }, 750);
}

window.addEventListener('floaties-change', () => {
  if (floatiesEnabled()) return;
  _xpToastPending = 0;
  _xpToastVisibleUntil = 0;
});

function _escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const ICON_TEXT  = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="14" y2="18"/></svg>`;
const ICON_GRAPH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><line x1="7.5" y1="7.5" x2="10.5" y2="16.5"/><line x1="16.5" y1="7.5" x2="13.5" y2="16.5"/></svg>`;
// Three full-length lines (hamburger), distinct from the ragged text-pane icon.
const ICON_MENU  = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`;

function _loadingHtml(label) {
  return `<div class="m-loading">
    <svg class="mlg-graph" viewBox="0 0 32 32">
      <line x1="16" y1="16" x2="6"  y2="7"  stroke="#4b5563" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="16" y1="16" x2="26" y2="7"  stroke="#4b5563" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="16" y1="16" x2="6"  y2="26" stroke="#4b5563" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="16" y1="16" x2="26" y2="26" stroke="#4b5563" stroke-width="1.8" stroke-linecap="round"/>
      <circle class="mlg-node mlg-n1" cx="6"  cy="7"  r="4" fill="#8e44ad" stroke="#6c3483" stroke-width="1.2"/>
      <circle class="mlg-node mlg-n2" cx="26" cy="7"  r="4" fill="#e74c3c" stroke="#c0392b" stroke-width="1.2"/>
      <circle class="mlg-node mlg-n3" cx="6"  cy="26" r="4" fill="#3498db" stroke="#2980b9" stroke-width="1.2"/>
      <circle class="mlg-node mlg-n4" cx="26" cy="26" r="4" fill="#27ae60" stroke="#1e8449" stroke-width="1.2"/>
      <circle class="mlg-center" cx="16" cy="16" r="6" fill="#f5a623" stroke="#c47d00" stroke-width="1.5"/>
    </svg>
    <span>${_escapeHtml(label)}</span>
  </div>`;
}

// Overlay the graph loader separately: vis.Network owns the graph container.
function _hideGraphLoading() {
  const el = document.getElementById('m-graph-loading');
  if (el) el.style.display = 'none';
}

// Pane modes are mutually exclusive toggles, each returning to both when deselected.
let _paneMode = 'both';
function _setPaneMode(mode) {
  const prev = _paneMode;
  _paneMode = mode;
  const panes = document.getElementById('m-panes');
  if (!panes) return;
  panes.classList.toggle('m-text-only', mode === 'text');
  panes.classList.toggle('m-graph-only', mode === 'graph');
  document.getElementById('m-toggle-text-btn')?.classList.toggle('active', mode === 'text');
  document.getElementById('m-toggle-graph-btn')?.classList.toggle('active', mode === 'graph');
  // Refresh after revealing the graph so resize and centering use non-zero dimensions.
  if (prev === 'text' && mode !== 'text') {
    requestAnimationFrame(() => refreshGraph(currentSection()));
  }
}

// Reveal and merge choices on arrival, preserving existing node metadata.
function _commitChoices(sec, choices) {
  const deduped = [...new Set(choices)].sort((a, b) => {
    const av = isValidSecId(a), bv = isValidSecId(b);
    if (av && bv) {
      if (typeof a === 'number' && typeof b === 'number') return a - b;
      if (typeof a === 'number') return -1;
      if (typeof b === 'number') return 1;
      return String(a).localeCompare(String(b));
    }
    if (av) return -1;
    if (bv) return 1;
    return (b === 0 ? 1 : 0) - (a === 0 ? 1 : 0); // 0 (win) before -1 (death)
  });
  const existing = state.graph[sec] || {};
  state.graph[sec] = { choices: deduped };
  if (existing.note)     state.graph[sec].note     = existing.note;
  if (existing.priority) state.graph[sec].priority = existing.priority;
  if (existing.battle)   state.graph[sec].battle   = existing.battle;
  if (existing.color)    state.graph[sec].color    = existing.color;
  if (existing.shape)    state.graph[sec].shape    = existing.shape;
  if (existing.portals)  state.graph[sec].portals  = existing.portals;
  if (existing.showNote) state.graph[sec].showNote = existing.showNote;
  if (existing.manualNavigation) state.graph[sec].manualNavigation = true;
}

// Initialize desktop-compatible run fields; mobile does not instantiate starting-item templates.
function _startPlaythrough(startSec) {
  state.playthroughs.push({
    path: [startSec], completed: false, result: null,
    undosUsed: 0, fastTravelsUsed: 0, startedAt: Date.now(),
    charSheet: { fields: [] },
    inventory: [], equipment: {}, equipmentVisible: {},
    diceState: { count: 2, die: 6, lastResult: null },
    // Keep visited sections permanently even when undo shrinks the live path.
    mVisited: [startSec],
  });
  state.activePtIndex = state.playthroughs.length - 1;
}

// Merge the live path into mVisited on every load, including navigation done on desktop.
function _ensureMVisited(pt) {
  if (!Array.isArray(pt.mVisited)) pt.mVisited = [];
  for (const sec of pt.path) if (!pt.mVisited.includes(sec)) pt.mVisited.push(sec);
  return pt.mVisited;
}

// Check the request generation after each await so stale results cannot replace newer content.
let _showToken = 0;
let _readingViewReadOnly = false;
let _readerSession = 0;

// Cache section responses and prefetch choice targets; reset the cache on each book open.
const _sectionCache = new Map();

function _prefetchChoices(choices) {
  for (const raw of choices || []) {
    // Normalize choice IDs before terminal checks and cache lookups.
    const c = parseSecId(raw);
    if (c === null || isTerminal(c)) continue;
    const key = String(c);
    if (_sectionCache.has(key)) continue;
    // Prefetch is independent of the display generation: stale display requests may still warm the cache.
    apiFetch(`/api/books/${currentBookId}/sections/${encodeURIComponent(c)}`)
      .then(res => res.ok ? res.json() : null)
      .then(data => { if (data) _sectionCache.set(key, data); })
      .catch(() => {});
  }
}

export async function renderReader(mount, book, onBack, { startAtOne = false } = {}) {
  closeMobileItems();
  _stopRunSync?.(); _stopRunSync = null;
  ++_showToken;
  const session = ++_readerSession;
  const authToken = getToken();
  const leave = () => { closeMobileItems(); _stopRunSync?.(); _stopRunSync = null; ++_readerSession; ++_showToken; onBack(); };
  mount.innerHTML = `<div class="m-topbar"><button type="button" id="m-access-back"></button></div><div class="m-top" id="m-access-body"></div>`;
  const back = mount.querySelector('#m-access-back');
  back.textContent = t('mobile.back_home');
  back.addEventListener('click', leave);
  const gateBody = mount.querySelector('#m-access-body');
  const isCurrent = () => authToken === getToken() && session === _readerSession && mount.isConnected;
  const resume = async () => {
    const opening = renderReader(mount, book, onBack, { startAtOne: true });
    const openingSession = _readerSession;
    try {
      await opening;
    } catch (error) {
      if (openingSession !== _readerSession || authToken !== getToken() || !mount.isConnected) return;
      console.warn('Unlocked reader failed to load', error);
      mount.innerHTML = '<div class="m-topbar"><button id="m-access-back"></button></div><div class="m-top"><p id="m-access-error"></p><button id="m-access-retry" class="reading-unlock-button"></button></div>';
      mount.querySelector('#m-access-error').textContent = t('auth.network_error');
      const back = mount.querySelector('#m-access-back');
      back.textContent = t('mobile.back_home');
      back.addEventListener('click', leave);
      const retry = mount.querySelector('#m-access-retry');
      retry.textContent = t('covers.error_retry');
      retry.addEventListener('click', resume);
    }
  };
  let entrySection = 1;
  let sourceLink;
  let sourceOriginalName;
  let externalAccess;
  const locked = await showReadingGate(gateBody, book.id, {
    isCurrent, onUnlock: resume, onCancel: leave, onStartSection: section => { entrySection = section; },
    onAccess: access => {
      sourceLink = access.sourceLink;
      sourceOriginalName = access.sourceOriginalName;
      if (access.externalOnly) externalAccess = access;
    },
  });
  if (!isCurrent() || locked) return;
  _sectionCache.clear();
  if (externalAccess) {
    const link = document.createElement('a');
    link.className = 'm-book-title';
    link.href = sourceLink;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = externalReaderLabel(externalAccess.sourceLanguage);
    back.after(link);
    renderExternalReaderNotice(gateBody, externalAccess);
    return;
  }
  mount.innerHTML = `
    <div class="m-topbar">
      <button id="m-back-btn">${t('mobile.back_home')}</button>
      <button id="m-reading-menu-btn" class="m-pane-toggle-btn" aria-label="${t('liveread.menu')}" style="display:none">${ICON_MENU}</button>
      <a class="m-book-title">${_escapeHtml(book.name)}</a>
      <button id="m-toggle-text-btn" class="m-pane-toggle-btn" aria-label="${t('mobile.text_only')}">${ICON_TEXT}</button>
      <button id="m-toggle-graph-btn" class="m-pane-toggle-btn" aria-label="${t('mobile.graph_only')}">${ICON_GRAPH}</button>
    </div>
    <div class="m-panes" id="m-panes">
      <div id="m-top" class="m-top">${_loadingHtml(t('mobile.loading'))}</div>
      <div class="m-tool-row">
        <button id="m-undo-btn" class="m-tool-btn"></button>
        <button id="m-fasttravel-btn" class="m-tool-btn"></button>
      </div>
      <div class="m-tool-row" id="m-endrun-row">
        <button id="m-win-btn" class="m-tool-btn m-win-btn">${t('runs.victory')}</button>
        <button id="m-loss-btn" class="m-tool-btn m-loss-btn">${t('runs.death')}</button>
        <button id="m-battledeath-btn" class="m-tool-btn m-battledeath-btn">${t('runs.battle_death')}</button>
      </div>
      <div class="m-tool-row" id="m-items-tools">
        <button id="m-notebook-btn" class="m-tool-btn">${t('notes.notebook_title')}</button>
        <button id="m-battlesim-btn" class="m-tool-btn" style="display:none">${t('battlesim.title')}</button>
        <button id="m-equipment-btn" class="m-tool-btn">${t('eq.title')}</button>
        <button id="m-inventory-btn" class="m-tool-btn">${t('inv.title')}</button>
      </div>
      <div id="m-graph-wrap" class="m-graph-wrap">
        <div id="m-graph" class="m-graph"></div>
        <div id="m-graph-loading" class="m-graph-loading">${_loadingHtml(t('mobile.loading_graph'))}</div>
      </div>
    </div>`;
  if (sourceLink) {
    const title = mount.querySelector('.m-book-title');
    title.href = sourceLink;
    title.target = '_blank';
    title.rel = 'noopener noreferrer';
    if (sourceOriginalName) title.dataset.tooltip = sourceOriginalName;
  }
  document.getElementById('m-back-btn').addEventListener('click', () => { _closeReadingMenu(); leave(); });
  document.getElementById('m-reading-menu-btn').addEventListener('click', e => _openReadingMenu(e.currentTarget));
  _initReadingMenu(book.id, isCurrent);
  document.getElementById('m-notebook-btn').addEventListener('click', () => openNotebook(book.id));
  document.getElementById('m-inventory-btn').addEventListener('click', () => openMobileItems('inventory'));
  document.getElementById('m-equipment-btn').addEventListener('click', () => openMobileItems('equipment'));
  document.getElementById('m-undo-btn').addEventListener('click', _undoRun);
  document.getElementById('m-fasttravel-btn').addEventListener('click', () => openFastTravelDialog(_doFastTravel));
  document.getElementById('m-win-btn').addEventListener('click', () =>
    showConfirm(t('mobile.confirm_win'), () => _endPlaythrough('success'), { confirmLabel: t('runs.victory'), danger: false, win: true }));
  document.getElementById('m-loss-btn').addEventListener('click', () =>
    showConfirm(t('mobile.confirm_loss'), () => _endPlaythrough('death'), { confirmLabel: t('runs.death') }));
  document.getElementById('m-battledeath-btn').addEventListener('click', () =>
    showConfirm(t('mobile.confirm_battle_death'), () => {
      // Mark the section as a battle as well as ending the run.
      const sec = currentSection();
      if (sec !== null && !state.graph[sec]?.battle) {
        if (!state.graph[sec]) state.graph[sec] = { choices: [] };
        state.graph[sec].battle = true;
      }
      _endPlaythrough('battle');
    }, { confirmLabel: t('runs.battle_death') }));
  document.getElementById('m-toggle-text-btn').addEventListener('click', () => _setPaneMode(_paneMode === 'text' ? 'both' : 'text'));
  document.getElementById('m-toggle-graph-btn').addEventListener('click', () => _setPaneMode(_paneMode === 'graph' ? 'both' : 'graph'));
  _setPaneMode('both');

  const battlesimBtn = document.getElementById('m-battlesim-btn');
  if (hasSim(book.id)) {
    battlesimBtn.style.display = '';
    battlesimBtn.addEventListener('click', async () => {
      try {
        await openSimForBook(book.id);
      } catch (error) {
        console.warn('Mobile simulator failed to load', error);
        showAlert(t('auth.network_error'));
      }
    });
  }

  // Keep stable hook references for the session's one-time dialog bindings.
  const ctxHooks = { checkXpReward: _checkXpReward, maxFastTravels: _maxFastTravels, doFastTravel: _doFastTravel };
  await ensureGraphLibrary().catch(() => {});
  if (!isCurrent()) return;
  initGraphView(
    document.getElementById('m-graph'),
    sec => _onGraphTap(parseSecId(sec) ?? sec),
    (sec, x, y) => openNodeContextMenu(parseSecId(sec) ?? sec, x, y, ctxHooks),
    hideNodeContextMenu,
  );

  // Clear pending toast rewards between book sessions.
  _xpToastPending = 0;
  _xpToastVisibleUntil = 0;
  _seedXpBaseline();
  await loadState(book.id, { strict: true, isCurrent });
  if (!isCurrent()) return;
  if (!currentPlaythrough() || (startAtOne && currentSection() !== entrySection)) {
    const startSec = startAtOne || !isValidSecId(state.startSection) || String(state.startSection) === '1'
      ? entrySection : state.startSection;
    _startPlaythrough(startSec);
    await saveState();
  } else {
    // Catch up on anything a desktop session did since mobile last saved -
    // see _ensureMVisited's own comment for why this matters.
    _ensureMVisited(currentPlaythrough());
  }
  _updateRunControls();
  await _showSection(currentSection());
  if (!isCurrent()) return;
  _stopRunSync = connectRunSync(book.id, {
    isCurrent,
    onPositions: applyRemotePositions,
    onState: async previous => {
      refreshMobileItems();
      const previousPt = viewingPt || previous.playthroughs[previous.activePtIndex];
      const before = previousPt?.path?.at(-1);
      const updated = previousPt?.startedAt == null ? null : state.playthroughs.find(pt => pt.startedAt === previousPt.startedAt);
      const activeRun = currentPlaythrough();
      const previousActiveRun = previous.playthroughs[previous.activePtIndex];
      const newActiveRun = activeRun && activeRun.startedAt !== previousActiveRun?.startedAt;
      setViewingPt(!newActiveRun && updated?.completed ? updated : null, true);
      const sec = currentSection();
      if (!currentPlaythrough() && updated?.completed) {
        ++_showToken;
        refreshGraph(); _updateRunControls(); _showEndScreen(updated.result);
      } else if ((newActiveRun || sec !== before) && sec != null) await _showSection(sec, { remote: true });
      else { refreshGraph(); _updateRunControls(); }
    },
  });
}

// Match desktop's level-based limits without importing its UI dependencies.
function _maxUndos()       { const lvl = currentUserLevel || 0; return Math.min(10, Math.max(3, Math.floor(lvl / 10))) + Math.min(10, bonusUndos || 0); }
function _maxFastTravels() { const lvl = currentUserLevel || 0; return Math.min(10, Math.max(3, Math.floor(lvl / 10))) + Math.min(10, bonusFastTravels || 0); }

// Keeps the two run-control buttons' label/disabled state in sync with the
// live playthrough - called after every render, undo, and fast travel.
function _updateRunControls() {
  const undoBtn = document.getElementById('m-undo-btn');
  const ftBtn   = document.getElementById('m-fasttravel-btn');
  if (!undoBtn || !ftBtn) return;
  const pt = currentPlaythrough();
  const undosLeft = Math.max(0, _maxUndos() - (pt?.undosUsed || 0));
  const ftLeft     = Math.max(0, _maxFastTravels() - (pt?.fastTravelsUsed || 0));
  undoBtn.textContent = t('runs.undo', { n: undosLeft });
  undoBtn.disabled = !pt || undosLeft <= 0 || pt.path.length <= 1;
  ftBtn.textContent = t('runs.fasttravel', { n: ftLeft });
  ftBtn.disabled = !pt || ftLeft <= 0;
  // Require a started run before recording an outcome.
  const endRow = document.getElementById('m-endrun-row');
  if (endRow) endRow.style.display = (pt && pt.path.length > 0) ? '' : 'none';
}

// Undo past forced nodes; mobile omits portal handling and lets refreshGraph recenter.
function _undoRun() {
  const pt = currentPlaythrough();
  if (!pt) return;
  const used = pt.undosUsed || 0;
  if (used >= _maxUndos() || pt.path.length <= 1) return;
  pt.path.pop();
  while (pt.path.length > 1) {
    const node = state.graph[pt.path[pt.path.length - 1]];
    if (!node || node.choices.length !== 1) break;
    const hasMetadata = node.note || node.priority || node.battle || node.color || node.shape || node.portals || node.showNote || node.manual;
    const wouldAutoNavHere = !isTerminal(node.choices[0]) && !pt.path.includes(node.choices[0]);
    if (hasMetadata && !wouldAutoNavHere) break;
    pt.path.pop();
  }
  pt.undosUsed = used + 1;
  pt.lastActionAt = Date.now();
  saveState();
  const sec = pt.path[pt.path.length - 1];
  _showSection(sec);
}

// Fast travel with manual section entry and four route preferences.
function _doFastTravel(mode, id) {
  const pt = currentPlaythrough();
  if (!pt) return;
  const from = currentSection();
  if (!canReach(from, id)) { showAlert(t('ctx.fasttravel.no_path')); return; }
  const path = findPathTo(from, id, mode);
  if (!path || path.length < 2) { showAlert(t('ctx.fasttravel.no_path')); return; }
  const mVisited = _ensureMVisited(pt);
  for (let i = 1; i < path.length; i++) {
    pt.path.push(path[i]);
    if (!mVisited.includes(path[i])) mVisited.push(path[i]);
  }
  pt.fastTravelsUsed = (pt.fastTravelsUsed || 0) + 1;
  pt.lastActionAt = Date.now();
  saveState();
  document.getElementById('ft-overlay')?.classList.remove('active');
  _showSection(id);
}

async function _showSection(sec, { remote = false } = {}) {
  // Restore text for real navigation; leave text-only mode unchanged.
  if (_paneMode === 'graph') _setPaneMode('both');
  const top = document.getElementById('m-top');
  if (!top) return;
  const token = ++_showToken;

  const cacheKey = String(sec);
  let data = _sectionCache.get(cacheKey);
  if (!data) {
    top.innerHTML = _loadingHtml(t('mobile.loading'));
    let res;
    try {
      res = await apiFetch(`/api/books/${currentBookId}/sections/${encodeURIComponent(sec)}`);
    } catch (_) {
      return;
    }
    if (token !== _showToken) return;

    if (!res.ok) {
      top.innerHTML = `
        <div class="m-notice">
          <p class="m-end">${t('mobile.not_available')}</p>
          <p class="m-manual-hint">${t('mobile.manual_hint')}</p>
        </div>`;
      refreshGraph(sec);
      _hideGraphLoading();
      _updateRunControls();
      return;
    }
    data = await res.json();
    if (token !== _showToken) return;
    _sectionCache.set(cacheKey, data);
  }

  top.innerHTML = data.html;
  mountReadingSourceSheets(top, currentBookId);
  _readingViewReadOnly = false;
  top.scrollTop = 0;
  if (isReadingMapSection(data)) (state.graph[sec] ||= { choices: [] }).manualNavigation = true;
  // Prefetch choice targets while the current section is being read.
  _prefetchChoices(data.choices);
  if (!remote && data.choices?.length) {
    _commitChoices(sec, readingChoices(data, state.graph[sec]?.choices, state.graph[sec]?.manualNavigation));
    // Save again after fetching choices: the earlier navigation save did not contain them.
    saveState();
  }
  // Check rewards for leaf visits too, not only sections with choices.
  if (!remote) _checkXpReward();
  refreshGraph(sec);
  _hideGraphLoading();
  _updateRunControls();

  _bindReadingNavigation(top, token);

  // Show non-section links as bonus prose without changing the graph or run path.
  top.querySelectorAll('a[href^="#"]').forEach(a => {
    const href = a.getAttribute('href').slice(1);
    if (!href) return;
    a.addEventListener('click', e => {
      e.preventDefault();
      if (href.startsWith('section-')) {
        const dest = parseSecId(href.slice('section-'.length));
        if (dest !== null) _navigate(dest);
      } else {
        _showExtra(href);
      }
    });
  });
}

// Graph taps preview mapped sections only; in-text choices perform navigation.
// Long-press Fast Travel is an explicit navigation exception.
function _onGraphTap(sec) {
  // Keep graph-only taps from restoring text and resizing the canvas during a gesture.
  if (_paneMode === 'graph') return;
  // Treat a tap on the current node as reading, not a read-only preview.
  if (sec === currentSection()) { _returnToCurrent(); return; }
  if (isSectionMapped(sec)) _previewSection(sec);
}

function _navigate(sec, fromReference = false) {
  const pt = currentPlaythrough();
  if (!pt) return;
  if (isTerminal(sec)) {
    pt.completed   = true;
    pt.result      = sec === 0 ? 'success' : 'death';
    pt.completedAt = Date.now();
    pt.lastActionAt = Date.now();
    // Retain the completed run as viewingPt so its final path remains visible.
    setViewingPt(pt);
    saveState();
    _checkXpReward();
    refreshGraph(sec);
    _showEndScreen(pt.result);
    return;
  }
  if (fromReference) {
    const from = currentSection();
    if (from === sec) return;
    const choices = state.graph[from]?.choices || [];
    if (!choices.includes(sec)) {
      (state.graph[from] ||= { choices: [] }).manualNavigation = true;
      _commitChoices(from, [...choices, sec]);
    }
  }
  pt.path.push(sec);
  const mVisited = _ensureMVisited(pt);
  if (!mVisited.includes(sec)) mVisited.push(sec);
  pt.lastActionAt = Date.now();
  saveState();
  _showSection(sec);
}

// Manual outcomes cover unnumbered endings and simulated battle deaths.
function _endPlaythrough(result) {
  const pt = currentPlaythrough();
  if (!pt) return;
  const sec = currentSection();
  pt.completed    = true;
  pt.result       = result;
  pt.completedAt  = Date.now();
  pt.lastActionAt = Date.now();
  setViewingPt(pt);
  // A simulated battle loss ends the run, not every future visit to this section.
  if (result !== 'battle' && sec !== null && isValidSecId(sec)) {
    if (!state.graph[sec]) state.graph[sec] = { choices: [] };
    const sentinel = result === 'success' ? 0 : -1;
    if (!state.graph[sec].choices.includes(sentinel)) state.graph[sec].choices.push(sentinel);
  }
  saveState();
  _checkXpReward();
  refreshGraph(sec);
  _showEndScreen(result);
}

// Return from previews/asides to the active section or viewingPt's terminal screen.
function _returnToCurrent() {
  if (!currentPlaythrough() && viewingPt?.completed) _showEndScreen(viewingPt.result);
  else _showSection(currentSection());
}

// Use shared achievement icons/headings; reward toasts already report XP.
function _showEndScreen(result) {
  if (_paneMode === 'graph') _setPaneMode('both'); // see _showSection's own comment
  const top = document.getElementById('m-top');
  if (!top) return;
  ++_showToken; // invalidate any in-flight section fetch
  const win = result === 'success';
  top.innerHTML = `<div class="m-end-achievement m-end-achievement--${win ? 'win' : 'death'}">
    ${win ? TROPHY_SVG : BROKEN_SHIELD_SVG}
    <div class="m-end-heading">${t(terminalHeadingKey(win))}</div>
  </div>`;
  _updateRunControls();
}

async function _showExtra(key, readOnly = false) {
  const top = document.getElementById('m-top');
  if (!top) return;
  const token = ++_showToken;
  const bookId = currentBookId;
  const authToken = getToken();
  const run = currentPlaythrough();
  const sec = currentSection();
  let res;
  try {
    res = await apiFetch(`/api/books/${bookId}/sections/${encodeURIComponent(key)}`);
  } catch (_) {
    return;
  }
  if (token !== _showToken || !res.ok) return;
  const data = await res.json();
  if (token !== _showToken || bookId !== currentBookId || authToken !== getToken()) return;
  top.innerHTML = `${data.html}<p class="m-back-link"><a href="#" id="m-extra-back">${t('mobile.back')}</a></p>`;
  mountReadingSourceSheets(top, currentBookId);
  _readingViewReadOnly = readOnly;
  top.scrollTop = 0;
  _bindReadingNavigation(top, token, readOnly);
  document.getElementById('m-extra-back')?.addEventListener('click', e => {
    e.preventDefault();
    _returnToCurrent();
  });
  top.querySelectorAll('a[href^="#"]').forEach(a => {
    if (a.id === 'm-extra-back') return;
    const href = a.getAttribute('href').slice(1);
    if (!href) return;
    a.addEventListener('click', e => {
      e.preventDefault();
      if (token !== _showToken || bookId !== currentBookId || authToken !== getToken()) return;
      if (href.startsWith('section-')) {
        const dest = parseSecId(href.slice('section-'.length));
        if (dest === null) return;
        if (readOnly) {
          if (isSectionMapped(dest)) _onGraphTap(dest);
        } else if (run && run === currentPlaythrough() && sec === currentSection()) {
          _navigate(dest, true);
        }
      } else {
        _showExtra(href, readOnly);
      }
    });
  });
}

function _bindReadingNavigation(top, token, readOnly = false) {
  bindReadingSourceFlipbooks(top, currentBookId);
  const bookId = currentBookId;
  const authToken = getToken();
  const run = currentPlaythrough();
  const sec = currentSection();
  const options = {
    canNavigate: () => !readOnly && token === _showToken && bookId === currentBookId && authToken === getToken()
      && run != null && run === currentPlaythrough() && sec === currentSection(),
    onNavigate(marker) {
      if (marker > (state.maxSectionNumber ?? state.totalSections)) return;
      (state.graph[sec] ||= { choices: [] }).manualNavigation = true;
      _commitChoices(sec, [...(state.graph[sec]?.choices || []), marker]);
      _navigate(marker);
    },
  };
  bindReadingMapEntry(top, { ...options, currentSection: readOnly ? null : sec, getPath: () => run?.path });
  bindReadingHintEntry(top, options);
  bindReadingPreviousEntry(top, { ...options, getPath: () => run?.path });
}

// Preview without moving the run or graph center; in-text links lead to more previews.
async function _previewSection(sec) {
  if (_paneMode === 'graph') _setPaneMode('both'); // see _showSection's own comment
  const top = document.getElementById('m-top');
  if (!top) return;
  const token = ++_showToken;

  const cacheKey = String(sec);
  let data = _sectionCache.get(cacheKey);
  if (!data) {
    let res;
    try {
      res = await apiFetch(`/api/books/${currentBookId}/sections/${encodeURIComponent(sec)}`);
    } catch (_) {
      return;
    }
    if (token !== _showToken || !res.ok) return;
    data = await res.json();
    if (token !== _showToken) return;
    _sectionCache.set(cacheKey, data);
  }

  if (isReadingMapSection(data)) (state.graph[sec] ||= { choices: [] }).manualNavigation = true;
  if (data.choices?.length) _commitChoices(sec, readingChoices(data, state.graph[sec]?.choices, state.graph[sec]?.manualNavigation));

  top.innerHTML = `
    <p class="m-preview-banner">${t('mobile.preview_banner', { sec: sectionLabel(sec, currentBookId) })}</p>
    ${data.html}
    <p class="m-back-link"><a href="#" id="m-preview-return">${t('mobile.preview_return')}</a></p>`;
  _readingViewReadOnly = true;
  bindReadingSourceFlipbooks(top, currentBookId);
  bindReadingMapEntry(top, { canNavigate: () => false, onNavigate() {} });
  bindReadingHintEntry(top, { canNavigate: () => false });
  bindReadingPreviousEntry(top, { canNavigate: () => false });
  top.scrollTop = 0;

  document.getElementById('m-preview-return').addEventListener('click', e => {
    e.preventDefault();
    _returnToCurrent();
  });
  top.querySelectorAll('a[href^="#"]').forEach(a => {
    if (a.id === 'm-preview-return') return;
    const href = a.getAttribute('href').slice(1);
    if (!href) return;
    a.addEventListener('click', e => {
      e.preventDefault();
      if (href.startsWith('section-')) {
        const dest = parseSecId(href.slice('section-'.length));
        // Gate preview links to mapped sections to prevent spoilers.
        if (dest !== null) _onGraphTap(dest);
      } else {
        _showExtra(href, true);
      }
    });
  });
}

// Frontmatter/backmatter menu: front = introText, back = rulesText (same mapping as desktop).
let _mMatter = null;

function _closeReadingMenu() {
  document.getElementById('m-reading-menu')?.remove();
  document.removeEventListener('click', _onDocTapReadingMenu, true);
}

function _onDocTapReadingMenu(e) {
  if (e.target.closest('#m-reading-menu') || e.target.closest('#m-reading-menu-btn')) return;
  _closeReadingMenu();
}

function _openReadingMenu(btn) {
  if (document.getElementById('m-reading-menu')) { _closeReadingMenu(); return; }
  const r = btn.getBoundingClientRect();
  const menu = document.createElement('div');
  menu.id = 'm-reading-menu';
  menu.className = 'm-reading-menu';
  const mkItem = (which, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.disabled = !_mMatter?.[which];
    b.addEventListener('click', () => { _closeReadingMenu(); _showMatter(which); });
    return b;
  };
  menu.append(mkItem('front', t('liveread.frontmatter')), mkItem('back', t('liveread.backmatter')));
  document.body.append(menu);
  menu.style.top = `${r.bottom + 4}px`;
  menu.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - menu.offsetWidth - 4))}px`;
  setTimeout(() => document.addEventListener('click', _onDocTapReadingMenu, true), 0);
}

// isCurrent guards staleness: currentBookId is only set later by loadState, so don't compare against it here.
async function _initReadingMenu(bookId, isCurrent) {
  const btn = document.getElementById('m-reading-menu-btn');
  if (!btn) return;
  btn.style.display = 'none';
  _mMatter = null;
  let res;
  try { res = await apiFetch(`/api/books/${bookId}/reading-matter`); } catch (_) { return; }
  if (!res.ok || !isCurrent()) return;
  const data = await res.json();
  if (!isCurrent()) return;
  _mMatter = { bookId, front: data.introText || '', back: data.rulesText || '' };
  if (_mMatter.front || _mMatter.back) btn.style.display = '';
}

// Render a matter block in the text pane with Back navigation, like _showExtra.
function _showMatter(which) {
  const top = document.getElementById('m-top');
  if (!top || !_mMatter || _mMatter.bookId !== currentBookId) return;
  const text = _mMatter[which];
  if (!text) return;
  if (_paneMode === 'graph') _setPaneMode('both'); // see _showSection's own comment
  const token = ++_showToken;
  const bookId = currentBookId, authToken = getToken();
  const run = currentPlaythrough(), sec = currentSection();
  const readOnly = _readingViewReadOnly;
  const content = document.createElement('div');
  content.className = 'reading-frontmatter';
  if (!renderReadingMatter(content, currentBookId, text, document)) content.textContent = text;
  const back = document.createElement('p');
  back.className = 'm-back-link';
  const link = document.createElement('a');
  link.href = '#';
  link.textContent = t('mobile.back');
  back.append(link);
  top.replaceChildren(content, back);
  top.scrollTop = 0;
  content.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      e.preventDefault();
      if (token !== _showToken || bookId !== currentBookId || authToken !== getToken()) return;
      const href = a.getAttribute('href');
      if (/^#(?:map\d{1,6}|reference-[1-9]\d{0,5})$/.test(href)) {
        if (run !== currentPlaythrough() || sec !== currentSection()) return;
        _showExtra(href.slice(1), readOnly);
        return;
      }
      if (!href.startsWith('#section-')) return;
      const dest = parseSecId(a.getAttribute('href').slice('#section-'.length));
      if (dest === null) return;
      if (readOnly) {
        if (isSectionMapped(dest)) _onGraphTap(dest);
      } else if (run && run === currentPlaythrough() && sec === currentSection()) {
        _navigate(dest, true);
      }
    });
  });
  link.addEventListener('click', e => { e.preventDefault(); _returnToCurrent(); });
}
