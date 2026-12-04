import { loadingHtml } from '../ui-helpers/loading.js';
// Gold shop purchases and coin display.

import { apiFetch, getToken } from '../core/state.js';
import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';
import { COIN_SVG } from '../ui-helpers/coin-icon.js';
import { DIAMOND_SVG } from './diamonds.js';
import { initBlackMarket, updateBlackMarketSnapshot } from './exchange-shop.js';
export { COIN_SVG };

// Callbacks wired in by main.js at boot
let _hooks = {};
export function setShopHooks(h) { _hooks = h || {}; }

// One purchase each decade from level 10 through level 100.
function _undoFastTravelCap(level) {
  return Math.min(10, Math.floor(Math.max(level, 0) / 10));
}

// Three free uses through level 39, then one more each decade through level 100.
function _undoFtBase(level) {
  const lvl = level || 0;
  return Math.min(10, Math.max(3, Math.floor(lvl / 10)));
}

const SHOP_ITEMS = [
  {
    id:        'xp_boost',
    label:     () => t('shop.item.xp_boost.label'),
    costFn:    d => (d.xpBoostPurchased  || 0) + 1,
    desc:      () => { const cap = _shopData?.level || 0; return t('shop.item.xp_boost.desc', { cap: (cap * 0.1).toFixed(1) }); },
    statKey:   'xpBoostPurchased',
    totalLabel: d => t('shop.item.xp_boost.total', { total: (((d.level || 0) + (d.xpBoostPurchased || 0)) * 0.1).toFixed(1), base: ((d.level || 0) * 0.1).toFixed(1), bought: ((d.xpBoostPurchased || 0) * 0.1).toFixed(1) }),
    atCap:     d => (d.xpBoostPurchased || 0) >= (d.level || 0),
  },
  {
    id:        'heartbeat_xp',
    label:     () => t('shop.item.heartbeat_xp.label'),
    costFn:    d => (d.bonusHeartbeatXp  || 0) + 1,
    desc:      () => { const cap = _shopData?.level || 0; return t('shop.item.heartbeat_xp.desc', { cap: (cap * 0.1).toFixed(1) }); },
    statKey:   'bonusHeartbeatXp',
    totalLabel: d => t('shop.item.heartbeat_xp.total', { total: (((d.level || 0) + (d.bonusHeartbeatXp || 0)) * 0.1).toFixed(1), base: ((d.level || 0) * 0.1).toFixed(1), bought: ((d.bonusHeartbeatXp || 0) * 0.1).toFixed(1) }),
    atCap:     d => (d.bonusHeartbeatXp  || 0) >= (d.level || 0),
  },
  {
    id:        'gc_chance',
    label:     () => t('shop.item.gc_chance.label'),
    costFn:    d => (d.bonusGcChancePurchased || 0) + 1,
    desc:      () => { const cap = _shopData?.level || 0; return t('shop.item.gc_chance.desc', { cap: (cap * 0.01).toFixed(2) }); },
    statKey:   'bonusGcChancePurchased',
    totalLabel: d => t('shop.item.gc_chance.total', { total: (((d.level || 0) + (d.bonusGcChancePurchased || 0)) * 0.01).toFixed(2), base: ((d.level || 0) * 0.01).toFixed(2), bought: ((d.bonusGcChancePurchased || 0) * 0.01).toFixed(2) }),
    atCap:     d => (d.bonusGcChancePurchased || 0) >= (d.level || 0),
  },
  {
    id:        'gc_mint',
    label:     () => t('shop.item.gc_mint.label'),
    costFn:    d => (d.bonusGcMintPurchased || 0) + 1,
    desc:      () => { const cap = _shopData?.level || 0; return t('shop.item.gc_mint.desc', { cap: (cap * 0.1).toFixed(1) }); },
    statKey:   'bonusGcMintPurchased',
    totalLabel: d => t('shop.item.gc_mint.total', { total: (((d.level || 0) + (d.bonusGcMintPurchased || 0)) * 0.1).toFixed(1), base: ((d.level || 0) * 0.1).toFixed(1), bought: ((d.bonusGcMintPurchased || 0) * 0.1).toFixed(1) }),
    effectIcon: COIN_SVG,
    effectCurrency: 'Gold coin',
    effect:    d => { const pts = (d.level || 0) + (d.bonusGcMintPurchased || 0); return t('shop.item.gc_mint.effect', { currency: '{currency}', xpPerCoin: Math.round(1000 / (1 + pts * 0.001)).toLocaleString() }); },
    atCap:     d => (d.bonusGcMintPurchased || 0) >= (d.level || 0),
  },
  {
    id:        'diamond_dig',
    requiresDiamondBalance: true,
    label:     () => t('shop.item.diamond_dig.label'),
    costFn:    d => 10 * ((d.diamondDigPurchased || 0) + 1),
    desc:      () => t('shop.item.diamond_dig.desc', { cap: ((_shopData?.jobLevel || 0) * 0.1).toFixed(1) }),
    statKey:   'diamondDigPurchased',
    totalLabel: d => t('shop.item.diamond_dig.total', { total: (d.diamondDigPct || 0).toFixed(1), base: ((d.jobLevel || 0) * 0.1).toFixed(1), bought: ((d.diamondDigPurchased || 0) * 0.1).toFixed(1) }),
    effectIcon: DIAMOND_SVG,
    effectCurrency: 'Ruby',
    effect:    d => t('shop.item.diamond_dig.effect', { currency: '{currency}', events: Math.ceil(d.diamondEventsPerDiamond || 1000).toLocaleString() }),
    atCap:     d => (d.diamondDigPurchased || 0) >= (d.jobLevel || 0),
  },
  {
    id:        'undo',
    label:     () => t('shop.item.undo.label'),
    costFn:    d => ((d.bonusUndos       || 0) + 1) * 3,
    desc:      () => { const cap = _undoFastTravelCap(_shopData?.level || 0); return t('shop.item.undo.desc', { cap }); },
    statKey:   'bonusUndos',
    totalLabel: d => { const base = _undoFtBase(d.level); const bought = d.bonusUndos || 0; return t('shop.item.undo.total', { total: base + bought, base, bought }); },
    atCap:     d => (d.bonusUndos || 0) >= _undoFastTravelCap(d.level || 0),
  },
  {
    id:        'fast_travel',
    label:     () => t('shop.item.fast_travel.label'),
    costFn:    d => ((d.bonusFastTravels || 0) + 1) * 5,
    desc:      () => { const cap = _undoFastTravelCap(_shopData?.level || 0); return t('shop.item.fast_travel.desc', { cap }); },
    statKey:   'bonusFastTravels',
    totalLabel: d => { const base = _undoFtBase(d.level); const bought = d.bonusFastTravels || 0; return t('shop.item.fast_travel.total', { total: base + bought, base, bought }); },
    atCap:     d => (d.bonusFastTravels || 0) >= _undoFastTravelCap(d.level || 0),
  },
  {
    id: 'companion_slot',
    requiresCompanionSlots: true,
    label: () => t('shop.item.companion_slot.label'),
    desc: () => t('shop.item.companion_slot.desc'),
    totalLabel: d => t('shop.item.companion_slot.total', { slots: d.companionSlots.slots }),
    costFn: d => d.companionSlots.nextSlotCost,
    atCap: d => d.companionSlots.slotPurchaseAvailable === false || d.companionSlots.nextSlotCost === null,
  },
];

let _shopData = null;
let _shopToken = null;
let _shopSnapshotRevision = 0;

// Reuse the account's existing reward snapshot when opening the shop.
export function updateShopSnapshot(data) {
  updateBlackMarketSnapshot(data);
  if (!data) {
    ++_shopSnapshotRevision;
    _shopData = null; _shopToken = null;
    const list = document.getElementById('shop-items');
    if (list) list.innerHTML = '';
    return;
  }
  if (_shopData === data && _shopToken === getToken()) return;
  if (!['level', 'coinsBalance', 'xpBoostPurchased', 'bonusHeartbeatXp',
    'bonusGcChancePurchased', 'bonusGcMintPurchased', 'bonusUndos', 'bonusFastTravels']
    .every(key => Number.isFinite(data[key]))) return;
  const previousXp = _shopData?.xp;
  _shopData = data;
  _shopToken = getToken();
  ++_shopSnapshotRevision;
  updateSpentDisplay(data.shopCoinsSpent ?? 0);
  updateBonusGcIndicator(data.pendingBonusGc);
  if (Object.hasOwn(data, 'companionUpgradeCost')) {
    window.dispatchEvent(new CustomEvent('companion-upgrade-cost-changed', {
      detail: { cost: data.companionUpgradeCost, balance: data.coinsBalance },
    }));
  }
  if (data.xp !== previousXp) window.dispatchEvent(new Event('companion-xp-changed'));
  if (document.getElementById('shop-modal-overlay')?.classList.contains('active')) renderShopItems();
}
let _rewardProfileFetchPromise = null;
let _rewardProfileDebounceTimer = null;
let _rewardProfilePendingResolvers = [];
// Trailing-debounce profile refreshes across all callers to avoid duplicate fetches and choppy XP updates.
const REWARD_PROFILE_DEBOUNCE_MS = 300;

function _visibleShopItems() {
  return SHOP_ITEMS.filter(item =>
    (!item.requiresDiamondBalance || Number.isFinite(_shopData?.diamondsBalance))
    && (!item.requiresCompanionSlots || _shopData?.companionSlots));
}

function _shopHasAffordable(balance) {
  if (!_shopData || balance <= 0) return false;
  return _visibleShopItems().some(item => {
    if (item.atCap(_shopData)) return false;
    const cost = item.costFn(_shopData);
    return balance >= cost;
  });
}

export function updateCoinsDisplay(balance) {
  window.dispatchEvent(new CustomEvent('coins-balance-changed', { detail: { token: getToken(), balance: Number(balance || 0) } }));
  const balanceStr = Number(balance || 0).toLocaleString();
  const el = document.getElementById('coins-display');
  if (el) el.innerHTML = `${COIN_SVG} ${balanceStr}`;
  const shopBalance = document.getElementById('shop-balance');
  if (shopBalance) shopBalance.innerHTML = `${COIN_SVG} ${balanceStr}`;
  if (_shopData && typeof _shopData === 'object') _shopData.coinsBalance = balance;
  const btn = document.getElementById('shop-btn');
  if (btn) btn.classList.toggle('shop-btn--spendable', _shopHasAffordable(balance));
}

function updateSpentDisplay(spent) {
  const el = document.getElementById('shop-spent');
  if (el) el.textContent = t('shop.spent', { n: Number(spent || 0).toLocaleString() });
}

// Mirror the server's bonus-GC probability for display only; the server decides awards.
function _bonusGcChancePct() {
  const level = _shopData?.level || 0;
  const purchased = Math.min(_shopData?.bonusGcChancePurchased || 0, level);
  return (level + purchased) * 0.01;
}

let _claimingBonusGc = false;
export function updateBonusGcIndicator(pending) {
  const btn = document.getElementById('bonus-gc-btn');
  if (!btn) return;
  btn.classList.toggle('bonus-gc-btn--ready', !!pending);
  btn.disabled = !pending || _claimingBonusGc;
  btn.dataset.tooltip = pending
    ? t('bonus_gc.tooltip_ready')
    : t('bonus_gc.tooltip_empty_pct', {
      pct: _bonusGcChancePct().toFixed(2),
      claimed: (_shopData?.bonusGcClaimed ?? 0).toLocaleString('en-US'),
    });
}

async function _claimBonusGc() {
  if (_claimingBonusGc) return;
  _claimingBonusGc = true;
  const btn = document.getElementById('bonus-gc-btn');
  if (btn) btn.disabled = true;
  try {
    const res  = await apiFetch('/api/shop/claim-gc', { method: 'POST' });
    if (!res.ok) return;
    const data = await res.json();
    updateShopSnapshot(data);
    _hooks.onRewardSnapshot?.(data);
    updateCoinsDisplay(data.coinsBalance || 0);
  } catch (_) {}
  finally {
    _claimingBonusGc = false;
    updateBonusGcIndicator(_shopData?.pendingBonusGc);
  }
}

export function refreshCoinsDisplay() {
  if (!getToken()) return Promise.resolve();
  const sessionToken = getToken();
  if (_rewardProfileFetchPromise) return _rewardProfileFetchPromise; // a merged fetch is already in flight - join it
  return new Promise(resolve => {
    _rewardProfilePendingResolvers.push(resolve);
    clearTimeout(_rewardProfileDebounceTimer);
    _rewardProfileDebounceTimer = setTimeout(() => {
      _rewardProfileDebounceTimer = null;
      const resolvers = _rewardProfilePendingResolvers;
      _rewardProfilePendingResolvers = [];
      _rewardProfileFetchPromise = (async () => {
        const snapshotRevision = _shopSnapshotRevision;
        try {
          const res = await apiFetch('/api/profile');
          if (!res.ok) return;
          const data = await res.json();
          if (getToken() !== sessionToken || snapshotRevision !== _shopSnapshotRevision) return;
          _hooks.onRewardSnapshot?.(data);
          updateShopSnapshot(data);
          updateCoinsDisplay(data.coinsBalance || 0);
          updateBonusGcIndicator(data.pendingBonusGc);
        } catch {}
        finally {
          _rewardProfileFetchPromise = null;
          resolvers.forEach(r => r());
        }
      })();
    }, REWARD_PROFILE_DEBOUNCE_MS);
  });
}

function renderShopItems() {
  const list = document.getElementById('shop-items');
  if (!list || !_shopData) return;
  list.innerHTML = _visibleShopItems().map(item => {
    const balance   = _shopData.coinsBalance || 0;
    const cappedOut = item.atCap(_shopData);
    const cost      = item.costFn(_shopData);
    const canBuy    = !cappedOut && balance >= cost;
    const btnLabel  = cappedOut ? t('shop.btn.max') : t('shop.btn.buy');
    const effect = item.effect ? escapeHtml(item.effect(_shopData)).replace('{currency}',
      `<span role="img" aria-label="${escapeHtml(item.effectCurrency)}">${item.effectIcon}</span>`) : '';
    return `<div class="shop-item">
      <div class="shop-item-info">
        <div class="shop-item-label">${escapeHtml(item.label())}</div>
        <div class="shop-item-desc">${escapeHtml(typeof item.desc === 'function' ? item.desc() : item.desc)}</div>
        <div class="shop-item-owned">${escapeHtml(item.totalLabel(_shopData))}${effect ? ` <span class="shop-item-effect">${effect}</span>` : ''}</div>
      </div>
      <div class="shop-item-buy">
        <div class="shop-item-cost">${cost === null ? '' : COIN_SVG + '<span>' + cost.toLocaleString('en-US') + '</span>'}</div>
        <button class="shop-buy-btn${canBuy ? '' : ' shop-buy-btn--disabled'}" data-item="${item.id}"${canBuy ? '' : ' disabled'}>${btnLabel}</button>
      </div>
    </div>`;
  }).join('');

  list.querySelectorAll('.shop-buy-btn:not([disabled])').forEach(btn => {
    const item = btn.dataset.item;
    const expectedSlots = item === 'companion_slot' ? _shopData.companionSlots.slots : undefined;
    btn.addEventListener('click', async () => {
      const sessionToken = getToken();
      btn.disabled = true;
      // Keep the label's width while the purchase is pending.
      try {
        const res  = await apiFetch('/api/shop/purchase', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item, expectedSlots }) });
        const data = await res.json();
        if (getToken() !== sessionToken) return;
        if (!res.ok) {
          if (item === 'companion_slot' && data.companionSlots) {
            const message = data.error === 'cap_reached' ? 'companions.error.slot_cap' : 'companions.error.price_changed';
            updateShopSnapshot(data);
            showShopError(t(message));
            return;
          }
          if (data.error?.includes('cap') || res.status === 403) { renderShopItems(); return; }
          btn.disabled = false; btn.textContent = t('shop.btn.buy'); showShopError(data.error || t('msg.error')); return;
        }
        updateShopSnapshot(data);
        _hooks.onRewardSnapshot?.(data);
        _hooks.onSetBonusUndos?.(data.bonusUndos || 0);
        _hooks.onSetBonusFastTravels?.(data.bonusFastTravels || 0);
        updateCoinsDisplay(data.coinsBalance || 0);
        updateSpentDisplay(data.shopCoinsSpent ?? 0);
        updateBonusGcIndicator(data.pendingBonusGc);
        if (item === 'companion_slot') window.dispatchEvent(new Event('companion-xp-changed'));
      } catch (_) { btn.disabled = false; btn.textContent = t('shop.btn.buy'); showShopError(t('shop.request_failed')); }
    });
  });
}

function showShopError(msg) {
  const el = document.getElementById('shop-error');
  if (!el) return;
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 3000);
}

export async function openShopModal() {
  const sessionToken = getToken();
  document.getElementById('shop-modal-overlay').classList.add('active');
  document.getElementById('shop-error').textContent = '';
  if (_shopData && _shopToken === sessionToken) {
    updateCoinsDisplay(_shopData.coinsBalance || 0);
    updateSpentDisplay(_shopData.shopCoinsSpent ?? 0);
    renderShopItems();
    // Other tabs may have spent coins; refresh without blanking the usable shop.
    return refreshCoinsDisplay();
  }
  updateShopSnapshot(null);
  document.getElementById('shop-items').innerHTML = loadingHtml(t('shop.loading'), 'shop-loading');
  try {
    const res = await apiFetch('/api/profile');
    if (!res.ok) throw new Error();
    const data = await res.json();
    if (getToken() !== sessionToken) return;
    updateShopSnapshot(data);
    _hooks.onRewardSnapshot?.(_shopData);
    updateCoinsDisplay(_shopData.coinsBalance || 0);
    updateSpentDisplay(_shopData.shopCoinsSpent ?? 0);
    updateBonusGcIndicator(_shopData.pendingBonusGc);
  } catch (_) {
    if (getToken() === sessionToken) document.getElementById('shop-items').innerHTML = `<div class="shop-loading">${t('shop.load_failed')}</div>`;
  }
}

export function initShop() {
  initBlackMarket({
    onRewardSnapshot: data => {
      updateShopSnapshot(data);
      _hooks.onRewardSnapshot?.(data);
      updateCoinsDisplay(data.coinsBalance || 0);
      updateSpentDisplay(data.shopCoinsSpent ?? 0);
    },
    getMousedownOverlay: () => _hooks.getMousedownOverlay?.(),
  });
  document.addEventListener('click', event => {
    if (event.target.closest?.('#shop-btn')) openShopModal();
    else if (event.target.closest?.('#bonus-gc-btn:not(:disabled)')) _claimBonusGc();
  });
  document.getElementById('shop-close-btn')?.addEventListener('click', () =>
    document.getElementById('shop-modal-overlay').classList.remove('active'));
  document.getElementById('shop-modal-overlay')?.addEventListener('click', e => {
    if (e.target === e.currentTarget && _hooks.getMousedownOverlay?.() === e.currentTarget)
      e.currentTarget.classList.remove('active');
  });
}
