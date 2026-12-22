'use strict';

// Feedback thread-based messaging (user<->admin support threads) + attachments.

const { db } = require('./connection');

db.exec(`CREATE TABLE IF NOT EXISTS feedback_attachment_deletions (
  filename TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
)`);

// Each administrator has an independent view of the shared support threads.
db.exec(`CREATE TABLE IF NOT EXISTS feedback_admin_inboxes (
  thread_id INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  admin_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  unread INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (thread_id, admin_id)
)`);
if (!db.prepare('PRAGMA table_info(feedback_messages)').all().some(column => column.name === 'admin_id')) {
  db.exec('ALTER TABLE feedback_messages ADD COLUMN admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL');
}

// Preserve the existing inbox state for administrators during the migration.
db.exec(`INSERT OR IGNORE INTO feedback_admin_inboxes(thread_id, admin_id, unread, deleted)
  SELECT f.id, u.id, f.admin_unread, f.deleted_by_admin
  FROM feedback f CROSS JOIN users u WHERE u.is_admin=1`);

function syncAdminUnread(threadId) {
  db.prepare(`UPDATE feedback SET admin_unread = COALESCE((
    SELECT MAX(COALESCE(s.unread, 0)) FROM users u
    LEFT JOIN feedback_admin_inboxes s ON s.admin_id=u.id AND s.thread_id=feedback.id
    WHERE u.is_admin=1 AND COALESCE(s.deleted, 0)=0
  ), 0) WHERE id=?`).run(threadId);
}

function deliverToAdmins(threadId, senderAdminId = null) {
  db.prepare(`INSERT INTO feedback_admin_inboxes(thread_id, admin_id, unread, deleted)
    SELECT ?, id, CASE WHEN id=? THEN 0 ELSE 1 END, 0 FROM users WHERE is_admin=1
    ON CONFLICT(thread_id, admin_id) DO UPDATE SET
      unread=CASE WHEN admin_id=? THEN 0 ELSE unread+1 END, deleted=0`)
    .run(threadId, senderAdminId, senderAdminId);
  db.prepare('UPDATE feedback SET deleted_by_admin=0 WHERE id=?').run(threadId);
  syncAdminUnread(threadId);
}

const _getMsgAttachments = db.prepare('SELECT id, filename, original_name, mime_type, size FROM attachments WHERE kind = ? AND linked_id = ? ORDER BY created_at ASC');

function getAttachments(kind, linkedId) {
  return _getMsgAttachments.all(kind, linkedId);
}

function getAttachmentsForLinks(kind, linkedIds) {
  const byLink = new Map();
  if (!linkedIds.length) return byLink;
  for (const { linked_id, ...attachment } of db.prepare(`
    SELECT id, filename, original_name, mime_type, size, linked_id FROM attachments
    WHERE kind = ? AND linked_id IN (SELECT value FROM json_each(?))
    ORDER BY created_at ASC, id ASC
  `).all(kind, JSON.stringify(linkedIds))) {
    if (!byLink.has(linked_id)) byLink.set(linked_id, []);
    byLink.get(linked_id).push(attachment);
  }
  return byLink;
}

function createAttachment(filename, originalName, mimeType, size, uploadedBy) {
  return db.prepare(
    'INSERT INTO attachments (filename, original_name, mime_type, size, uploaded_by) VALUES (?, ?, ?, ?, ?)'
  ).run(filename, originalName, mimeType, size, uploadedBy).lastInsertRowid;
}

const _linkAttachment = db.prepare(
  'UPDATE attachments SET kind = ?, linked_id = ? WHERE id = ? AND uploaded_by = ? AND linked_id IS NULL'
);
function linkAttachments(ids, kind, linkedId, uploadedBy) {
  if (!ids?.length) return;
  db.transaction(() => { for (const id of ids) _linkAttachment.run(kind, linkedId, id, uploadedBy); })();
}

function _attachMessages(threads) {
  if (!threads.length) return [];
  const messages = db.prepare(`SELECT m.*, u.username AS admin_username FROM feedback_messages m
    LEFT JOIN users u ON u.id=m.admin_id
    WHERE m.thread_id IN (SELECT value FROM json_each(?)) ORDER BY m.created_at ASC, m.id ASC
  `).all(JSON.stringify(threads.map(t => t.id)));
  const attachments = getAttachmentsForLinks('feedback_message', messages.map(m => m.id));
  const byThread = new Map();
  for (const message of messages) {
    if (!byThread.has(message.thread_id)) byThread.set(message.thread_id, []);
    byThread.get(message.thread_id).push({ ...message, attachments: attachments.get(message.id) || [] });
  }
  return threads.map(t => ({ ...t, messages: byThread.get(t.id) || [] }));
}

const createFeedbackThread = db.transaction((userId, username, email, body) => {
  const threadId = db.prepare(
    'INSERT INTO feedback (user_id, username, email, message, admin_unread, user_unread) VALUES (?, ?, ?, ?, 1, 0)'
  ).run(userId, username, email || null, body).lastInsertRowid;
  const messageId = db.prepare(
    'INSERT INTO feedback_messages (thread_id, sender, body) VALUES (?, ?, ?)'
  ).run(threadId, 'user', body).lastInsertRowid;
  deliverToAdmins(threadId);
  return { threadId, messageId };
});

const addFeedbackMessage = db.transaction((threadId, sender, body, adminId = null) => {
  const r = db.prepare('INSERT INTO feedback_messages (thread_id, sender, body, admin_id) VALUES (?, ?, ?, ?)').run(threadId, sender, body, sender === 'admin' ? adminId : null);
  if (sender === 'user') {
    deliverToAdmins(threadId);
  } else {
    db.prepare('UPDATE feedback SET user_unread = user_unread + 1, deleted_by_user = 0 WHERE id = ?').run(threadId);
    deliverToAdmins(threadId, adminId);
  }
  return r.lastInsertRowid;
});

function getThreadsForAdmin(adminId) {
  return _attachMessages(db.prepare(`SELECT f.*, COALESCE(s.unread,f.admin_unread) AS user_unread
    FROM feedback f LEFT JOIN feedback_admin_inboxes s ON s.thread_id=f.id AND s.admin_id=?
    WHERE COALESCE(s.deleted,f.deleted_by_admin)=0
    ORDER BY COALESCE((SELECT MAX(m.created_at) FROM feedback_messages m WHERE m.thread_id=f.id),f.created_at) DESC,f.id DESC`).all(adminId));
}

function getThreadsForUser(userId) {
  const threads = db.prepare(
    `SELECT f.*
     FROM feedback f
     WHERE f.user_id = ? AND f.deleted_by_user = 0
     ORDER BY COALESCE(
       (SELECT MAX(m.created_at) FROM feedback_messages m WHERE m.thread_id = f.id),
       f.created_at
     ) DESC, f.created_at DESC`
  ).all(userId);
  return _attachMessages(threads);
}

function getAllThreads(options) {
  if (options) {
    const pageSize = Math.max(1,Math.min(50,parseInt(options.pageSize,10)||20));
    const query = String(options.query || '').trim().toLowerCase();
    const where = `f.deleted_by_admin=0 AND (?='' OR instr(lower(f.username),?)>0 OR instr(lower(COALESCE(f.email,'')),?)>0
      OR EXISTS (SELECT 1 FROM feedback_messages m WHERE m.thread_id=f.id AND instr(lower(m.body),?)>0))`;
    const total = db.prepare(`SELECT COUNT(*) AS n FROM feedback f WHERE ${where}`).get(query,query,query,query).n;
    const page = Math.min(Math.max(0,parseInt(options.page,10)||0),Math.max(0,Math.ceil(total/pageSize)-1));
    const threads = db.prepare(`SELECT f.* FROM feedback f WHERE ${where}
      ORDER BY COALESCE((SELECT MAX(m.created_at) FROM feedback_messages m WHERE m.thread_id=f.id),f.created_at) DESC,f.id DESC
      LIMIT ? OFFSET ?`).all(query,query,query,query,pageSize,page*pageSize);
    const unread = db.prepare('SELECT COUNT(*) AS n FROM feedback WHERE deleted_by_admin=0 AND admin_unread>0').get().n;
    return { threads: _attachMessages(threads), unread, pagination: { page,pageSize,total } };
  }
  const threads = db.prepare(
    `SELECT f.*
     FROM feedback f
     WHERE f.deleted_by_admin = 0
     ORDER BY COALESCE(
       (SELECT MAX(m.created_at) FROM feedback_messages m WHERE m.thread_id = f.id),
       f.created_at
     ) DESC, f.created_at DESC`
  ).all();
  return _attachMessages(threads);
}

function getFeedbackThreadById(id) {
  return db.prepare('SELECT * FROM feedback WHERE id = ?').get(id);
}

function markThreadReadByUser(threadId, userId) {
  db.prepare('UPDATE feedback SET user_unread = 0 WHERE id = ? AND user_id = ?').run(threadId, userId);
}

const markThreadReadByAdmin = db.transaction((threadId, adminId) => {
  db.prepare(`INSERT INTO feedback_admin_inboxes(thread_id,admin_id,unread,deleted)
    SELECT id,?,0,deleted_by_admin FROM feedback WHERE id=?
    ON CONFLICT(thread_id,admin_id) DO UPDATE SET unread=0`).run(adminId,threadId);
  syncAdminUnread(threadId);
});

function markThreadUnreadByUser(threadId) {
  db.prepare('UPDATE feedback SET user_unread = 1 WHERE id = ?').run(threadId);
}

const _deleteThread = db.transaction((id, userId) => {
  const thread = db.prepare('SELECT user_id FROM feedback WHERE id = ?').get(id);
  if (!thread || (userId !== undefined && thread.user_id !== userId)) return { ok: false, filenames: [] };
  const filenames = db.prepare(`SELECT filename FROM attachments
    WHERE kind = 'feedback_message' AND linked_id IN
      (SELECT id FROM feedback_messages WHERE thread_id = ?)`).all(id).map(a => a.filename);
  const queue = db.prepare('INSERT OR IGNORE INTO feedback_attachment_deletions (filename) VALUES (?)');
  for (const filename of filenames) queue.run(filename);
  db.prepare(`DELETE FROM attachments WHERE kind = 'feedback_message' AND linked_id IN
    (SELECT id FROM feedback_messages WHERE thread_id = ?)`).run(id);
  db.prepare('DELETE FROM feedback_messages WHERE thread_id = ?').run(id);
  db.prepare('DELETE FROM feedback WHERE id = ?').run(id);
  return { ok: true, filenames };
});

function deleteFeedbackThread(id) {
  return _deleteThread(id);
}

// Deleting hides the thread for one side only; it is truly removed (and its attachment
// files queued for cleanup) once BOTH sides have deleted it.
const _softDeleteByUser = db.transaction((id, userId) => {
  const thread = db.prepare('SELECT user_id, deleted_by_admin FROM feedback WHERE id = ?').get(id);
  if (!thread || thread.user_id !== userId) return { ok: false, filenames: [] };
  db.prepare('UPDATE feedback SET deleted_by_user = 1, user_unread = 0 WHERE id = ?').run(id);
  return thread.deleted_by_admin ? _deleteThread(id) : { ok: true, filenames: [] };
});

const _softDeleteByAdmin = db.transaction(id => {
  const thread = db.prepare('SELECT deleted_by_user FROM feedback WHERE id = ?').get(id);
  if (!thread) return { ok: false, filenames: [] };
  db.prepare('UPDATE feedback_admin_inboxes SET deleted=1,unread=0 WHERE thread_id=?').run(id);
  db.prepare('UPDATE feedback SET deleted_by_admin = 1, admin_unread = 0 WHERE id = ?').run(id);
  return thread.deleted_by_user ? _deleteThread(id) : { ok: true, filenames: [] };
});

function deleteFeedbackForUser(id, userId) {
  if (!Number.isInteger(userId)) return { ok: false, filenames: [] };
  return _softDeleteByUser(id, userId);
}

const deleteFeedbackForAdmin = db.transaction((id, adminId) => {
  // The local management dashboard retains its explicit team-wide deletion.
  if (adminId === undefined) return _softDeleteByAdmin(id);
  const thread = getFeedbackThreadById(id);
  if (!thread) return { ok: false, filenames: [] };
  db.prepare(`INSERT INTO feedback_admin_inboxes(thread_id,admin_id,unread,deleted)
    VALUES(?,?,0,1) ON CONFLICT(thread_id,admin_id) DO UPDATE SET unread=0,deleted=1`).run(id,adminId);
  const remaining = db.prepare(`SELECT COUNT(*) AS n FROM users u
    LEFT JOIN feedback_admin_inboxes s ON s.admin_id=u.id AND s.thread_id=?
    WHERE u.is_admin=1 AND COALESCE(s.deleted,?)=0`).get(id,thread.deleted_by_admin).n;
  if (!remaining) return _softDeleteByAdmin(id);
  syncAdminUnread(id);
  return { ok: true, filenames: [] };
});

function purgeDeletedFeedbackThreads() {
  const ids = db.prepare('SELECT id FROM feedback WHERE deleted_by_user = 1 AND deleted_by_admin = 1').all();
  for (const { id } of ids) deleteFeedbackThread(id);
  return ids.length;
}

module.exports = {
  getAttachments, getAttachmentsForLinks, createAttachment, linkAttachments,
  createFeedbackThread, addFeedbackMessage, getThreadsForUser, getThreadsForAdmin, getAllThreads,
  getFeedbackThreadById, markThreadReadByUser, markThreadReadByAdmin, markThreadUnreadByUser,
  deleteFeedbackThread, deleteFeedbackForUser, deleteFeedbackForAdmin, purgeDeletedFeedbackThreads,
};
