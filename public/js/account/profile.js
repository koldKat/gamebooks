import { updateEmeraldsDisplay } from '../progression/emeralds.js';
// Profile editing, avatar cropping, and shared XP summaries.

import { apiFetch, setUsername, getToken, setCurrentUserLevel, getUsername } from '../core/state.js';
import { t } from '../i18n.js';
import { updateCoinsDisplay } from '../progression/shop.js';
import { updateRubiesDisplay } from '../progression/rubies.js';
import { updateDiamondsDisplay } from '../progression/diamonds.js';
import { escapeHtml, compressToBlob } from '../core/util.js';
import { waitForCameraIdle } from '../graph/camera-motion.js';
import { profileStatsHtml } from './profile-stats.js';
import { playerXpAnimationDuration, XP_ANIM_MS_PER_LEVEL } from '../progression/xp-animation.js';
import { isTrackerSimplified } from '../ui-helpers/tracker-display.js';

let _hooks = {};
let _profileModalGeneration = 0;
export function setProfileHooks(h) { _hooks = h || {}; }

// ── Avatar ────────────────────────────────────────────────────────────────────

function setAvatarCircle(el, url) {
  if (!el) return;
  if (url) {
    el.style.backgroundImage = 'none';
    el.innerHTML = `<img src="${url}" alt="${t('profile.avatar_alt')}">`;
  } else {
    el.style.backgroundImage = '';
    el.innerHTML = '';
  }
}

export function updateAvatarUI(avatarUrl) {
  setAvatarCircle(document.getElementById('profile-avatar'), avatarUrl);
  setAvatarCircle(document.getElementById('mobile-books-profile-avatar'), avatarUrl);
  setAvatarCircle(document.getElementById('profile-modal-avatar'), avatarUrl);
}

// ── XP bar display ────────────────────────────────────────────────────────────

function _xpLevelBounds(xp) {
  const n = xp <= 0 ? 0 : Math.floor((-1 + Math.sqrt(1 + 8 * xp / 1000)) / 2);
  return { levelXp: 1000 * n * (n + 1) / 2, nextLevelXp: 1000 * (n + 1) * (n + 2) / 2 };
}

function _xpLabelParts(xp, data) {
  const { levelXp, nextLevelXp } = _xpLevelBounds(xp);
  const pct   = Math.max(0, Math.min(100, ((xp - levelXp) / (nextLevelXp - levelXp)) * 100));
  const toGo  = Math.max(0, Math.round(nextLevelXp - xp));
  const xpStr = Math.round(xp).toLocaleString();
  const fullHtml = data?.nextLevelXp != null
    ? `<span class="xp-val">${xpStr} XP</span> · ${toGo.toLocaleString()} to next LVL`
    : `<span class="xp-val">${xpStr} XP</span>`;
  const short = data?.nextLevelXp != null ? `${toGo.toLocaleString()} XP to next LVL` : `${xpStr} XP`;
  return { pct, fullHtml, short };
}

function _xpRenderPrefix(prefix, xp, data) {
  const { pct, fullHtml, short } = _xpLabelParts(xp, data);
  const fill = document.getElementById(`${prefix}-xp-bar-fill`);
  const el   = document.getElementById(`${prefix}-xp-text`);
  if (fill) fill.style.width = `${pct}%`;
  if (prefix === 'play' || prefix === 'books') {
    const miniFill = document.getElementById(`${prefix}-xp-mini-level-fill`);
    if (miniFill) miniFill.style.width = `${pct}%`;
  }
  if (!el) return;
  if (prefix === 'profile') { el.textContent = short; return; }
  // Use the same XP label in the books and play summaries.
  if (el.innerHTML !== fullHtml) el.innerHTML = fullHtml;
}

function _xpBoostHtml(xpBoostPct, xpFromBoostWhole) {
  return xpBoostPct > 0
    ? `<span style="color:#22d3ee">+${xpBoostPct}% boost</span> <span>(${xpFromBoostWhole.toLocaleString()} XP)</span>`
    : '';
}

function _renderBoostAmount(prefix, data, boostXp) {
  const boostEl = document.getElementById(`${prefix}-xp-boost`);
  if (!boostEl) return;
  const xpBoostPct = Number(data?.xpBoostPct) || 0;
  const html = _xpBoostHtml(xpBoostPct, Math.round(Math.max(0, boostXp)));
  if (boostEl.innerHTML !== html) boostEl.innerHTML = html;
}

let _displayedXp      = null; // last value rendered into books/play bars (may be mid-animation)
let _displayedBoostXp = null; // last "XP earned from boost" value rendered (mirrors _displayedXp)
let _latestXpData = null;
let _animQueue    = []; // pending {toXp, toBoostXp, data} segments, played back to back
let _animRunning  = false;
let _animGen      = 0; // bumped only on a hard reset (see _xpApply's else branch), to invalidate in-flight rAF closures

// Queue XP animation segments; new snapshots must not interrupt the current tween.
function _runAnimQueue(gen) {
  if (_animRunning) return;
  const next = _animQueue.shift();
  if (!next) return;
  _animRunning = true;
  const { toXp, toBoostXp, data } = next;
  const fromXp      = _displayedXp != null ? _displayedXp : toXp;
  const fromBoostXp = _displayedBoostXp != null ? _displayedBoostXp : toBoostXp;
  const durationMs = playerXpAnimationDuration(data?.level);
  const finish = () => {
    _displayedXp = toXp;
    _displayedBoostXp = toBoostXp;
    _animRunning = false;
    _runAnimQueue(gen);
  };
  if (fromXp === toXp || durationMs <= 0) {
    _xpRenderPrefix('books', toXp, data);
    _xpRenderPrefix('play',  toXp, data);
    _renderBoostAmount('books', _latestXpData, toBoostXp);
    _renderBoostAmount('play',  _latestXpData, toBoostXp);
    finish();
    return;
  }
  const start = performance.now();
  const resume=()=>requestAnimationFrame(step);
  function step(now) {
    if (gen !== _animGen) { _animRunning = false; return; } // invalidated by a hard reset
    if (waitForCameraIdle(resume)) return;
    const t      = Math.min(1, (now - start) / durationMs);
    const current      = fromXp      + (toXp      - fromXp)      * t;
    const currentBoost = fromBoostXp + (toBoostXp - fromBoostXp) * t;
    _xpRenderPrefix('books', current, data);
    _xpRenderPrefix('play',  current, data);
    _renderBoostAmount('books', _latestXpData, currentBoost);
    _renderBoostAmount('play',  _latestXpData, currentBoost);
    _displayedXp = current;
    _displayedBoostXp = currentBoost;
    if (t < 1) requestAnimationFrame(step);
    else finish();
  }
  requestAnimationFrame(step);
}

function _enqueueXpAnim(toXp, data) {
  const toBoostXp = Math.floor(Number(data?.xpFromBoost) || 0);
  _animQueue.push({ toXp, toBoostXp, data });
  _runAnimQueue(_animGen);
}

function _xpApply(xp, data, fromXp = null) {
  _latestXpData = data;
  _xpRenderPrefix('profile', xp, data); // profile bar/text always snaps instantly
  if (fromXp != null && Number.isFinite(fromXp) && fromXp !== xp) {
    // Seed fromXp only before the first render; queued segments must not overwrite an active tween.
    if (_displayedXp == null) _displayedXp = fromXp;
    _enqueueXpAnim(xp, data);
  } else if (_displayedXp != null && fromXp === xp) {
    // Purchases change the rate without changing XP; retain any active tween.
    const boostXp = _animRunning ? _displayedBoostXp : Math.floor(Number(data?.xpFromBoost) || 0);
    _renderBoostAmount('books', data, boostXp);
    _renderBoostAmount('play', data, boostXp);
    return;
  } else {
    _animGen++; // hard reset (no known prior position): invalidate any in-flight animation
    _animQueue = [];
    _animRunning = false;
    _xpRenderPrefix('books', xp, data);
    _xpRenderPrefix('play',  xp, data);
    const boostXp = Math.floor(Number(data?.xpFromBoost) || 0);
    _renderBoostAmount('books', data, boostXp);
    _renderBoostAmount('play',  data, boostXp);
    _displayedXp = xp;
    _displayedBoostXp = boostXp;
  }
}

function _hbRateText(bonusHeartbeatXp, bonusHeartbeatXpFree) {
  const rate = ((Number(bonusHeartbeatXp) || 0) + (Number(bonusHeartbeatXpFree) || 0)) * 0.1;
  if (!(rate > 0)) return '';
  return `+${rate % 1 === 0 ? rate : rate.toFixed(1)} heartbeat XP/min`;
}

function _renderXpSummary(prefix, data) {
  const wrap = document.getElementById(`${prefix}-xp-summary`);
  if (!wrap) return;
  if (!data || !getToken()) { wrap.style.display = 'none'; return; }
  const bar = document.getElementById(`${prefix}-xp-bar`);
  if (bar) {
    bar.title = '';
    if (Number.isSafeInteger(data.coinXpUntilNext)) bar.setAttribute('data-tooltip', `${data.coinXpUntilNext.toLocaleString()} XP until next GC`);
    else bar.removeAttribute('data-tooltip');
  }
  const { level = 0, title = null, bonusHeartbeatXp = 0, bonusHeartbeatXpFree = 0 } = data;
  const levelEl  = document.getElementById(`${prefix}-xp-level`);
  const titleEl  = document.getElementById(`${prefix}-xp-title`);
  const hbRateEl = document.getElementById(`${prefix}-xp-hb-rate`);
  if (!levelEl || !titleEl) return;
  levelEl.textContent = `Lvl ${level}`;
  titleEl.textContent = title || '';
  if (hbRateEl) hbRateEl.textContent = _hbRateText(bonusHeartbeatXp, bonusHeartbeatXpFree);
  if (prefix === 'play') {
    const kicker = wrap.querySelector('.play-xp-kicker');
    if (kicker) kicker.textContent = getUsername() || 'Player';
  }
  wrap.style.display = '';
}

export function renderBooksXpSummary(data, opts = {}) {
  if (isTrackerSimplified()) return;
  renderJobXpSummary(data);
  updateDiamondsDisplay(getToken() ? data?.diamondsBalance : null, data);
  updateRubiesDisplay(getToken() ? data?.rubiesBalance : null, data);
  updateEmeraldsDisplay(getToken() ? data?.emeraldsBalance : null, data);
  const xp = Math.floor(Number(data?.xp) || 0);
  _xpApply(xp, data || null, opts.fromXp);
  _renderXpSummary('books', data);
  _renderXpSummary('play', data);
  const profileHeartbeat = document.getElementById('profile-xp-hb-rate');
  if (profileHeartbeat) profileHeartbeat.textContent = _hbRateText(data?.bonusHeartbeatXp || 0, data?.bonusHeartbeatXpFree || 0);
  const profileBoost = document.getElementById('profile-xp-boost-earned');
  if (profileBoost) profileBoost.innerHTML = _xpBoostHtml(Number(data?.xpBoostPct) || 0, Math.floor(Number(data?.xpFromBoost) || 0));
}

// Separate progression: one point per recorded non-heartbeat event, without XP boosts.
let _jobToken = null, _jobDisplayedXp = null, _jobTargetXp = null, _jobData = null;
let _jobDisplayedRubyEvents = null, _jobTargetRubyEvents = null;
let _jobFrame = null, _jobAnimationGeneration = 0;

function _animateJobXp() {
  if (_jobFrame !== null || (_jobDisplayedXp === _jobTargetXp && _jobDisplayedRubyEvents === _jobTargetRubyEvents)) return;
  const from = _jobDisplayedXp, to = _jobTargetXp;
  const fromRuby = _jobDisplayedRubyEvents, toRuby = _jobTargetRubyEvents;
  const level = Math.floor((-1 + Math.sqrt(1 + 8 * to / 1000)) / 2);
  const duration = Math.max(1, level) * XP_ANIM_MS_PER_LEVEL;
  const start = performance.now(), generation = _jobAnimationGeneration;
  const resume=()=>{_jobFrame=requestAnimationFrame(step);};
  function step(now) {
    if (generation !== _jobAnimationGeneration) return;
    if (waitForCameraIdle(resume)) return;
    _jobFrame = null;
    if (getToken() !== _jobToken) { renderJobXpSummary(null); return; }
    const progress = Math.min(1, Math.max(0, (now - start) / duration));
    _jobDisplayedXp = from + (to - from) * progress;
    _jobDisplayedRubyEvents = _jobTargetRubyEvents === null ? null :
      fromRuby !== null && toRuby !== null ? fromRuby + (toRuby - fromRuby) * progress : _jobTargetRubyEvents;
    _renderJobXpSummary(_jobData, _jobDisplayedXp, true, _jobDisplayedRubyEvents);
    if (progress < 1) _jobFrame = requestAnimationFrame(step);
    else _animateJobXp();
  }
  _jobFrame = requestAnimationFrame(step);
}

export function renderJobXpSummary(data) {
  const token = getToken();
  const visible = !isTrackerSimplified() && !!token && Number.isSafeInteger(data?.jobXp);
  const xp = visible ? Math.max(0, data.jobXp) : 0;
  const rubyEvents = visible && Number.isSafeInteger(data?.diamondEventsUntilNext) ? Math.max(0, data.diamondEventsUntilNext) : null;
  _jobData = data;
  if (!visible || token !== _jobToken || _jobDisplayedXp === null || xp < _jobTargetXp) {
    if (_jobFrame !== null) cancelAnimationFrame(_jobFrame);
    _jobFrame = null;
    _jobAnimationGeneration++;
    _jobToken = visible ? token : null;
    _jobDisplayedXp = visible ? xp : null;
    _jobTargetXp = visible ? xp : null;
    _jobDisplayedRubyEvents = _jobTargetRubyEvents = rubyEvents;
    _renderJobXpSummary(data, xp, visible, rubyEvents);
    return;
  }
  _jobTargetXp = xp;
  _jobTargetRubyEvents = rubyEvents;
  if (_jobDisplayedRubyEvents === null || rubyEvents === null) _jobDisplayedRubyEvents = rubyEvents;
  // Retain the current tween on repeat snapshots; coalesce subsequent gains
  // into one next target instead of accumulating a queue for every SSE event.
  _renderJobXpSummary(data, _jobDisplayedXp, true, _jobDisplayedRubyEvents);
  _animateJobXp();
}

window.addEventListener('tracker-display-change', () => {
  if (!isTrackerSimplified()) return;
  _animGen++;
  _animQueue = [];
  _animRunning = false;
  _displayedXp = _displayedBoostXp = _latestXpData = null;
  renderJobXpSummary(null);
});

function _renderJobXpSummary(data, displayedXp, visible, displayedRubyEvents) {
  const xp = Math.floor(displayedXp);
  const level = Math.floor((-1 + Math.sqrt(1 + 8 * xp / 1000)) / 2);
  const { levelXp, nextLevelXp } = _xpLevelBounds(xp);
  // Keep fractional EV in the fill so single-event awards animate between frames.
  const pct = Math.max(0, Math.min(100, 100 * (displayedXp - levelXp) / (nextLevelXp - levelXp)));
  for (const prefix of ['books', 'play', 'profile']) {
    const wrap = document.getElementById(`${prefix}-job-xp`);
    if (!wrap) continue;
    wrap.hidden = !visible;
    wrap.title = '';
    wrap.removeAttribute('data-tooltip');
    const bar = document.getElementById(`${prefix}-job-xp-bar`);
    const nextRuby = document.getElementById(`${prefix}-job-xp-next-ruby`);
    if (nextRuby) nextRuby.hidden = !visible || !Number.isSafeInteger(data?.diamondEventsUntilNext);
    const rubyCost = document.getElementById(`${prefix}-job-xp-ruby-cost`);
    if (rubyCost) {
      const rate = data?.diamondEventsPerDiamond;
      rubyCost.hidden = !visible || !Number.isFinite(rate) || rate <= 0;
      if (!rubyCost.hidden) rubyCost.textContent = `${Math.ceil(rate).toLocaleString()} EV / ruby`;
    }
    if (bar && visible && Number.isSafeInteger(data?.diamondEventsUntilNext)) {
      const events = Math.max(0, Math.ceil(displayedRubyEvents ?? data.diamondEventsUntilNext));
      bar.setAttribute('data-tooltip', `${events.toLocaleString()} XP event${events === 1 ? '' : 's'} until next ruby`);
      if (nextRuby) nextRuby.textContent = `${events.toLocaleString()} EV to next ruby`;
    } else bar?.removeAttribute('data-tooltip');
    const fill = document.getElementById(`${prefix}-job-xp-fill`);
    if (fill) fill.style.width = `${pct}%`;
    if (prefix === 'play' || prefix === 'books') {
      const miniBar = document.getElementById(`${prefix}-xp-mini-job`);
      const miniFill = document.getElementById(`${prefix}-xp-mini-job-fill`);
      if (miniBar) miniBar.hidden = !visible;
      if (miniFill) miniFill.style.width = visible ? `${pct}%` : '0%';
    }
    const levelEl = document.getElementById(`${prefix}-job-xp-level`);
    if (levelEl) levelEl.textContent = visible ? `Job Lvl ${level}` : '';
    const titleEl = document.getElementById(`${prefix}-job-xp-title`);
    if (titleEl) titleEl.textContent = visible ? t('job.title.' + Math.min(level, 20)) : '';
    const label = document.getElementById(`${prefix}-job-xp-label`);
    if (label) {
      const html = visible ? `<span class="job-xp-val">${xp.toLocaleString()} EV</span> · ${(nextLevelXp - xp).toLocaleString()} to next LVL` : '';
      if (label.innerHTML !== html) label.innerHTML = html;
    }
    wrap.setAttribute('aria-label', visible ? `Job events: level ${level}, ${xp} of ${nextLevelXp}` : 'Job events');
  }
}

function renderXpBlock(data) {
  const { level = 0, title = null, coinsBalance = 0, xpFromBoost = 0, xpBoostPct = 0,
          totalBooks = 0, createdBooks = 0, booksPlayed = 0, totalRuns = 0, wins = 0, deaths = 0, battles = 0,
          bonusHeartbeatXp = 0, bonusHeartbeatXpFree = 0 } = data;
  const xpFromBoostWhole = Math.floor(Number(xpFromBoost) || 0);
  setCurrentUserLevel(level);
  renderBooksXpSummary(data);
  const levelBadge = document.getElementById('profile-level-badge');
  const titleText = document.getElementById('profile-title-text');
  if (levelBadge) levelBadge.textContent = `Lvl ${level}`;
  if (titleText) titleText.textContent = title || '';
  const hbRateEl = document.getElementById('profile-xp-hb-rate');
  if (hbRateEl) hbRateEl.textContent = _hbRateText(bonusHeartbeatXp, bonusHeartbeatXpFree);
  const boostEl = document.getElementById('profile-xp-boost-earned');
  if (boostEl) boostEl.innerHTML = _xpBoostHtml(xpBoostPct, xpFromBoostWhole);
  updateCoinsDisplay(coinsBalance);
  const statsEl = document.getElementById('profile-own-stats');
  if (statsEl) {
    statsEl.innerHTML = profileStatsHtml({
      ...data, totalBooks, createdBooks, booksPlayed, totalRuns,
      wins, losses: deaths, battles,
    });
  }
}

// Reuse core/util.js compression; cropping still needs compressToBlob for its existing canvas.

const IMG_MAX_BYTES = 256 * 1024;

// ── Crop ──────────────────────────────────────────────────────────────────────

const CROP_SIZE = 320;

let _cropImage   = null;
let _cropOffsetX = 0;
let _cropOffsetY = 0;
let _cropScale   = 1;
let _cropDragging  = false;
let _cropDragStartX = 0;
let _cropDragStartY = 0;
let _cropDragOriginX = 0;
let _cropDragOriginY = 0;

function drawCrop() {
  const canvas = document.getElementById('crop-canvas');
  const ctx    = canvas.getContext('2d');
  ctx.clearRect(0, 0, CROP_SIZE, CROP_SIZE);
  if (!_cropImage) return;
  ctx.drawImage(_cropImage, _cropOffsetX, _cropOffsetY, _cropImage.width * _cropScale, _cropImage.height * _cropScale);
}

function clampCropOffsets() {
  const w = _cropImage.width  * _cropScale;
  const h = _cropImage.height * _cropScale;
  if (w < CROP_SIZE) { _cropScale = CROP_SIZE / _cropImage.width;  clampCropOffsets(); return; }
  if (h < CROP_SIZE) { _cropScale = CROP_SIZE / _cropImage.height; clampCropOffsets(); return; }
  _cropOffsetX = Math.min(0, Math.max(CROP_SIZE - w, _cropOffsetX));
  _cropOffsetY = Math.min(0, Math.max(CROP_SIZE - h, _cropOffsetY));
}

function openCropModal(file) {
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      _cropImage   = img;
      _cropScale   = Math.max(CROP_SIZE / img.width, CROP_SIZE / img.height);
      _cropOffsetX = (CROP_SIZE - img.width  * _cropScale) / 2;
      _cropOffsetY = (CROP_SIZE - img.height * _cropScale) / 2;
      const canvas = document.getElementById('crop-canvas');
      canvas.width  = CROP_SIZE;
      canvas.height = CROP_SIZE;
      drawCrop();
      document.getElementById('crop-modal-overlay').classList.add('active');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function closeCropModal() {
  const overlay = document.getElementById('crop-modal-overlay');
  overlay.classList.remove('active');
  overlay._cropAc?.abort();
  overlay._cropAc = null;
  _cropImage = null;
}

async function confirmCrop() {
  if (!_cropImage) return;
  const out = document.createElement('canvas');
  out.width  = 512;
  out.height = 512;
  const ctx = out.getContext('2d');
  const sx  = -_cropOffsetX / _cropScale;
  const sy  = -_cropOffsetY / _cropScale;
  const sw  =  CROP_SIZE    / _cropScale;
  ctx.drawImage(_cropImage, sx, sy, sw, sw, 0, 0, 512, 512);
  const blob = await compressToBlob(out, IMG_MAX_BYTES);
  if (!blob) return;
  closeCropModal();
  try {
    const res  = await apiFetch('/api/profile/avatar', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
    const data = await res.json();
    if (res.ok) updateAvatarUI(data.avatarUrl ? `${data.avatarUrl}?t=${Date.now()}` : null);
  } catch (_) {
    document.getElementById('profile-error').textContent = t('err.avatar');
  }
}

// ── Profile modal ─────────────────────────────────────────────────────────────

export async function openProfileModal() {
  const generation = ++_profileModalGeneration, token = getToken();
  const isCurrent = () => generation === _profileModalGeneration && token === getToken();
  document.getElementById('profile-error').textContent = '';
  document.getElementById('profile-current-password').value = '';
  document.getElementById('profile-new-password').value     = '';
  document.getElementById('profile-confirm-password').value = '';
  try {
    const res  = await apiFetch('/api/profile');
    const data = await res.json();
    if (!isCurrent()) return;
    _hooks.onRewardSnapshot?.(data);
    document.getElementById('profile-username-input').value = data.username || '';
    document.getElementById('profile-public-cb').checked    = data.publicProfile || false;
    document.getElementById('profile-hide-feed-cb').checked = data.hideFeed || false;
    const emailInput = document.getElementById('profile-email-input');
    if (emailInput) { emailInput.value = data.email || ''; document.getElementById('profile-email-error').textContent = ''; }
    updateAvatarUI(data.avatarUrl);
    renderXpBlock(data);
    const dnRow = document.getElementById('profile-display-name-row');
    if (dnRow) {
      dnRow.style.display = data.isAuthor ? '' : 'none';
      const dnInput = document.getElementById('profile-display-name-input');
      if (dnInput) dnInput.value = data.displayName || '';
    }
  } catch (_) {
    if (!isCurrent()) return;
    document.getElementById('profile-error').textContent = t('profile.load_failed');
  }
  if (!isCurrent()) return;
  document.getElementById('profile-modal-overlay').classList.add('active');
  // No default focus: on desktop it needlessly selects the username field,
  // and on mobile focusing an input pops the keyboard over half the modal.
}

export function closeProfileModal() {
  _profileModalGeneration++;
  document.getElementById('profile-modal-overlay').classList.remove('active');
}

async function saveProfile() {
  const errEl = document.getElementById('profile-error');
  errEl.textContent = '';
  const username        = document.getElementById('profile-username-input').value.trim();
  const currentPassword = document.getElementById('profile-current-password').value;
  const newPassword     = document.getElementById('profile-new-password').value;
  const confirmPassword = document.getElementById('profile-confirm-password').value;
  if (newPassword && newPassword !== confirmPassword) { errEl.textContent = t('err.passwords_mismatch'); return; }
  const body = { username, publicProfile: document.getElementById('profile-public-cb').checked, hideFeed: document.getElementById('profile-hide-feed-cb').checked };
  if (newPassword) { body.currentPassword = currentPassword; body.newPassword = newPassword; }
  const dnInput = document.getElementById('profile-display-name-input');
  if (dnInput) body.displayName = dnInput.value.trim();
  const emailInput = document.getElementById('profile-email-input');
  if (emailInput) body.email = emailInput.value.trim();
  try {
    const res  = await apiFetch('/api/profile', { method: 'PATCH', body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) {
      const emailErrEl = document.getElementById('profile-email-error');
      if (emailErrEl) emailErrEl.textContent = data.errors?.email || '';
      const otherErrors = Object.entries(data.errors || {}).filter(([k]) => k !== 'email').map(([, v]) => v).join(' ');
      errEl.textContent = otherErrors || data.error || t('err.save');
      return;
    }
    const emailErrEl = document.getElementById('profile-email-error');
    if (emailErrEl) emailErrEl.textContent = '';
    _hooks.onRewardSnapshot?.(data);
    setUsername(data.username);
    _hooks.onSaveSuccess?.(data);
    closeProfileModal();
  } catch (_) {
    errEl.textContent = t('err.connect');
  }
}

// ── Init ──────────────────────────────────────────────────────────────────────

export function initProfile() {
  const profileButton = document.getElementById('profile-btn');
  const profileUsernames = document.querySelectorAll('.profile-button-username');
  if (profileUsernames.length) {
    const updateUsername = () => {
      const username = getToken() ? getUsername() || '' : '';
      for (const element of profileUsernames) element.textContent = username;
    };
    window.addEventListener('username-change', updateUsername);
    window.addEventListener('auth-token-change', updateUsername);
    window.addEventListener('storage', event => {
      if (event.key === null || event.key === 'gamebook_username' || event.key === 'gamebook_auth_token') updateUsername();
    });
    updateUsername();
  }
  const bannerTools = document.getElementById('app-banner-tools');
  if (profileButton && bannerTools && window.matchMedia) {
    const desktopParent = profileButton.parentNode;
    const desktopNext = profileButton.nextSibling;
    const mobile = window.matchMedia('(max-width: 768px)');
    const placeProfileButton = () => {
      if (mobile.matches) bannerTools.appendChild(profileButton);
      else desktopParent.insertBefore(profileButton, desktopNext);
    };
    mobile.addEventListener('change', placeProfileButton);
    placeProfileButton();
  }
  document.getElementById('profile-btn')?.addEventListener('click', openProfileModal);
  document.getElementById('mobile-books-profile-btn')?.addEventListener('click', openProfileModal);
  document.getElementById('profile-cancel-btn')?.addEventListener('click', closeProfileModal);
  document.getElementById('profile-modal-close')?.addEventListener('click', closeProfileModal);
  document.getElementById('profile-modal-overlay')?.addEventListener('click', e => {
    if (e.target === e.currentTarget && _hooks.getMousedownOverlay?.() === e.currentTarget) closeProfileModal();
  });
  document.getElementById('profile-save-btn')?.addEventListener('click', saveProfile);
  document.getElementById('profile-username-input')?.addEventListener('keydown', e => {
    if (e.key === 'Enter')  saveProfile();
    if (e.key === 'Escape') closeProfileModal();
  });
  document.getElementById('profile-change-avatar-btn')?.addEventListener('click', () =>
    document.getElementById('profile-avatar-file').click()
  );
  document.getElementById('profile-avatar-file')?.addEventListener('change', e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    openCropModal(file);
  });

  document.getElementById('crop-cancel-btn')?.addEventListener('click', closeCropModal);
  document.getElementById('crop-confirm-btn')?.addEventListener('click', confirmCrop);

  const cropViewport = document.getElementById('crop-viewport');
  if (cropViewport) {
    function onCropPointerDown(e) {
      e.preventDefault();
      _cropDragging = true;
      const pt = e.touches ? e.touches[0] : e;
      _cropDragStartX  = pt.clientX;
      _cropDragStartY  = pt.clientY;
      _cropDragOriginX = _cropOffsetX;
      _cropDragOriginY = _cropOffsetY;
    }
    function onCropPointerMove(e) {
      if (!_cropDragging || !_cropImage) return;
      e.preventDefault();
      const pt = e.touches ? e.touches[0] : e;
      _cropOffsetX = _cropDragOriginX + (pt.clientX - _cropDragStartX);
      _cropOffsetY = _cropDragOriginY + (pt.clientY - _cropDragStartY);
      clampCropOffsets();
      drawCrop();
    }
    function onCropPointerUp() { _cropDragging = false; }

    const ac = new AbortController();
    const sig = { signal: ac.signal };
    cropViewport.addEventListener('mousedown',  onCropPointerDown);
    cropViewport.addEventListener('touchstart', onCropPointerDown, { passive: false });
    window.addEventListener('mousemove',  onCropPointerMove, sig);
    window.addEventListener('touchmove',  onCropPointerMove, { ...sig, passive: false });
    window.addEventListener('mouseup',    onCropPointerUp,   sig);
    window.addEventListener('touchend',   onCropPointerUp,   sig);
    document.getElementById('crop-modal-overlay')._cropAc = ac;
  }
}
