import { formatDisplayDateTime } from '/js/core/date-format.js';
// Shared feedback overview. Replies and individual inbox state live in the app.

import { api, esc, fmtMsgBody, fmtAttachments, showAlert, showConfirm, renderPaginationControls } from './core.js';

let page = 0, request = 0;
const openThreads = new Set();
let threadRows = new Map();
function renderThreadMessages(thread) {
  return (thread?.messages || []).map(m => `<div class="fmsg fmsg--${m.sender}"><div class="fmsg-body">${fmtMsgBody(m.body)}</div>${fmtAttachments(m.attachments)}<div class="fmsg-time">${m.admin_username ? esc(m.admin_username) + ' · ' : ''}${formatDisplayDateTime(m.created_at * 1000, { seconds: true })}</div></div>`).join('');
}
export async function loadFeedback() {
  const generation = ++request;
  const meta = document.getElementById('feedback-meta');
  try {
    const params = new URLSearchParams({ page, pageSize: 20, query: document.getElementById('feedback-search').value.trim() });
    const { threads, unread, pagination } = await api('GET', `/api/admin/feedback?${params}`);
    if (generation !== request) return;
    page = pagination.page;
    threadRows = new Map(threads.map(thread => [String(thread.id),thread]));
    meta.textContent = `${pagination.total} thread${pagination.total !== 1 ? 's' : ''}`;
    const badge = document.getElementById('feedback-unread-badge');
    badge.textContent   = unread > 0 ? String(unread) : '';
    badge.style.display = unread > 0 ? '' : 'none';

    const list = document.getElementById('feedback-list');
    list.innerHTML = threads.map(t => {
      const msgs = t.messages || [];
      const lastMsg = msgs[msgs.length - 1];
      const preview = lastMsg ? lastMsg.body.slice(0, 120).replace(/\n/g, ' ') : '';
      const isOpen = openThreads.has(String(t.id));
      const msgsHtml = isOpen ? renderThreadMessages(t) : '';
      const isUnread = t.admin_unread > 0;
      return `<div class="feedback-card${isUnread ? ' feedback-card--unread' : ''}${isOpen ? ' feedback-card--open' : ''}" id="fc-${t.id}">
        <div class="feedback-card-header" role="button" tabindex="0" aria-expanded="${isOpen}" onclick="toggleFeedbackCard(this)">
          <span class="feedback-card-toggle">&#9654;</span>
          <div class="feedback-card-info">
            <span><strong>${esc(t.username)}</strong>${t.email ? ` &lt;${esc(t.email)}&gt;` : ''}<span class="feedback-card-count">${msgs.length} msg${msgs.length !== 1 ? 's' : ''}</span></span>
            <div class="feedback-card-preview">${esc(preview)}</div>
          </div>
          <span class="feedback-card-date">${formatDisplayDateTime(t.created_at * 1000, { seconds: true })}</span>
        </div>
        <div class="feedback-card-body">
          <div class="feedback-msgs">${msgsHtml}</div>
          <div class="feedback-thread-actions">
            <button class="btn btn-danger" onclick="deleteFeedbackMsg(${t.id})">Delete for all admins</button>
          </div>
        </div>
      </div>`;
    }).join('') || '<div class="admin-empty">No feedback found.</div>';
    renderPaginationControls('feedback',page,Math.max(1,Math.ceil(pagination.total/pagination.pageSize)),pagination.total,next => { page=next; loadFeedback(); });
  } catch (e) { meta.textContent = 'Error loading feedback.'; console.error(e); }
}

async function toggleFeedbackCard(headerEl) {
  const card = headerEl.closest('.feedback-card');
  const threadId = card.id.slice(3);
  card.classList.toggle('feedback-card--open');
  if (card.classList.contains('feedback-card--open')) openThreads.add(threadId);
  else openThreads.delete(threadId);
  card.querySelector('.feedback-msgs').innerHTML = openThreads.has(threadId) ? renderThreadMessages(threadRows.get(threadId)) : '';
  headerEl.setAttribute('aria-expanded', String(card.classList.contains('feedback-card--open')));
}

async function deleteFeedbackMsg(id) {
  showConfirm('Delete this thread from every administrator’s inbox? Messages and attachments are permanently removed only after the player also deletes it.', async () => {
    try {
      await api('DELETE', `/api/admin/feedback/${id}`);
      loadFeedback();
    } catch (error) { showAlert('Failed to delete the thread or its attachments. Please refresh and try again.'); }
  }, { label: 'Delete', variant: 'danger' });
}

// Inline onclick handlers resolve through window, not module scope.
window.toggleFeedbackCard = toggleFeedbackCard;
window.deleteFeedbackMsg  = deleteFeedbackMsg;

let searchTimer;
document.getElementById('feedback-search').addEventListener('input', () => {
  clearTimeout(searchTimer); ++request;
  document.getElementById('feedback-search-clear').style.display = document.getElementById('feedback-search').value ? 'inline-block' : 'none';
  searchTimer = setTimeout(() => { page=0; loadFeedback(); },200);
});
document.getElementById('feedback-search-clear').addEventListener('click', () => {
  clearTimeout(searchTimer); document.getElementById('feedback-search').value = '';
  document.getElementById('feedback-search-clear').style.display = 'none'; page=0; loadFeedback();
  document.getElementById('feedback-search').focus();
});

document.getElementById('feedback-list').addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.feedback-card-header')) { event.preventDefault(); toggleFeedbackCard(event.target); }
});
