// prefs.js - Server-side UI pref persistence and panel collapse helpers

import { getToken, getUsername, apiFetch } from '../core/state.js';
import { setTrailCollapsed, setChoicesRecordedCount, CHOICES_PULSE_THRESHOLD } from '../play.js';
import { setCoversPrefsState, _updateLandingBgDragUi } from '../covers.js';
import { setExpandedPrefs, renderBooksList, getCachedBooks, getCachedAllSeries, getCachedStashes } from '../books.js';
import { applyTrackerDisplayPreference } from './tracker-display.js';

let _hooks = {};
export function setPrefsHooks(h) { _hooks = h || {}; }

// Full account loads must not inherit another account's browser display values.
const accountDisplayDefaults = {
  coverTooltipTitlePct: '100', coverTooltipTitleBold: '0', coverDisplayLanguages: null, coverDisplayLanguageDefaults: null,
  hideNsfwBooks: '1', feedDayCovers: '1', feedGlassCards: '1', landingCoverSource: 'public',
  disableFloaties: '0', simplifyTracker: '0', seasonalEvents: '1', reduceMotion: '1',
  companionView: 'grid',
};

const booksXpPanels = {
  booksXpCollapsed: ['books-xp-summary', 'books-xp-toggle'],
  booksAppXpCollapsed: ['books-app-xp-panel', 'books-app-xp-toggle'],
};
const booksXpCollapsed = new Map();

function applyBooksXpCollapsed(key, collapsed) {
  booksXpCollapsed.set(key, collapsed);
  const [panelId, buttonId] = booksXpPanels[key];
  document.getElementById(panelId)?.classList.toggle('books-xp-collapsed', collapsed);
  document.getElementById(buttonId)?.setAttribute?.('aria-expanded', String(!collapsed));
  if (key === 'booksXpCollapsed') {
    const label = document.getElementById('books-xp-kicker');
    if (label) label.textContent = collapsed ? 'LVL' : 'Progress';
  }
}

export function initBooksXpPanels() {
  document.addEventListener('click', event => {
    const button = event.target.closest?.('.books-xp-toggle');
    if (!button) return;
    for (const [key, [panelId, buttonId]] of Object.entries(booksXpPanels)) {
      if (button.id !== buttonId) continue;
      const collapsed = !document.getElementById(panelId)?.classList.contains('books-xp-collapsed');
      applyBooksXpCollapsed(key, collapsed);
      savePrefs({ [key]: collapsed ? '1' : '0' });
    }
  });
  window.addEventListener('tracker-display-change', () => {
    for (const [key, collapsed] of booksXpCollapsed) applyBooksXpCollapsed(key, collapsed);
  });
}

let _pendingPrefWrites = new Set();
const _activePrefSyncs = new Set();
let _prefOwner = null;
let _landingPanelRestoreState = null;
let _playPanelRestoreState    = null;
let _feedScrollBeforeCollapse  = null;
const prefMapKeys = ['feedFilters', 'coverBrowse', 'bookExpanded', 'seriesExpanded', 'stashExpanded'];
let prefReadSequence = 0;
let lastAppliedPrefRead = 0;

function mergePrefs(base, patch) {
  const next = { ...base, ...patch };
  for (const key of prefMapKeys) if (patch[key]) next[key] = { ...base[key], ...patch[key] };
  return next;
}

export function savePrefs(patch) {
  if (!getToken()) return Promise.resolve(false);
  if ('reduceMotion' in patch) patch = { ...patch, reduceMotion: '1' };
  if (_prefOwner !== getUsername()) {
    _pendingPrefWrites = new Set();
    _prefOwner = getUsername();
  }
  const pending = _pendingPrefWrites;
  pending.add(patch);
  const sessionToken = getToken();
  for (const sync of _activePrefSyncs) if (sync.token === sessionToken) sync.patches.push(patch);
  try {
    const key = `ui_prefs_v1:${getUsername()}`;
    const cached = JSON.parse(localStorage.getItem(key) || '{}');
    const next = mergePrefs(cached, patch);
    localStorage.setItem(key, JSON.stringify(next));
  } catch {}
  return apiFetch('/api/prefs', { method: 'PATCH', body: JSON.stringify(patch) }).then(r => {
    // Only unacknowledged writes override remote state. Keeping saved values
    // here made the next change from another device appear to be ignored.
    if (r.ok) pending.delete(patch);
    return r.ok;
  }).catch(() => false);
}

export function applyPrefs(p, { renderBooks = true } = {}) {

  if ('simplifyTracker' in p) applyTrackerDisplayPreference(p.simplifyTracker);
  if ('companionView' in p) {
    window.dispatchEvent(new CustomEvent('companion-view-pref', { detail: p.companionView }));
  }
  for (const key of Object.keys(booksXpPanels)) applyBooksXpCollapsed(key, p[key] === '1');
  _hooks.applyFeedFilterPrefs?.(p.feedFilters);
  setCoversPrefsState(p);
  if ('coverBrowse' in p) {
    window.dispatchEvent(new CustomEvent('cover-browse-prefs', { detail: p.coverBrowse }));
  }
  setExpandedPrefs(p.bookExpanded, p.seriesExpanded, p.stashExpanded);
  const boolKeys = {
    'covers-collapsed':  { cls: 'covers-collapsed',  btn: 'covers-toggle',  collapsed: '›', expanded: '‹' },
    'right-collapsed':   { cls: 'right-collapsed',   btn: 'right-toggle',   collapsed: '‹', expanded: '›' },
    'sidebar-collapsed': { cls: 'sidebar-collapsed', btn: 'sidebar-toggle', collapsed: '›', expanded: '‹' },
  };
  for (const [key, { cls, btn, collapsed, expanded }] of Object.entries(boolKeys)) {
    if (!(key in p)) continue;
    const val = p[key] === '1';
    localStorage.setItem(key, val ? '1' : '0');
    document.body.classList.toggle(cls, val);
    const el = document.getElementById(btn);
    if (el) el.textContent = val ? collapsed : expanded;
  }
  if ('legendCollapsed' in p) {
    const val = p.legendCollapsed === '1';
    localStorage.setItem('legendCollapsed', val ? '1' : '0');
    document.getElementById('legend')?.classList.toggle('legend-collapsed', val);
  }
  if ('diceRollerCollapsed' in p) {
    const val = p.diceRollerCollapsed === '1';
    localStorage.setItem('diceRollerCollapsed', val ? '1' : '0');
    document.getElementById('dice-roller')?.classList.toggle('dice-collapsed', val);
  }
  if ('trailCollapsed' in p) {
    const val = p.trailCollapsed === '1';
    localStorage.setItem('trailCollapsed', val ? '1' : '0');
    setTrailCollapsed(val);
  }
  if ('playXpCollapsed' in p) {
    const val = p.playXpCollapsed === '1';
    localStorage.setItem('playXpCollapsed', val ? '1' : '0');
    document.getElementById('play-xp-summary')?.classList.toggle('play-xp-collapsed', val);
  }
  if ('choicesRecordedCount' in p) {
    setChoicesRecordedCount(p.choicesRecordedCount);
    // Apply onboarding pulse state directly if the async preference sync follows rendering.
    document.getElementById('choices-input')?.classList.toggle(
      'choices-input--pulse', Number(p.choicesRecordedCount) < CHOICES_PULSE_THRESHOLD
    );
  }
  // A direct play-page load fetches books before stashes. Rendering that
  // partial cache as an empty stash list makes the next full load look like
  // every series moved, overwriting saved stash expansion with main-list state.
  if (renderBooks && Array.isArray(getCachedBooks())
      && Array.isArray(getCachedAllSeries()) && Array.isArray(getCachedStashes())) {
    renderBooksList(getCachedBooks(), getCachedAllSeries(), getCachedStashes());
  }
  // Recalculate feed tile sizes after applying saved panel widths.
  if ('covers-collapsed' in p || 'right-collapsed' in p) _hooks.refreshDayCovers?.();
}

// Restore account-specific layout before rendering a cached library.
export function restoreCachedPanelVisibility() {
  let prefs = null;
  if (getToken()) {
    try { prefs = JSON.parse(localStorage.getItem(`ui_prefs_v1:${getUsername()}`) || '{}'); }
    catch { prefs = {}; }
    if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs)) prefs = {};
  }
  for (const [key, button, collapsedText, expandedText] of [
    ['covers-collapsed', 'covers-toggle', '›', '‹'],
    ['right-collapsed', 'right-toggle', '‹', '›'],
  ]) {
    const collapsed = (prefs ? prefs[key] : localStorage.getItem(key)) === '1';
    document.body.classList.toggle(key, collapsed);
    const toggle = document.getElementById(button);
    if (toggle) toggle.textContent = collapsed ? collapsedText : expandedText;
  }
}

export function resetGuestPanelVisibility() {
  _landingPanelRestoreState = null;
  _feedScrollBeforeCollapse = null;
  for (const key of ['covers-collapsed', 'right-collapsed', 'feed-collapsed']) {
    _setLandingPanelCollapsed(key, false);
  }
}

export function restoreCachedPrefs() {
  if (!getToken()) return;
  try {
    const prefs = JSON.parse(localStorage.getItem(`ui_prefs_v1:${getUsername()}`) || 'null');
    if (prefs && typeof prefs === 'object' && !Array.isArray(prefs)) {
      applyPrefs({ ...accountDisplayDefaults, ...prefs, reduceMotion: '1' }, { renderBooks: false });
    } else setCoversPrefsState({ ...accountDisplayDefaults });
  } catch { setCoversPrefsState({ ...accountDisplayDefaults }); }
}

export async function syncPrefs(options) {
  const sessionToken = getToken();
  if (!sessionToken) return;
  const username = getUsername();
  if (_prefOwner !== username) {
    _pendingPrefWrites = new Set();
    _prefOwner = username;
  }
  const sync = { token: sessionToken, patches: [..._pendingPrefWrites] };
  const sequence = ++prefReadSequence;
  _activePrefSyncs.add(sync);
  try {
    const r = await apiFetch('/api/prefs');
    if (!r.ok) return;
    const serverPrefs = await r.json();
    if (getToken() !== sessionToken || sequence < lastAppliedPrefRead) return;
    lastAppliedPrefRead = sequence;
    // Protect clicks made during this GET, even if their PATCH already finished.
    const prefs = sync.patches.reduce(mergePrefs, { ...accountDisplayDefaults, ...serverPrefs });
    prefs.reduceMotion = '1';
    applyPrefs(prefs, options);
    try { localStorage.setItem(`ui_prefs_v1:${username}`, JSON.stringify(prefs)); } catch {}
  } catch {} finally {
    _activePrefSyncs.delete(sync);
  }
}

export function _setLandingPanelCollapsed(prefKey, collapsed) {
  const cfg = {
    'covers-collapsed': { cls: 'covers-collapsed', btn: 'covers-toggle', collapsedText: '›', expandedText: '‹' },
    'right-collapsed':  { cls: 'right-collapsed',  btn: 'right-toggle',  collapsedText: '‹', expandedText: '›' },
    'feed-collapsed':   { cls: 'feed-collapsed',   btn: 'feed-toggle',   collapsedText: '▾', expandedText: '▴' },
  }[prefKey];
  if (!cfg) return;
  // Restore after changing the class, before the expanded feed's first paint.
  let restoreFeedScroll = null;
  if (prefKey === 'feed-collapsed') {
    const wrapper = document.getElementById('landing-wrapper');
    const wasCollapsed = document.body.classList.contains(cfg.cls);
    if (collapsed && !wasCollapsed && wrapper) _feedScrollBeforeCollapse = wrapper.scrollTop;
    else if (!collapsed && wasCollapsed && wrapper && _feedScrollBeforeCollapse != null) {
      restoreFeedScroll = _feedScrollBeforeCollapse;
      _feedScrollBeforeCollapse = null;
    }
  }
  document.body.classList.toggle(cfg.cls, collapsed);
  if (restoreFeedScroll !== null) {
    document.getElementById('landing-wrapper').scrollTop = restoreFeedScroll;
  }
  document.getElementById(cfg.btn).textContent = collapsed ? cfg.collapsedText : cfg.expandedText;
  if (prefKey === 'feed-collapsed') {
    localStorage.removeItem('feed-collapsed');
  } else {
    localStorage.setItem(prefKey, collapsed ? '1' : '0');
    savePrefs({ [prefKey]: collapsed ? '1' : '0' });
  }
  _updateLandingBgDragUi();
  _hooks.refreshDayCovers?.();
}

export function _toggleAllLandingPanelsCollapsed() {
  const allCollapsed =
    document.body.classList.contains('covers-collapsed') &&
    document.body.classList.contains('right-collapsed') &&
    document.body.classList.contains('feed-collapsed');
  if (allCollapsed) {
    const restore = _landingPanelRestoreState || {
      'covers-collapsed': '0',
      'right-collapsed': '0',
      'feed-collapsed': '0',
    };
    _setLandingPanelCollapsed('covers-collapsed', restore['covers-collapsed'] === '1');
    _setLandingPanelCollapsed('right-collapsed', restore['right-collapsed'] === '1');
    _setLandingPanelCollapsed('feed-collapsed', restore['feed-collapsed'] === '1');
    _landingPanelRestoreState = null;
    return;
  }
  _landingPanelRestoreState = {
    'covers-collapsed': document.body.classList.contains('covers-collapsed') ? '1' : '0',
    'right-collapsed':  document.body.classList.contains('right-collapsed')  ? '1' : '0',
    'feed-collapsed':   document.body.classList.contains('feed-collapsed')   ? '1' : '0',
  };
  _setLandingPanelCollapsed('covers-collapsed', true);
  _setLandingPanelCollapsed('right-collapsed', true);
  _setLandingPanelCollapsed('feed-collapsed', true);
}

export function _setPlayPanelCollapsed(prefKey, collapsed) {
  if (prefKey === 'sidebar-collapsed') {
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    document.getElementById('sidebar-toggle').textContent = collapsed ? '›' : '‹';
    localStorage.setItem('sidebar-collapsed', collapsed ? '1' : '0');
    savePrefs({ 'sidebar-collapsed': collapsed ? '1' : '0' });
    return;
  }
  if (prefKey === 'legendCollapsed') {
    document.getElementById('legend')?.classList.toggle('legend-collapsed', collapsed);
    localStorage.setItem('legendCollapsed', collapsed ? '1' : '0');
    savePrefs({ legendCollapsed: collapsed ? '1' : '0' });
    return;
  }
  if (prefKey === 'diceRollerCollapsed') {
    document.getElementById('dice-roller')?.classList.toggle('dice-collapsed', collapsed);
    localStorage.setItem('diceRollerCollapsed', collapsed ? '1' : '0');
    savePrefs({ diceRollerCollapsed: collapsed ? '1' : '0' });
    return;
  }
  if (prefKey === 'trailCollapsed') {
    setTrailCollapsed(collapsed);
    document.getElementById('run-trail-float')?.classList.toggle('trail-collapsed', collapsed);
    localStorage.setItem('trailCollapsed', collapsed ? '1' : '0');
    savePrefs({ trailCollapsed: collapsed ? '1' : '0' });
    return;
  }
  if (prefKey === 'playXpCollapsed') {
    document.getElementById('play-xp-summary')?.classList.toggle('play-xp-collapsed', collapsed);
    localStorage.setItem('playXpCollapsed', collapsed ? '1' : '0');
    savePrefs({ playXpCollapsed: collapsed ? '1' : '0' });
  }
}

export function _toggleAllPlayPanelsCollapsed() {
  const playXpCollapsed = document.getElementById('play-xp-summary')?.classList.contains('play-xp-collapsed')
    ?? localStorage.getItem('playXpCollapsed') === '1';
  const allCollapsed =
    document.body.classList.contains('sidebar-collapsed') &&
    document.getElementById('legend')?.classList.contains('legend-collapsed') &&
    document.getElementById('dice-roller')?.classList.contains('dice-collapsed') &&
    document.getElementById('run-trail-float')?.classList.contains('trail-collapsed') &&
    playXpCollapsed;
  if (allCollapsed) {
    const restore = _playPanelRestoreState || {
      'sidebar-collapsed': '0',
      legendCollapsed: '0',
      diceRollerCollapsed: '0',
      trailCollapsed: '0',
      playXpCollapsed: '0',
    };
    _setPlayPanelCollapsed('sidebar-collapsed', restore['sidebar-collapsed'] === '1');
    _setPlayPanelCollapsed('legendCollapsed', restore.legendCollapsed === '1');
    _setPlayPanelCollapsed('diceRollerCollapsed', restore.diceRollerCollapsed === '1');
    _setPlayPanelCollapsed('trailCollapsed', restore.trailCollapsed === '1');
    _setPlayPanelCollapsed('playXpCollapsed', restore.playXpCollapsed === '1');
    _playPanelRestoreState = null;
    return;
  }
  _playPanelRestoreState = {
    'sidebar-collapsed': document.body.classList.contains('sidebar-collapsed') ? '1' : '0',
    legendCollapsed:     document.getElementById('legend')?.classList.contains('legend-collapsed') ? '1' : '0',
    diceRollerCollapsed: document.getElementById('dice-roller')?.classList.contains('dice-collapsed') ? '1' : '0',
    trailCollapsed:      document.getElementById('run-trail-float')?.classList.contains('trail-collapsed') ? '1' : '0',
    playXpCollapsed:     playXpCollapsed ? '1' : '0',
  };
  _setPlayPanelCollapsed('sidebar-collapsed', true);
  _setPlayPanelCollapsed('legendCollapsed', true);
  _setPlayPanelCollapsed('diceRollerCollapsed', true);
  _setPlayPanelCollapsed('trailCollapsed', true);
  _setPlayPanelCollapsed('playXpCollapsed', true);
}
