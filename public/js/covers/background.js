import { _isMobile, _shuffle } from './helpers.js';
import { coversState } from './state.js';
import { getToken } from '../core/state.js';
import { selectedCoverLanguages, coverMatchesLanguagePreference } from './filters.js';

// ── Landing bg ─────────────────────────────────────────────────────────────────
export function _landingCoverKey(cover) {
  return cover?.id != null ? String(cover.id) : '';
}

export function _landingCoverPosForKey(key) {
  const val = Number(coversState._landingCoverPosPrefs?.[key]);
  return Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 50;
}

let pendingPosition = null;

function _landingRotationPaused() {
  return coversState._landingBgDragging || Boolean(pendingPosition && pendingPosition.token === getToken());
}

async function _savePendingLandingPosition() {
  const write = pendingPosition;
  if (!write || write.inFlight || write.token !== getToken()) return;
  const positions = write.patch.landingCoverPos;
  write.inFlight = true;
  let saved = false;
  try { saved = await coversState._hooks.savePrefs(write.patch); } catch {}
  write.inFlight = false;
  if (write !== pendingPosition || write.token !== getToken()) return;
  if (positions !== write.patch.landingCoverPos) return _savePendingLandingPosition();
  if (saved) {
    pendingPosition = null;
    _resumeLandingCoverRotation();
  }
}

export function _persistLandingCoverPos() {
  const token = getToken();
  const key = coversState._landingBgCurrentKey;
  if (!token || !key || !coversState._hooks.savePrefs) return;
  const position = Math.round(coversState._landingBgPosY * 10) / 10;
  coversState._landingCoverPosPrefs = { ...coversState._landingCoverPosPrefs, [key]: position };
  if (pendingPosition?.token !== token) pendingPosition = { token, patch: {} };
  pendingPosition.patch.landingCoverPos = { ...pendingPosition.patch.landingCoverPos, [key]: position };
  return _savePendingLandingPosition();
}

export function _finishLandingBgDrag() {
  if (!coversState._landingBgDragging) return;
  coversState._landingBgDragging = false;
  if (coversState._landingBgDragDirty) _persistLandingCoverPos();
  coversState._landingBgDragDirty = false;
  _resumeLandingCoverRotation();
}

import { isHiddenNsfwCover } from '../content/nsfw.js';

function _isHiddenLandingCover(cover) {
  return isHiddenNsfwCover(cover.coverUrl)
    || !coverMatchesLanguagePreference(coversState._coverMetadata.get(String(cover.entityId ?? cover.id)) ?? cover, new Set(selectedCoverLanguages()));
}

export function _effectiveLandingCoverSource() {
  return (coversState._landingCoverSource === 'mine' && getToken()) ? 'mine' : 'public';
}

export function _ownedLandingCoverPool() {
  const books = Array.isArray(coversState._hooks.getCachedBooks?.()) ? coversState._hooks.getCachedBooks() : [];
  const seen = new Set();
  return books
    .filter(b => Number(b?.is_public) === 1 && b.cover_path?.trim())
    .map(b => ({
      id: `owned_${b.id}`,
      entityId: b.id,
      type: b.is_container ? 'anthology' : 'book',
      isSeries: false,
      isContainer: !!b.is_container,
      name: b.name,
      language: b.language,
      description: b.description || null,
      createdAt: b.created_at || b.createdAt || 0,
      authors: b.authors || null,
      seriesName: b.series_name || null,
      coverUrl: `/covers/${b.cover_path}`,
    }))
    .filter(entry => {
      if (!entry.coverUrl || _isHiddenLandingCover(entry) || seen.has(entry.coverUrl)) return false;
      seen.add(entry.coverUrl);
      return true;
    });
}

export function _landingCoverPool() {
  if (_effectiveLandingCoverSource() !== 'mine') return (coversState._allCovers || []).filter(c => c.coverUrl && !_isHiddenLandingCover(c));
  return _ownedLandingCoverPool();
}

export function _applyLandingBgPosition() {
  ['a', 'b'].forEach(l => {
    const el = document.getElementById(`landing-bg-${l}`);
    if (el) el.style.backgroundPosition = `center ${coversState._landingBgPosY}%`;
  });
  document.documentElement.style.setProperty('--landing-cover-pos', `center ${coversState._landingBgPosY}%`);
}

export function _canDragLandingBg() {
  if (_isMobile()) return false;
  if (document.getElementById('landing-wrapper')?.style.display === 'none') return false;
  return document.body.classList.contains('covers-collapsed')
    && document.body.classList.contains('right-collapsed')
    && document.body.classList.contains('feed-collapsed');
}

export function _updateLandingBgDragUi() {
  const wrapper = document.getElementById('landing-wrapper');
  if (!wrapper) return;
  const allCollapsed = _canDragLandingBg();
  wrapper.classList.toggle('landing-bg-draggable', allCollapsed);
  // Remove dimming when all panels collapse; restore it when any panel returns.
  const dim = document.getElementById('landing-bg-dim');
  if (dim) dim.style.opacity = allCollapsed ? '0' : '1';
}

// Routine refreshes must not restart rotation or clear the visible layer.

export function _resetLandingCoverQueue() {
  coversState._landingBgQueue = [];
  coversState._landingBgQueueIdx = 0;
}

export function _nextLandingCover() {
  const coversPool = _landingCoverPool();
  if (!coversPool.length) return null;
  if (coversState._landingBgQueueIdx >= coversState._landingBgQueue.length) {
    coversState._landingBgQueue = _shuffle(coversPool);
    coversState._landingBgQueueIdx = 0;
  }
  return coversState._landingBgQueue[coversState._landingBgQueueIdx++] || null;
}

const editingDialogs = ['add-book-overlay', 'add-comp-overlay', 'add-series-overlay',
  'edit-book-modal-overlay', 'edit-comp-overlay', 'edit-series-overlay'];
function _coverEditDialogOpen() {
  return editingDialogs.some(id => document.getElementById(id)?.classList.contains('active'));
}

// Queue rotations during crossfade so overlapping transitions cannot blank both layers.
let _rotationInFlight = false;
let _rotationQueued   = false;
let _visibilityRefreshQueued = false;
let _rotationGeneration = 0;
let _rotationFadeTimer = null;
let _rotationFinishTimer = null;
let _rotationLoadTimer = null;
let _rotationImage = null;
const LANDING_FADE_MS = 3300;

function _clearLandingCoverLoad() {
  clearTimeout(_rotationLoadTimer);
  _rotationLoadTimer = null;
  if (_rotationImage) _rotationImage.onload = _rotationImage.onerror = null;
  _rotationImage = null;
}

function _finishLandingRotation(generation) {
  if (generation !== _rotationGeneration) return;
  _rotationInFlight = false;
  _resumeLandingCoverRotation();
}

function _resumeLandingCoverRotation() {
  if (_landingRotationPaused()) return;
  if (_visibilityRefreshQueued) {
    refreshLandingCoverVisibility();
  } else if (!_rotationInFlight && _rotationQueued) {
    _rotationQueued = false;
    _rotateLandingCover();
  }
}

// Always safe to call: silently does nothing (leaves whatever is currently
// showing untouched) if there's no cover available right now.
export function _rotateLandingCover() {
  if (coversState._landingBgHidden || document.getElementById('landing-wrapper')?.style.display === 'none' || _coverEditDialogOpen()) return;
  if (_landingRotationPaused()) {
    _rotationQueued = true;
    if (!coversState._landingBgDragging) _savePendingLandingPosition();
    return;
  }
  if (_rotationInFlight) { _rotationQueued = true; return; }
  const pick = _nextLandingCover();
  if (!pick) return;
  const generation = _rotationGeneration;
  const image = new Image();
  _rotationImage = image;
  _rotationInFlight = true;
  const failed = () => {
    if (_rotationImage !== image || generation !== _rotationGeneration) return;
    _clearLandingCoverLoad();
    _finishLandingRotation(generation);
  };
  image.onerror = failed;
  image.onload = () => {
    if (!image.naturalWidth) { failed(); return; }
    Promise.resolve().then(() => image.decode?.()).then(() => {
      if (_rotationImage !== image || generation !== _rotationGeneration) return;
      _clearLandingCoverLoad();
      _paintLandingCover(pick, generation);
    }, failed);
  };
  _rotationLoadTimer = setTimeout(failed, 20_000);
  image.src = pick.coverUrl;
}

export function refreshLandingCoverVisibility() {
  if (_landingRotationPaused()) {
    _visibilityRefreshQueued = true;
    return;
  }
  // Cancel pending loads and clear copied glass-card artwork as well as both layers.
  _stopLandingCoverRotation();
  _startLandingCoverRotation();
}

function _paintLandingCover(pick, generation) {
  if (_landingRotationPaused()) {
    _rotationQueued = true;
    _finishLandingRotation(generation);
    return;
  }
  if (_isHiddenLandingCover(pick)) { _finishLandingRotation(generation); return; }
  if (coversState._landingBgHidden || document.getElementById('landing-wrapper')?.style.display === 'none' || _coverEditDialogOpen()) {
    _finishLandingRotation(generation);
    return;
  }
  const key = _landingCoverKey(pick);
  coversState._landingBgCurrentKey = key || null;
  coversState._landingBgPosY = _landingCoverPosForKey(key);
  // Keep dimming separate from the rotating image.
  const url = `url(${pick.coverUrl})`;
  const next = coversState._landingBgActive === 'a' ? 'b' : 'a';
  const cur = document.getElementById(`landing-bg-${coversState._landingBgActive}`);
  const nxt = document.getElementById(`landing-bg-${next}`);
  if (!cur || !nxt) { _finishLandingRotation(generation); return; }
  // Both layers share a stacking level. Keep the incoming cover above the
  // outgoing one so the wallpaper fades with the glass cards in either direction.
  cur.after(nxt);
  nxt.style.willChange = 'opacity';
  nxt.style.backgroundImage = url;
  nxt.style.backgroundPosition = `center ${coversState._landingBgPosY}%`;
  // Moving the layer resets its rendered style; commit opacity zero before fading.
  void nxt.offsetHeight;
  nxt.style.opacity = '1';
  // Copy raw covers into glass cards to bypass the landing dim layer.
  // Commit the outgoing frame before fading; skip crossfade when no previous image exists.
  const root = document.documentElement;
  const prevUrl = root.style.getPropertyValue('--landing-cover-url');
  if (prevUrl) {
    root.style.setProperty('--landing-cover-url-prev', prevUrl);
    root.style.setProperty('--landing-cover-pos-prev', root.style.getPropertyValue('--landing-cover-pos'));
    root.style.setProperty('--landing-cover-fade', '1');
  }
  root.style.setProperty('--landing-cover-url', url);
  root.style.setProperty('--landing-cover-pos', `center ${coversState._landingBgPosY}%`);
  if (prevUrl) {
    void root.offsetHeight; // flush layout before starting the fade-out
    requestAnimationFrame(() => {
      if (generation === _rotationGeneration) root.style.setProperty('--landing-cover-fade', '0');
    });
  } else {
    root.style.setProperty('--landing-cover-fade', '0');
  }
  _rotationFadeTimer = setTimeout(() => {
    if (generation !== _rotationGeneration) return;
    _rotationFadeTimer = null;
    root.style.removeProperty('--landing-cover-url-prev');
    cur.style.opacity = '0';
    _rotationFinishTimer = setTimeout(() => {
      if (generation !== _rotationGeneration) return;
      _rotationFinishTimer = null;
      cur.style.backgroundImage = '';
      cur.style.willChange = 'auto';
      _finishLandingRotation(generation);
    }, LANDING_FADE_MS + 100);
  }, LANDING_FADE_MS);
  coversState._landingBgActive = next;
}

// Start one interval and paint when covers arrive if no layer is visible yet.
// Reduce-motion changes the transition, not the rotation cadence.
export function _startLandingCoverRotation({ paintInitial = true } = {}) {
  if (coversState._landingBgHidden || document.getElementById('landing-wrapper')?.style.display === 'none' || _coverEditDialogOpen()) return;
  _applyLandingBgPosition();
  if (!window._landingCoverInterval) window._landingCoverInterval = setInterval(_rotateLandingCover, 60_000);
  const a = document.getElementById('landing-bg-a');
  const b = document.getElementById('landing-bg-b');
  if (paintInitial && !_rotationInFlight && a?.style.opacity !== '1' && b?.style.opacity !== '1') _rotateLandingCover();
}

// Clear copied cover variables too, so restarting cannot crossfade from a stale frame.
export function _stopLandingCoverRotation() {
  // Invalidate an unfinished crossfade before hiding or restarting the layers.
  _rotationGeneration++;
  _clearLandingCoverLoad();
  clearTimeout(_rotationFadeTimer);
  clearTimeout(_rotationFinishTimer);
  _rotationFadeTimer = null;
  _rotationFinishTimer = null;
  _rotationInFlight = false;
  _rotationQueued = false;
  _visibilityRefreshQueued = false;
  clearInterval(window._landingCoverInterval);
  window._landingCoverInterval = null;
  _resetLandingCoverQueue();
  ['a','b'].forEach(l => {
    const el = document.getElementById(`landing-bg-${l}`);
    if (el) {
      el.style.opacity = '0';
      el.style.backgroundImage = '';
      el.style.willChange = 'auto';
    }
  });
  const root = document.documentElement;
  root.style.setProperty('--landing-cover-url', '');
  root.style.setProperty('--landing-cover-url-prev', '');
  root.style.setProperty('--landing-cover-fade', '0');
}
