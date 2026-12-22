import { loadingHtml } from '../ui-helpers/loading.js';
// inbox.js - Inbox thread list, conversation view, and reply UI

import { apiFetch, getUsername } from '../core/state.js';
import { t } from '../i18n.js';
import { showConfirm, showAlert } from '../play.js';
import { refreshInboxBadge } from './notif.js';
import { escapeHtml, isImageFilename, uploadAttachment, addAttachmentItem, openImageLightbox } from '../core/util.js';

let _inboxThreads    = [];
let _currentThreadId = null;
let _pendingAttIds   = [];
let _attSession      = 0;

const inboxDateFormat = new Intl.DateTimeFormat('en-US', {
  day: '2-digit', month: 'short', year: 'numeric',
});

function formatInboxDate(date) {
  const { day, month, year } = Object.fromEntries(
    inboxDateFormat.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${day}-${month.toLowerCase()}-${year}`;
}

function renderThreadDates(thread) {
  const updatedAt = thread.messages?.at(-1)?.created_at ?? thread.created_at;
  const created = formatInboxDate(new Date(thread.created_at * 1000));
  const updated = formatInboxDate(new Date(updatedAt * 1000));
  return `<span>${escapeHtml(t('inbox.thread_created', { date: created }))}</span>
          <span>${escapeHtml(t('inbox.thread_updated', { date: updated }))}</span>`;
}

function _formatMsgBody(str) {
  return escapeHtml(str)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

function _renderAttachments(attachments) {
  if (!attachments?.length) return '';
  const items = attachments.map(a => {
    if (isImageFilename(a.filename)) {
      return `<img src="/attachments/${escapeHtml(a.filename)}" class="att-image" alt="${escapeHtml(a.original_name)}" title="${escapeHtml(a.original_name)}" loading="lazy">`;
    }
    return `<a href="/attachments/${escapeHtml(a.filename)}" target="_blank" class="att-file-link">${escapeHtml(a.original_name)}</a>`;
  }).join('');
  return `<div class="msg-attachments">${items}</div>`;
}

function _renderInboxList() {
  const list = document.getElementById('inbox-list');
  if (!_inboxThreads.length) {
    list.innerHTML = `<p class="inbox-empty">${t('inbox.empty')}</p>`;
    return;
  }
  list.innerHTML = _inboxThreads.map(th => {
    const unread  = (th.user_unread || 0) > 0;
    const msgs    = th.messages || [];
    const lastMsg = msgs[msgs.length - 1];
    const preview = lastMsg
      ? escapeHtml(lastMsg.body.substring(0, 80) + (lastMsg.body.length > 80 ? '…' : ''))
      : '';
    const cnt     = msgs.length;
    const username = th.username && th.username !== getUsername() ? th.username : '';
    return `<div class="inbox-item${unread ? ' inbox-item--unread' : ''}" data-id="${th.id}">
      <div class="inbox-item-meta">
        <span class="inbox-item-from">${escapeHtml(username)}</span>
        <span class="inbox-item-dates">${renderThreadDates(th)}</span>
        <span class="inbox-item-count">${escapeHtml(t(cnt === 1 ? 'inbox.message_one' : 'inbox.message_many', { n: cnt }))}</span>
      </div>
      <div class="inbox-item-preview">${preview}</div>
    </div>`;
  }).join('');
  list.querySelectorAll('.inbox-item').forEach(el => {
    el.addEventListener('click', () => _openThread(Number(el.dataset.id)));
  });
}

function _renderConversation(thread) {
  document.getElementById('inbox-conv-date').innerHTML = renderThreadDates(thread);
  const msgs = document.getElementById('inbox-messages');
  msgs.innerHTML = (thread.messages || []).map(m => {
    const date = new Date(m.created_at * 1000);
    const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    return `
    <div class="inbox-msg inbox-msg--${m.sender}">
      <div class="inbox-msg-body">${_formatMsgBody(m.body)}${_renderAttachments(m.attachments)}</div>
      <div class="inbox-msg-time">${m.admin_username ? escapeHtml(m.admin_username) + ' · ' : ''}${formatInboxDate(date)} ${time}</div>
    </div>`;
  }).join('');
  requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });
}

async function _openThread(threadId) {
  const thread = _inboxThreads.find(th => th.id === threadId);
  if (!thread) return;
  _currentThreadId = threadId;
  apiFetch(`/api/feedback/${threadId}/read`, { method: 'POST' }).catch(() => {});
  thread.user_unread = 0;
  refreshInboxBadge();
  _renderConversation(thread);
  document.getElementById('inbox-reply-input').value = '';
  _clearAttachments();
  document.getElementById('inbox-threads-view').style.display = 'none';
  document.getElementById('inbox-conv-view').style.display    = '';
}

function _clearAttachments() {
  _pendingAttIds = [];
  _attSession++;
  const list = document.getElementById('inbox-att-list');
  if (list) list.innerHTML = '';
}

function _showThreadList() {
  document.getElementById('inbox-conv-view').style.display    = 'none';
  document.getElementById('inbox-threads-view').style.display = '';
  _currentThreadId = null;
  _clearAttachments();
}

export function initInbox(mousedownOnOverlayRef) {
  const overlay = document.getElementById('inbox-modal-overlay');
  const list = document.getElementById('inbox-list');
  let loadSequence = 0;
  let loadController = null;
  // The badge SSE refresh already fetched the conversations. Reuse that data
  // while the inbox is open, including replies sent by another administrator.
  globalThis.window?.addEventListener('feedback-inbox-updated', event => {
    if (!overlay.classList.contains('active') || !Array.isArray(event.detail)) return;
    const previous = _inboxThreads.find(thread => thread.id === _currentThreadId);
    const updated = event.detail.find(thread => thread.id === _currentThreadId);
    if (previous && updated && (updated.messages?.at(-1)?.id ?? 0) < (previous.messages?.at(-1)?.id ?? 0)) return;
    _inboxThreads = event.detail;
    if (!_currentThreadId) {
      _renderInboxList();
    } else if (updated && updated.messages?.at(-1)?.id !== previous?.messages?.at(-1)?.id) {
      _renderConversation(updated);
      if (updated.user_unread && !document.hidden) {
        updated.user_unread = 0;
        apiFetch(`/api/feedback/${updated.id}/read`, { method: 'POST' }).catch(() => {});
      }
    } else if (!updated) {
      _showThreadList();
      _renderInboxList();
    }
  });
  const openInbox = async () => {
    const sequence = ++loadSequence;
    loadController?.abort();
    const controller = new AbortController();
    loadController = controller;
    _showThreadList();
    list.innerHTML = loadingHtml(t('inbox.loading'), 'inbox-empty');
    overlay.classList.add('active');
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await apiFetch('/api/feedback', { signal: controller.signal });
      if (!res.ok) throw new Error('Inbox request failed');
      const threads = await res.json();
      if (sequence !== loadSequence || !overlay.classList.contains('active')) return;
      if (!Array.isArray(threads)) throw new Error('Invalid inbox response');
      _inboxThreads = threads;
      _renderInboxList();
    } catch {
      if (sequence !== loadSequence || !overlay.classList.contains('active')) return;
      list.innerHTML = `<p class="inbox-empty" role="alert">${escapeHtml(t('inbox.load_failed'))}</p><button type="button" class="inbox-retry-btn">${escapeHtml(t('inbox.retry'))}</button>`;
      list.querySelector('.inbox-retry-btn').addEventListener('click', openInbox);
    } finally {
      clearTimeout(timeout);
      if (loadController === controller) loadController = null;
    }
  };
  document.getElementById('inbox-btn').addEventListener('click', openInbox);

  document.getElementById('inbox-back-btn').addEventListener('click', () => {
    _renderInboxList();
    _showThreadList();
  });

  document.getElementById('inbox-file-input').addEventListener('change', async function() {
    if (!_currentThreadId || document.getElementById('inbox-reply-send-btn').disabled) return;
    const contextThread = _currentThreadId;
    const contextSession = _attSession;
    const uploads = Array.from(this.files, file => {
      const item = addAttachmentItem(document.getElementById('inbox-att-list'), file.name);
      // Wire removal up front so the ✕ works while still uploading or after a failure.
      let removed = false, uploadedId = null;
      item.querySelector('.att-item-rm').addEventListener('click', () => {
        removed = true;
        if (uploadedId != null) _pendingAttIds = _pendingAttIds.filter(id => id !== uploadedId);
        item.remove();
      });
      return { file, item, isRemoved: () => removed, setId: id => { uploadedId = id; } };
    });
    this.value = '';
    for (const { file, item, isRemoved, setId } of uploads) {
      if (_currentThreadId !== contextThread || _attSession !== contextSession) break;
      if (isRemoved()) continue;
      try {
        const data = await uploadAttachment(file);
        if (isRemoved() || _currentThreadId !== contextThread || _attSession !== contextSession) { item.remove(); continue; }
        setId(data.id);
        _pendingAttIds.push(data.id);
        item.classList.remove('att-uploading');
      } catch {
        if (isRemoved() || _currentThreadId !== contextThread || _attSession !== contextSession) continue;
        item.classList.replace('att-uploading', 'att-error');
        item.querySelector('.att-item-name').textContent = t('util.upload_failed', { name: file.name });
      }
    }
  });

  document.getElementById('inbox-reply-send-btn').addEventListener('click', async () => {
    const input   = document.getElementById('inbox-reply-input');
    const message = input.value.trim();
    if (!message || !_currentThreadId) return;
    const attachments = document.getElementById('inbox-att-list');
    const uploadIssue = attachments.querySelector('.att-uploading') ? 'att.upload_pending'
      : attachments.querySelector('.att-error') ? 'att.upload_errors' : null;
    if (uploadIssue) { showAlert(t(uploadIssue)); return; }
    const threadId = _currentThreadId;
    const contextSession = _attSession;
    const btn = document.getElementById('inbox-reply-send-btn');
    btn.disabled = true;
    const idsToSend = [..._pendingAttIds];
    try {
      const res = await apiFetch(`/api/feedback/${threadId}/reply`, {
        method: 'POST',
        body:   JSON.stringify({ message, attachment_ids: idsToSend }),
      });
      if (!res.ok) throw new Error();
      if (_currentThreadId !== threadId || _attSession !== contextSession) return;
      input.value = '';
      _clearAttachments();
      const listRes = await apiFetch('/api/feedback');
      if (listRes.ok) {
        const threads = await listRes.json();
        if (_currentThreadId !== threadId || _attSession !== contextSession + 1) return;
        _inboxThreads = threads;
        const updated = _inboxThreads.find(th => th.id === _currentThreadId);
        if (updated) _renderConversation(updated);
      }
    } catch { showAlert(t('inbox.reply_failed')); } finally { btn.disabled = false; }
  });

  document.getElementById('inbox-conv-delete-btn').addEventListener('click', () => {
    if (!_currentThreadId) return;
    const threadId = _currentThreadId;
    showConfirm(t('inbox.confirm_delete'), async () => {
      try {
        const res = await apiFetch(`/api/feedback/${threadId}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Delete failed');
        _inboxThreads = _inboxThreads.filter(th => th.id !== threadId);
        _renderInboxList();
        if (_currentThreadId === threadId) _showThreadList();
        refreshInboxBadge();
      } catch { showAlert(t('inbox.delete_failed')); }
    }, { confirmLabel: t('btn.delete'), danger: true });
  });

  const _closeInbox = () => {
    ++loadSequence;
    loadController?.abort();
    loadController = null;
    overlay.classList.remove('active');
  };
  document.getElementById('inbox-messages').addEventListener('click', e => {
    const img = e.target.closest('.att-image');
    if (img) openImageLightbox(img.getAttribute('src'), img.alt);
  });
  document.getElementById('inbox-close-btn').addEventListener('click', _closeInbox);
  document.getElementById('inbox-conv-close-btn').addEventListener('click', _closeInbox);
  document.getElementById('inbox-modal-close-x').addEventListener('click', _closeInbox);
  document.getElementById('inbox-modal-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('inbox-modal-overlay') && mousedownOnOverlayRef() === e.currentTarget) _closeInbox();
  });
}
