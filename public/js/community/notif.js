import { EMERALD_SVG } from '../progression/emeralds.js';
// notif.js - Notification badge, inbox badge, forum badge, notification dropdown

import { getToken, apiFetch } from '../core/state.js';
import { t } from '../i18n.js';
import { escapeHtml } from '../core/util.js';
import { DIAMOND_SVG } from '../progression/diamonds.js';
import { RUBY_SVG } from '../progression/rubies.js';

let _hooks = {};
export function setNotifHooks(h) { _hooks = h || {}; }

// ── State ─────────────────────────────────────────────────────────────────────
let _badgeRefreshTimer         = null;
let _badgeRefreshInboxPending  = false;
let _badgeRefreshNotifPending  = false;
let _badgeRefreshForumPending  = false;
let _badgeRefreshRewardPending = false;
let _badgeRefreshPartyPending  = false;
let _badgeRefreshPrefsPending  = false;

let _notifDropdownOpen = false;

// ── Helpers ───────────────────────────────────────────────────────────────────
function _timeAgo(ms) {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60)    return 'just now';
  if (s < 3600)  return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

// ── Badge refreshes ───────────────────────────────────────────────────────────
async function refreshNotifBadge() {
  if (!getToken()) return;
  try {
    const res  = await apiFetch('/api/notifications');
    if (!res.ok) return;
    const data = await res.json();
    // Recheck session validity after awaiting so logout cannot reactivate the badge.
    if (!getToken()) return;
    const btn  = document.getElementById('notif-btn');
    btn.classList.toggle('notif-btn--active', data.unseen > 0);
    btn._notifData = data;
  } catch {}
}

async function refreshForumBadge() {
  try {
    const res = await apiFetch('/api/forum/latest');
    if (!res.ok) return;
    const { lastPostAt, userSeen } = await res.json();
    if (!getToken()) return;
    const btn = document.getElementById('forum-btn');
    if (btn) btn.classList.toggle('forum-btn--active', lastPostAt > userSeen);
  } catch {}
}

export async function refreshInboxBadge() {
  if (!getToken()) return;
  try {
    const res = await apiFetch('/api/feedback');
    if (!res.ok) return;
    const threads = await res.json();
    if (!getToken()) return;
    const unread  = threads.reduce((sum, t) => sum + (t.user_unread || 0), 0);
    const btn = document.getElementById('inbox-btn');
    btn.textContent = unread > 0 ? `${t('btn.inbox')} (${unread})` : t('btn.inbox');
    btn.dataset.unread = unread > 0 ? String(unread) : '';
    btn.classList.toggle('inbox-btn--active', unread > 0);
    window.dispatchEvent(new CustomEvent('feedback-inbox-updated', { detail: threads }));
  } catch {}
}

// Clear existing badge state on logout as well as rejecting stale fetch responses.
export function resetNotifBadgesForLogout() {
  const notifBtn = document.getElementById('notif-btn');
  if (notifBtn) { notifBtn.classList.remove('notif-btn--active'); notifBtn._notifData = null; }
  const forumBtn = document.getElementById('forum-btn');
  if (forumBtn) forumBtn.classList.remove('forum-btn--active');
  const inboxBtn = document.getElementById('inbox-btn');
  if (inboxBtn) { inboxBtn.classList.remove('inbox-btn--active'); inboxBtn.textContent = t('btn.inbox'); delete inboxBtn.dataset.unread; }
}

// ── Scheduled batch refresh ───────────────────────────────────────────────────
export function _scheduleLiveUiRefresh({
  inbox  = false,
  notif  = false,
  forum  = false,
  reward = false,
  party  = false,
  prefs  = false,
} = {}, delay = 120) {
  _badgeRefreshInboxPending  ||= !!inbox;
  _badgeRefreshNotifPending  ||= !!notif;
  _badgeRefreshForumPending  ||= !!forum;
  _badgeRefreshRewardPending ||= !!reward;
  _badgeRefreshPartyPending  ||= !!party;
  _badgeRefreshPrefsPending  ||= !!prefs;
  if (_badgeRefreshTimer) clearTimeout(_badgeRefreshTimer);
  _badgeRefreshTimer = setTimeout(async () => {
    _badgeRefreshTimer = null;
    if (!getToken()) {
      _badgeRefreshInboxPending  = false;
      _badgeRefreshNotifPending  = false;
      _badgeRefreshForumPending  = false;
      _badgeRefreshRewardPending = false;
      _badgeRefreshPartyPending  = false;
      _badgeRefreshPrefsPending  = false;
      return;
    }
    const jobs = [];
    if (_badgeRefreshInboxPending)  jobs.push(refreshInboxBadge());
    if (_badgeRefreshNotifPending)  jobs.push(refreshNotifBadge());
    if (_badgeRefreshForumPending)  jobs.push(refreshForumBadge());
    if (_badgeRefreshRewardPending) jobs.push(_hooks.refreshCoinsDisplay?.());
    if (_badgeRefreshPartyPending && document.getElementById('books-screen')?.style.display !== 'none') {
      jobs.push(_hooks.loadPartyInvites?.());
    }
    if (_badgeRefreshPrefsPending)  jobs.push(_hooks.syncPrefs?.());
    _badgeRefreshInboxPending  = false;
    _badgeRefreshNotifPending  = false;
    _badgeRefreshForumPending  = false;
    _badgeRefreshRewardPending = false;
    _badgeRefreshPartyPending  = false;
    _badgeRefreshPrefsPending  = false;
    await Promise.allSettled(jobs);
  }, delay);
}

// ── Notification dropdown ─────────────────────────────────────────────────────
export function _closeNotifDropdown() {
  document.getElementById('notif-dropdown').style.display = 'none';
  _notifDropdownOpen = false;
}

export function _openNotifDropdown(btn, data) {
  const dd    = document.getElementById('notif-dropdown');
  const list  = document.getElementById('notif-list');
  const empty = document.getElementById('notif-empty');

  list.innerHTML = '';
  if (!data.items.length) {
    empty.style.display = '';
  } else {
    empty.style.display = 'none';
    for (const n of data.items) {
      let iconClass = 'icon-level', iconChar = 'LVL', text = '';
      if (n.type === 'level_up') {
        iconClass = 'icon-level'; iconChar = 'LVL';
        text = `Reached <strong>Level ${n.payload.level}</strong>${n.payload.title ? ` - ${escapeHtml(n.payload.title)}` : ''}`;
      } else if (n.type === 'coin_gain') {
        iconClass = 'icon-coin'; iconChar = '◉';
        const amt = n.payload.amount;
        const coinReasonMap = {
          xp_milestone:        'XP milestone',
          level_up_coin:       'Level up reward',
          playtime_24h:        '24h playtime reward',
          book_completed:      'Book completed',
          visit_all_series:    'Series fully completed',
          visit_all_anthology: 'Anthology fully completed',
          shop_refund:         'Shop purchase refunded',
          diamond_exchange:    'Ruby exchange',
          ruby_exchange:       'Diamond exchange',
          emerald_exchange:    'Emerald exchange',
          runs_milestone:      'Completed runs milestone',
        };
        if (n.payload.reason === 'coin_mint_bonus') {
          text = `${escapeHtml(t('notif.coin_mint_bonus'))}: <strong>${escapeHtml(t('notif.gold_coins', { amount: amt, s: amt !== 1 ? 's' : '' }))}</strong>`;
        } else if (n.payload.reason === 'bonus_gc_claim') {
          text = `<strong>${amt} Gold Coin${amt !== 1 ? 's' : ''}</strong> claimed <span style="color:#9ca3af;font-weight:normal">· Lucky coin</span>`;
        } else {
          const reasonLabel = coinReasonMap[n.payload.reason] || '';
          text = `Earned <strong>${amt} Gold Coin${amt !== 1 ? 's' : ''}</strong>${reasonLabel ? ` <span style="color:#9ca3af;font-weight:normal">· ${reasonLabel}</span>` : ''}`;
        }
      } else if (n.type === 'gem_rate_adjustment') {
        iconClass = 'icon-coin';
        iconChar = '◉';
        text = `Ruby rate update: ${escapeHtml(String(n.payload.refund))} GC upgrade refund, ${escapeHtml(String(n.payload.correction))} GC past-sale adjustment (${n.payload.amount >= 0 ? '+' : ''}${escapeHtml(String(n.payload.amount))} GC)`;
      } else if (n.type === 'emerald_gain') {
        iconClass = 'icon-emerald'; iconChar = EMERALD_SVG;
        const amount = n.payload.amount;
        text = `Earned <strong>${escapeHtml(String(amount))} Emerald${amount === 1 ? '' : 's'}</strong>`;
      } else if (n.type === 'diamond_gain' || n.type === 'ruby_gain') {
        const ruby = n.type === 'ruby_gain';
        const amount = n.payload.amount;
        iconClass = ruby ? 'icon-ruby' : 'icon-diamond';
        iconChar = ruby ? RUBY_SVG : DIAMOND_SVG;
        text = `Earned <strong>${escapeHtml(String(amount))} ${ruby ? (amount === 1 ? 'Diamond' : 'Diamonds') : (amount === 1 ? 'Ruby' : 'Rubies')}</strong>`;
      } else if (n.type === 'gc_gift') {
        iconClass = 'icon-coin'; iconChar = '◉';
        const amt = n.payload.amount;
        const msg = n.payload.message ? ` <span style="color:#9ca3af;font-weight:normal">· ${escapeHtml(n.payload.message)}</span>` : '';
        text = `You received <strong>${amt} Gold Coin${amt !== 1 ? 's' : ''}</strong> from the Gamemaster${msg}`;
      } else if (n.type === 'role_assigned') {
        iconClass = n.payload.role === 'moderator' ? 'icon-role-moderator' : n.payload.role === 'contributor' ? 'icon-role-contributor' : 'icon-role-author';
        iconChar  = n.payload.role === 'moderator' ? '◆' : n.payload.role === 'contributor' ? '✦' : '★';
        const roleName = { admin: 'Gamemaster', moderator: 'Lorekeeper', squire: 'Squire', contributor: 'Pathmaker', author: 'Fateweaver' }[n.payload.role] || n.payload.label || '';
        text = `You have been designated as <strong>${escapeHtml(roleName)}</strong>`;
      }
      const unseen = !n.seen;
      list.innerHTML += `<div class="notif-item${unseen ? ' notif-unseen' : ''}">
        <div class="notif-item-icon ${iconClass}">${iconChar}</div>
        <div class="notif-item-body">
          <div class="notif-item-text">${text}</div>
          <div class="notif-item-time">${_timeAgo(n.createdAt)}</div>
        </div>
        ${unseen ? '<div class="notif-unseen-dot"></div>' : ''}
      </div>`;
    }
  }

  const rect = btn.getBoundingClientRect();
  dd.style.display = '';
  const width = dd.getBoundingClientRect().width;
  dd.style.top   = `${rect.bottom + 6}px`;
  dd.style.right = `${Math.max(8, Math.min(window.innerWidth - rect.right, window.innerWidth - width - 8))}px`;
  dd.style.left  = 'auto';
  dd.scrollTop = 0;
  _notifDropdownOpen = true;

  if (data.unseen > 0) {
    apiFetch('/api/notifications/seen', { method: 'POST' }).catch(() => {});
    btn.classList.remove('notif-btn--active');
    btn._notifData = { unseen: 0, items: data.items.map(n => ({ ...n, seen: true })) };
  }
}

export function isNotifDropdownOpen() { return _notifDropdownOpen; }
