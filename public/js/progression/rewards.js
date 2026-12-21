// rewards.js - XP/coin floater queue and reward snapshot processing

import { getToken, getUsername } from '../core/state.js';
import { updateCoinsDisplay, refreshCoinsDisplay, updateShopSnapshot, COIN_SVG } from './shop.js';
import { renderBooksXpSummary } from '../account/profile.js';
import { updateDiamondsDisplay, DIAMOND_SVG } from './diamonds.js';
import { updateEmeraldsDisplay, EMERALD_SVG } from './emeralds.js';
import { updateRubiesDisplay, RUBY_SVG } from './rubies.js';
import { closeBlackMarket } from './exchange-shop.js';
import { updateHeartbeatCoinsDisplay } from './heartbeat-coins.js';
import { readRewardCache, saveRewardCache, clearRewardCache } from './snapshot-cache.js';
import { _broadcastLiveEvent } from '../core/livetab.js';
import { _scheduleLiveUiRefresh } from '../community/notif.js';
import { escapeHtml } from '../core/util.js';
import { floatiesEnabled } from './floaties.js';
import { rewardFloaterTypeEnabled } from './floater-policy.js';
import { enqueueRewardFloater, clearRewardFloaters } from './floater-queue.js';
import { waitForCameraIdle } from '../graph/camera-motion.js';
import { activeSeasonalEvents } from '../seasonal-events/calendar.js';
import { cursorDesigns } from '../seasonal-events/cursor-designs.js';
import { t } from '../i18n.js';

// ── State ─────────────────────────────────────────────────────────────────────
let _lastRewardXp        = null;
let _lastRewardCoins     = null;
let _lastCoinsEarned     = null;
let _lastRewardLevel     = null;
let _lastHeartbeatGold   = null;
let _lastHeartbeatXp = null;
let _hasCompanionRewards = false;
const _rewardAccumSurvival = new Map();
const _lastCompanionRewards = new Map();
const _rewardAccumCompanionXp = new Map();
const _rewardAccumCompanionLevels = new Map();
const survivalPhrases = ['Surviving', 'Running', 'Hiding', 'Escaping', 'Fleeing', 'Sneaking', 'Dodging', 'Cowering', 'Trembling', 'Scrambling'];
let _lastEmeraldsEarned = null, _lastEmeraldsBought = null;
let _lastDiamondsEarned  = null;
let _lastRubiesEarned = null;
let _lastDiamondsBought = null;
let _lastRubiesBought = null;
let _lastCollectibleRubies = null;
let _lastRewardUserKey   = null;
let _rewardAccumXp       = 0;
let _rewardAccumCoins    = 0;
let _rewardFlushTimer    = null;
let _rewardProfileTimer  = null;
let _pendingSummary = null;
let _rewardLayoutObserver = null;
let _rewardBodyObserver = null;
const REWARD_LAYOUT_ANCHORS = ['play-bottom-stack','play-btn-row','app-banner-community','dice-roller-wrap','feed-panel','landing-right','graph-container','covers-panel','landing-wrapper','books-screen','main-screen'];

function rewardAnchorTransition(event) {
  if (REWARD_LAYOUT_ANCHORS.includes(event.target?.id)) _positionRewardLayer();
}

function flushRewardSummary() {
  if (!_pendingSummary) return;
  const {data,opts}=_pendingSummary;_pendingSummary=null;
  renderBooksXpSummary(data,opts);
}

function updateRewardSummary(data,opts={}) {
  const fromXp=_pendingSummary?.opts.fromXp ?? opts.fromXp;
  _pendingSummary={data,opts:{...opts,fromXp}};
  if (!waitForCameraIdle(flushRewardSummary)) flushRewardSummary();
}

function readCompanionRewards(rewards, xpDelta, baseline = false) {
  const bonuses = [];
  const levels = [];
  const earnedRubies = [];
  const earnedDiamonds = [];
  const earnedEmeralds = [];
  if (!rewards || typeof rewards !== 'object') return { bonuses, levels, earnedRubies, earnedDiamonds, earnedEmeralds };
  baseline ||= !_hasCompanionRewards;
  _hasCompanionRewards = true;
  let remaining = Math.max(0, xpDelta);
  for (const [id, reward] of Object.entries(rewards)) {
    const { xp, level, heartbeat } = reward || {};
    if (!Number.isSafeInteger(xp) || xp < 0 || !Number.isSafeInteger(level) || level < 0) continue;
    const rubies = Number.isSafeInteger(reward.rubies) && reward.rubies > 0 ? reward.rubies : 0;
    const diamonds = Number.isSafeInteger(reward.diamonds) && reward.diamonds > 0 ? reward.diamonds : 0;
    const emeralds = Math.max(0,Number(reward.emeralds)||0);
    const last = _lastCompanionRewards.get(id) || { xp: 0, level: 0, rubies: 0, diamonds: 0, emeralds:0 };
    const amount = baseline ? 0 : Math.min(remaining, Math.max(0, xp - last.xp));
    if (amount > 0) bonuses.push({ id, amount, heartbeat: heartbeat === true });
    if (!baseline && level > last.level) levels.push({ id, level });
    if (!baseline && rubies > last.rubies) earnedRubies.push({ id, amount: rubies - last.rubies });
    if (!baseline && diamonds > last.diamonds) earnedDiamonds.push({ id, amount: diamonds - last.diamonds });
    if (!baseline && emeralds > (last.emeralds || 0)) earnedEmeralds.push({ id, amount:emeralds-(last.emeralds || 0) });
    if (xp > last.xp || level > last.level || rubies > last.rubies || diamonds > last.diamonds || emeralds > (last.emeralds || 0)) {
      _lastCompanionRewards.set(id, {
        xp: Math.max(last.xp, xp), level: Math.max(last.level, level),
        rubies: Math.max(last.rubies, rubies), diamonds: Math.max(last.diamonds, diamonds), emeralds:Math.max(last.emeralds || 0,emeralds),
      });
    }
    remaining -= amount;
  }
  return { bonuses, levels, earnedRubies, earnedDiamonds, earnedEmeralds };
}

window.addEventListener('floaties-change', () => {
  if (floatiesEnabled()) { _positionRewardLayer(); return; }
  _rewardLayoutObserver?.disconnect(); _rewardLayoutObserver = null;
  _rewardBodyObserver?.disconnect(); _rewardBodyObserver = null;
  document.removeEventListener('transitionend', rewardAnchorTransition);
  clearRewardFloaters('personal');
  _rewardAccumXp = 0; _rewardAccumCoins = 0; _rewardAccumSurvival.clear();
  _rewardAccumCompanionXp.clear(); _rewardAccumCompanionLevels.clear();
  clearTimeout(_rewardFlushTimer); _rewardFlushTimer = null;
});

// ── Floater queue ─────────────────────────────────────────────────────────────
export function _positionRewardLayer() {
  if (!floatiesEnabled()) return;
  if (waitForCameraIdle(_positionRewardLayer)) return;
  const layer = document.getElementById('reward-float-layer');
  if (!layer) return;
  // Layout changes update the anchors; spawning a chip never measures the page.
  if (!_rewardLayoutObserver && typeof ResizeObserver!=='undefined') {
    _rewardLayoutObserver=new ResizeObserver(_positionRewardLayer);
    for (const id of REWARD_LAYOUT_ANCHORS) {
      const anchor=document.getElementById(id);if(anchor)_rewardLayoutObserver.observe(anchor);
    }
  }
  if (!_rewardBodyObserver && typeof MutationObserver!=='undefined') {
    _rewardBodyObserver=new MutationObserver(_positionRewardLayer);
    _rewardBodyObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
    for (const id of REWARD_LAYOUT_ANCHORS) {
      const anchor=document.getElementById(id);
      if (anchor) _rewardBodyObserver.observe(anchor,{attributes:true,attributeFilter:['class','style']});
    }
    document.addEventListener('transitionend', rewardAnchorTransition);
  }
  const booksVisible = document.getElementById('books-screen')?.style.display !== 'none'
    && document.getElementById('landing-wrapper')?.style.display !== 'none';
  const mainVisible = document.getElementById('main-screen')?.style.display !== 'none';
  // Read panel geometry before changing styles so a reward arriving during a
  // camera animation does not force layout between our own writes and reads.
  let left = '', right = '', transform = '', alignItems = 'flex-end';
  const landingFullyCollapsed =
    document.body.classList.contains('covers-collapsed') &&
    document.body.classList.contains('right-collapsed') &&
    document.body.classList.contains('feed-collapsed');
  if (booksVisible && landingFullyCollapsed) {
    left = '50%'; right = 'auto'; transform = 'translateX(-50%)'; alignItems = 'center';
  } else if (booksVisible) {
    const feed = document.getElementById('feed-panel');
    const rightPanel = document.getElementById('landing-right');
    const feedRect = feed?.getBoundingClientRect();
    const rightRect = rightPanel?.getBoundingClientRect();
    if (feedRect && rightRect && rightRect.left > feedRect.right) {
      const centerX = feedRect.right + ((rightRect.left - feedRect.right) / 2);
      left = `${Math.round(centerX)}px`; right = 'auto';
      transform = 'translateX(-50%)'; alignItems = 'center';
    }
  }
  if (mainVisible && !left) {
    // Measure the actual row containers, not wrapped or reversed child buttons.
    const playStack = document.getElementById('play-bottom-stack');
    const btnRow    = document.getElementById('play-btn-row');
    const stackRect = playStack?.getBoundingClientRect();
    const rowRect   = btnRow?.getBoundingClientRect();
    if (stackRect && rowRect && rowRect.left > stackRect.right) {
      const centerX = stackRect.right + ((rowRect.left - stackRect.right) / 2);
      left = `${Math.round(centerX)}px`; right = 'auto';
      transform = 'translateX(-50%)'; alignItems = 'center';
    }
  }
  // Mobile feedback shares the clear bottom lane to the left of visible actions.
  // Measure only on existing layout notifications, never for each reward chip.
  let mobileRight = '';
  if (window.matchMedia?.('(max-width: 768px)')?.matches) {
    const edges = ['app-banner-community', 'play-btn-row'].flatMap(id => {
      const element = document.getElementById(id), rect = element?.getBoundingClientRect();
      return rect?.width > 0 && rect.height > 0 && rect.bottom > innerHeight - 120
        && rect.top < innerHeight && getComputedStyle(element).visibility !== 'hidden' ? [rect.left] : [];
    });
    if (edges.length) mobileRight = `${Math.max(12, innerWidth - Math.min(...edges) + 8)}px`;
  }
  const rootStyle = document.documentElement?.style;
  if (rootStyle) {
    if (mobileRight) rootStyle.setProperty('--mobile-reward-right', mobileRight);
    else rootStyle.removeProperty('--mobile-reward-right');
  }
  window.dispatchEvent(new Event('reward-layer-layout'));
  Object.assign(layer.style, { left, right, bottom: '1rem', transform, alignItems });
  // Dialog top layers inherit these anchors without measuring layout when a chip spawns.
  if (rootStyle) {
    for (const [name, value] of [['--personal-reward-left', left], ['--personal-reward-transform', transform]]) {
      if (rootStyle.getPropertyValue(name) === value) continue;
      if (value) rootStyle.setProperty(name, value);
      else rootStyle.removeProperty(name);
    }
  }
}

function _spawnRewardFloater(type, html, decorate) {
  if (!floatiesEnabled() || !rewardFloaterTypeEnabled('personal', type)) return;
  enqueueRewardFloater('personal', type, html, decorate);
}

function _spawnCompanionFloater(type, id, text, prefix = '') {
  const design = Object.values(cursorDesigns).flat().find(item => item.id === id);
  if (!design) return;
  _spawnRewardFloater(type, `${prefix}<span>${escapeHtml(text(design.label))}</span>`, chip => {
    const icon = document.createElement('span');
    icon.className = 'companion-reward-icon';
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', design.label);
    design.create({ host: icon, staticIcon: true });
    chip.prepend(icon);
  });
}

function _spawnGemFloaties(type, icon, total, purchases, companionAwards) {
  if (!total) return;
  for (const { id, amount } of companionAwards) {
    const shown = Math.min(total - purchases, amount);
    if (shown <= 0) break;
    _spawnCompanionFloater(type, id, () => `+${shown.toLocaleString()}`, icon);
    total -= shown;
  }
  if (total > 0) _spawnRewardFloater(type, `${icon}<span>+${total.toLocaleString()}</span>`);
}

function _queueRewardFloater(xpDelta, coinDelta, survivalDelta, survivalType, { bonuses, levels }) {
  if (!floatiesEnabled()) return;
  if (!rewardFloaterTypeEnabled('personal', 'coins')) coinDelta = 0;
  if (xpDelta <= 0 && coinDelta <= 0 && survivalDelta <= 0 && !bonuses.length && !levels.length) return;
  if (xpDelta > 0) _rewardAccumXp += xpDelta;
  if (coinDelta > 0) _rewardAccumCoins += coinDelta;
  if (survivalDelta > 0) _rewardAccumSurvival.set(survivalType, (_rewardAccumSurvival.get(survivalType) || 0) + survivalDelta);
  for (const { id, amount } of bonuses) {
    _rewardAccumCompanionXp.set(id, (_rewardAccumCompanionXp.get(id) || 0) + amount);
  }
  for (const { id, level } of levels) _rewardAccumCompanionLevels.set(id, level);
  if (_rewardFlushTimer) return;
  _rewardFlushTimer = setTimeout(() => {
    const xp = _rewardAccumXp; const coins = _rewardAccumCoins;
    const survival = [..._rewardAccumSurvival];
    const companions = [..._rewardAccumCompanionXp];
    const reachedLevels = [..._rewardAccumCompanionLevels];
    _rewardAccumSurvival.clear();
    _rewardAccumCompanionXp.clear();
    _rewardAccumCompanionLevels.clear();
    _rewardAccumXp = 0; _rewardAccumCoins = 0; _rewardFlushTimer = null;
    if (xp > 0)    _spawnRewardFloater('xp',    `<span>+${xp.toLocaleString()} XP</span>`);
    for (const [type, amount] of survival) {
      const phrase = survivalPhrases[Math.floor(Math.random() * survivalPhrases.length)];
      _spawnRewardFloater(type, `<span>+${amount.toLocaleString()} XP for ${phrase.toLowerCase()}</span>`);
    }
    for (const [id, amount] of companions) {
      _spawnCompanionFloater('companion-xp', id, () => `+${amount.toLocaleString()} XP`);
    }
    for (const [id, level] of reachedLevels) {
      _spawnCompanionFloater('companion-level', id, name => t('companions.level_floater', { name, level }));
    }
    if (coins > 0 && rewardFloaterTypeEnabled('personal', 'coins')) _spawnRewardFloater('coins', `${COIN_SVG}<span>+${coins.toLocaleString()}</span>`);
  }, 750);
}

// ── Snapshot processing ───────────────────────────────────────────────────────
export function _resetRewardSnapshotState() {
  _pendingSummary = null;
  updateShopSnapshot(null);
  clearRewardCache();
  closeBlackMarket();
  updateRubiesDisplay(null);
  _lastRubiesEarned = null;
  _lastRubiesBought = null;
  _lastCollectibleRubies = null;
  updateDiamondsDisplay(null);
  updateEmeraldsDisplay(null);
  updateHeartbeatCoinsDisplay(null);
  _lastHeartbeatGold = null;
  _lastHeartbeatXp = null; _rewardAccumSurvival.clear();
  _hasCompanionRewards = false;
  _lastCompanionRewards.clear(); _rewardAccumCompanionXp.clear(); _rewardAccumCompanionLevels.clear();
  _lastEmeraldsEarned = _lastEmeraldsBought = null;
  _lastDiamondsEarned = null;
  _lastDiamondsBought = null;
  _lastRewardXp = null; _lastRewardCoins = null; _lastRewardLevel = null;
  _lastCoinsEarned = null;
  _lastRewardUserKey = null; _rewardAccumXp = 0; _rewardAccumCoins = 0;
  if (_rewardFlushTimer) { clearTimeout(_rewardFlushTimer); _rewardFlushTimer = null; }
  clearRewardFloaters('personal');
}

// Return XP, coin, and level deltas; the first snapshot establishes a baseline.
export async function _restoreRewardSnapshot() {
  const token = getToken();
  const cached = await readRewardCache();
  if (getToken() === token && _lastRewardXp === null && cached) _processRewardSnapshot(cached, { broadcast: false, cache: false });
}

export function _processRewardSnapshot(data, opts = {}) {
  const { broadcast = true, cache = true } = opts;
  if (!data || typeof data !== 'object') return null;
  const xp    = Number(data.xp); const coins = Number(data.coinsBalance);
  const level = Number(data.level); const title = data.title || '';
  const rewardUserKey = String(data.userId ?? getUsername() ?? '');
  if (!Number.isFinite(xp) || !Number.isFinite(coins) || !Number.isFinite(level)) { updateRewardSummary(data); return null; }
  if (_lastRewardUserKey !== null && rewardUserKey && _lastRewardUserKey !== rewardUserKey) {
    _resetRewardSnapshotState();
  }
  updateShopSnapshot(data);
  updateCoinsDisplay(coins);
  updateHeartbeatCoinsDisplay(data);
  const heartbeatGold = Number(data.heartbeatGoldEarned) || 0;
  const showCoins = rewardFloaterTypeEnabled('personal', 'coins');
  const silentGold = !showCoins || _lastHeartbeatGold === null ? 0 : Math.max(0, heartbeatGold - _lastHeartbeatGold);
  _lastHeartbeatGold = heartbeatGold;
  const heartbeatXp = Number(data.heartbeatXpEarned) || 0;
  const heartbeatDelta = _lastHeartbeatXp === null ? 0 : Math.max(0, heartbeatXp - _lastHeartbeatXp);
  _lastHeartbeatXp = heartbeatXp;
  const rubiesEarned = data.rubiesEarned;
  const rubiesBought = data.rubiesBought;
  const rubyPurchases = Number.isSafeInteger(rubiesBought) && _lastRubiesBought !== null
    ? Math.max(0, rubiesBought - _lastRubiesBought) : 0;
  if (Number.isSafeInteger(rubiesBought)) _lastRubiesBought = rubiesBought;
  const collectibleRubies = Number(data.rubiesCollectibleEarned) || 0;
  // The confirmed companion claim already queued a floatie in the shared lane.
  const silentRubies = _lastCollectibleRubies === null ? 0 : Math.max(0,collectibleRubies-_lastCollectibleRubies);
  _lastCollectibleRubies = collectibleRubies;
  const rubyDelta = rewardFloaterTypeEnabled('personal', 'rubies')
    ? rubyPurchases + (Number.isSafeInteger(rubiesEarned) && _lastRubiesEarned !== null
      ? Math.max(0, rubiesEarned - _lastRubiesEarned - silentRubies) : 0) : 0;
  _lastRubiesEarned = Number.isSafeInteger(rubiesEarned) ? rubiesEarned : null;
  const diamondsEarned = data.diamondsEarned;
  const diamondsBought = data.diamondsBought;
  const diamondPurchases = Number.isSafeInteger(diamondsBought) && _lastDiamondsBought !== null
    ? Math.max(0, diamondsBought - _lastDiamondsBought) : 0;
  if (Number.isSafeInteger(diamondsBought)) _lastDiamondsBought = diamondsBought;
  const diamondDelta = rewardFloaterTypeEnabled('personal', 'diamonds')
    ? diamondPurchases + (Number.isSafeInteger(diamondsEarned) && _lastDiamondsEarned !== null
      ? Math.max(0, diamondsEarned - _lastDiamondsEarned) : 0) : 0;
  if (Number.isSafeInteger(diamondsEarned)) _lastDiamondsEarned = diamondsEarned;
  const emeraldPurchases = Number.isSafeInteger(data.emeraldsBought) && _lastEmeraldsBought !== null ? Math.max(0,data.emeraldsBought-_lastEmeraldsBought) : 0;
  const emeraldDelta = emeraldPurchases + (Number.isSafeInteger(data.emeraldsEarned) && _lastEmeraldsEarned !== null ? Math.max(0,data.emeraldsEarned-_lastEmeraldsEarned) : 0);
  if (Number.isSafeInteger(data.emeraldsBought)) _lastEmeraldsBought = data.emeraldsBought;
  if (Number.isSafeInteger(data.emeraldsEarned)) _lastEmeraldsEarned = data.emeraldsEarned;
  if (cache) saveRewardCache(data);
  const prevXp = _lastRewardXp;
  const coinsEarned = Number(data.coinCredits ?? data.coinsEarned);
  const coinsGained = !showCoins ? 0 : Number.isFinite(coinsEarned) && _lastCoinsEarned !== null
    ? Math.max(0,coinsEarned-_lastCoinsEarned) : Math.max(0,coins-(_lastRewardCoins??coins));
  _lastCoinsEarned = Number.isFinite(coinsEarned) ? coinsEarned : null;
  if (_lastRewardXp === null || _lastRewardCoins === null || _lastRewardLevel === null) {
    readCompanionRewards(data.companionRewards, 0, true);
    _lastRewardUserKey = rewardUserKey; _lastRewardXp = xp; _lastRewardCoins = coins;
    _lastRewardLevel = level;
    updateRewardSummary(data);
    if (broadcast) _broadcastLiveEvent('reward_snapshot', data); return null;
  }
  const xpDelta    = xp    - _lastRewardXp;
  const coinDelta  = coins - _lastRewardCoins;
  const levelDelta = level - _lastRewardLevel;
  _lastRewardUserKey = rewardUserKey; _lastRewardXp = xp; _lastRewardCoins = coins; _lastRewardLevel = level;
  updateRewardSummary(data, { fromXp: prevXp });
  if (broadcast) _broadcastLiveEvent('reward_snapshot', data);
  if (coinDelta > 0 || levelDelta > 0) _scheduleLiveUiRefresh({ notif: true }, 60);
  const companionRewards = readCompanionRewards(data.companionRewards, xpDelta);
  if (!floatiesEnabled()) return { xpDelta, coinDelta, levelDelta };
  const companionTotal = companionRewards.bonuses.reduce((total, bonus) => total + bonus.amount, 0);
  const companionHeartbeat = companionRewards.bonuses.reduce((total, bonus) => total + (bonus.heartbeat ? bonus.amount : 0), 0);
  const survivalType = heartbeatDelta > 0 && activeSeasonalEvents().find(event => event.heartbeatFloater)?.heartbeatFloater;
  const survival = survivalType
    ? Math.min(Math.max(0, xpDelta - companionTotal), Math.max(0, heartbeatDelta - companionHeartbeat)) : 0;
  if (xpDelta > 0 || coinsGained > silentGold || companionRewards.levels.length) _queueRewardFloater(
    Math.max(0, xpDelta - survival - companionTotal), Math.max(0, coinsGained - silentGold), survival, survivalType, companionRewards);
  // Profile fields and floater types keep the legacy wallet names. Companion
  // rewards use the displayed currency names.
  if (rubyDelta > 0) _spawnGemFloaties('rubies', RUBY_SVG, rubyDelta, rubyPurchases, companionRewards.earnedDiamonds);
  if (diamondDelta > 0) _spawnGemFloaties('diamonds', DIAMOND_SVG, diamondDelta, diamondPurchases, companionRewards.earnedRubies);
  if (emeraldDelta > 0) _spawnGemFloaties('emeralds', EMERALD_SVG, emeraldDelta, emeraldPurchases, companionRewards.earnedEmeralds);
  if (levelDelta > 0 && rewardFloaterTypeEnabled('personal', 'level')) {
    for (let i = 0; i < levelDelta; i++) {
      const reachedLevel = level - levelDelta + i + 1;
      _spawnRewardFloater('level', `<span class="reward-float-kicker">LEVEL UP!</span><span>Lvl ${reachedLevel}</span>${title ? `<span class="reward-float-title">${escapeHtml(title)}</span>` : ''}`);
    }
  }
  return { xpDelta, coinDelta, levelDelta };
}

export function _scheduleRewardProfileRefresh(delay = 750) {
  if (!getToken()) return;
  if (_rewardProfileTimer) clearTimeout(_rewardProfileTimer);
  _rewardProfileTimer = setTimeout(() => {
    _rewardProfileTimer = null;
    if (!waitForCameraIdle(refreshRewardProfile)) refreshRewardProfile();
  }, delay);
}

function refreshRewardProfile() {
  if (getToken()) refreshCoinsDisplay();
}
