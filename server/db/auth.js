'use strict';

// Authentication, sessions, lockouts, and maintenance helpers.

const crypto = require('crypto');
const util   = require('util');
const scrypt = util.promisify(crypto.scrypt);

const { db } = require('./connection');
const { tryBookkeepingWrite } = require('./bookkeeping');
const { normalizeEmail, emailTaken, isDuplicateEmail } = require('./email-identity');
const { defaultCoverLanguages, normalizeCoverLanguages } = require('./cover-language-preference');
const { isTesterAccount } = require('../tester-accounts');

// ── Auth helpers ──────────────────────────────────────────────────────────────

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64);
  return { hash: hash.toString('hex'), salt };
}

async function verifyPassword(password, storedHash, salt) {
  const hash = await scrypt(password, salt, 64);
  return crypto.timingSafeEqual(Buffer.from(storedHash, 'hex'), hash);
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

// ── Users ─────────────────────────────────────────────────────────────────────

function getUserById(userId) {
  return db.prepare('SELECT id, username, email, is_admin, is_protected, avatar_path, public_profile, hide_from_feed, is_author, is_contributor, is_moderator, is_squire, pdf_access, display_name FROM users WHERE id = ?').get(userId) || null;
}

function getUserByUsername(username) {
  return db.prepare('SELECT id, username, avatar_path FROM users WHERE username = ?').get(username) || null;
}

function isUserModerator(userId) {
  return !!db.prepare('SELECT is_moderator FROM users WHERE id = ?').get(userId)?.is_moderator;
}

function isUserAdmin(userId) {
  return !!db.prepare('SELECT is_admin FROM users WHERE id = ?').get(userId)?.is_admin;
}

function canSeeAppXp(userId) {
  // Retning has access to aggregate app progression, independently of tester permissions.
  return isUserAdmin(userId) || isTesterAccount(userId) || userId === 26;
}

function getAdminUsername() {
  return db.prepare('SELECT username FROM users WHERE is_admin = 1 ORDER BY id LIMIT 1').get()?.username ?? '';
}

function getRandomMaintenanceMessage() {
  return db.prepare('SELECT message FROM maintenance_messages WHERE active = 1 ORDER BY RANDOM() LIMIT 1').get()?.message ?? 'Back shortly.';
}

async function adminUpdateUser(userId, fields) {
  const user = db.prepare('SELECT id, is_author FROM users WHERE id = ?').get(userId);
  if (!user) return { ok: false, error: 'Player not found' };

  if (fields.username !== undefined) {
    const trimmed = (fields.username || '').trim();
    if (!trimmed) return { ok: false, error: 'Username cannot be empty' };
    try {
      db.prepare('UPDATE users SET username = ? WHERE id = ?').run(trimmed, userId);
    } catch (e) {
      if (e.message.includes('UNIQUE')) return { ok: false, error: 'Username already taken' };
      throw e;
    }
  }
  if (fields.displayName !== undefined) {
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?')
      .run(user.is_author ? (fields.displayName?.trim() || null) : null, userId);
  }
  if (fields.publicProfile !== undefined)
    db.prepare('UPDATE users SET public_profile = ? WHERE id = ?').run(fields.publicProfile ? 1 : 0, userId);
  if (fields.hideFeed !== undefined)
    db.prepare('UPDATE users SET hide_from_feed = ? WHERE id = ?').run(fields.hideFeed ? 1 : 0, userId);
  if (fields.password?.trim()) {
    const { hash, salt } = await hashPassword(fields.password.trim());
    db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, userId);
  }
  if (fields.email !== undefined) {
    const r = setUserEmail(userId, (fields.email || '').trim() || null);
    if (r?.error === 'email_taken') return { ok: false, error: 'That email address is already in use by another account.' };
  }
  return { ok: true };
}

async function updateUsername(userId, newUsername) {
  try {
    const result = db.prepare('UPDATE users SET username = ? WHERE id = ?').run(newUsername, userId);
    return result.changes > 0;
  } catch (e) {
    if (e.message.includes('UNIQUE')) throw new Error('Username already taken');
    throw e;
  }
}

async function updatePassword(userId, currentPassword, newPassword) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return false;
  const ok = await verifyPassword(currentPassword, user.password_hash, user.salt);
  if (!ok) throw new Error('Current password is incorrect');
  const { hash, salt } = await hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, userId);
  return true;
}

function updateAvatar(userId, avatarPath) {
  db.prepare('UPDATE users SET avatar_path = ? WHERE id = ?').run(avatarPath, userId);
}

function getUserPrefs(userId, { withDefaults = true } = {}) {
  const row = db.prepare('SELECT ui_prefs, active_country, last_country FROM users WHERE id = ?').get(userId);
  let prefs;
  try { prefs = JSON.parse(row?.ui_prefs || 'null'); } catch {}
  if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs)) prefs = {};
  prefs.reduceMotion = '1';
  delete prefs.hideCyrillicCovers;
  delete prefs.coverDisplayLanguageDefaults;
  const languages = normalizeCoverLanguages(prefs.coverDisplayLanguages);
  if (languages) prefs.coverDisplayLanguages = languages;
  else delete prefs.coverDisplayLanguages;
  if (withDefaults) {
    prefs.coverDisplayLanguageDefaults = defaultCoverLanguages(row?.active_country, row?.last_country);
    prefs.coverDisplayLanguages ??= prefs.coverDisplayLanguageDefaults;
    prefs.companionView ??= 'grid';
  }
  return prefs;
}

function setUserPrefs(userId, prefs) {
  db.prepare('UPDATE users SET ui_prefs = ? WHERE id = ?').run(JSON.stringify({ ...prefs, reduceMotion: '1' }), userId);
}

async function createUser(username, password, email, { country } = {}) {
  const emailVal = normalizeEmail(email);
  if (emailTaken(db, emailVal)) throw new Error('That email address is already in use by another account.');
  const { hash, salt } = await hashPassword(password);
  const tmplIds = db.prepare(`SELECT id FROM join_templates WHERE active = 1`).all().map(r => r.id);
  const tmplId  = tmplIds.length ? tmplIds[Math.floor(Math.random() * tmplIds.length)] : null;
  const countryCode = String(country ?? '').toUpperCase();
  const detectedCountry = /^[A-Z]{2}$/.test(countryCode) && !['XX', 'ZZ'].includes(countryCode) ? countryCode : null;
  try {
    const result = db.prepare(
      'INSERT INTO users (username, password_hash, salt, email, join_template_id, last_country, ui_prefs) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(username, hash, salt, emailVal, tmplId, detectedCountry, JSON.stringify({ reduceMotion: '1' }));
    return { id: result.lastInsertRowid, username };
  } catch (e) {
    if (isDuplicateEmail(e)) throw new Error('That email address is already in use by another account.');
    if (e.message.includes('UNIQUE')) throw new Error('Username already taken');
    throw e;
  }
}

function setUserEmail(userId, email) {
  const val = normalizeEmail(email);
  if (emailTaken(db, val, userId)) return { error: 'email_taken' };
  try {
    db.prepare('UPDATE users SET email = ? WHERE id = ?').run(val, userId);
  } catch (error) {
    if (isDuplicateEmail(error)) return { error: 'email_taken' };
    throw error;
  }
  return { ok: true };
}

function getUserEmail(userId) {
  return db.prepare('SELECT email FROM users WHERE id = ?').get(userId)?.email || null;
}

function createPasswordResetToken(identifier) {
  const trimmed = (identifier || '').trim();
  if (!trimmed) return null;
  // Only accept a single mailbox as a username fallback, never an address list.
  const emailUsername = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
  // Exact usernames keep priority; email-shaped usernames also match without case sensitivity.
  const user = db.prepare('SELECT id, username, email FROM users WHERE username = ?').get(trimmed)
    || db.prepare('SELECT id, username, email FROM users WHERE lower(email) = ?').get(trimmed.toLowerCase())
    || (emailUsername.test(trimmed)
      ? db.prepare('SELECT id, username, email FROM users WHERE lower(username) = ? ORDER BY id LIMIT 1').get(trimmed.toLowerCase())
      : null);
  if (!user) return null;
  const userEmail = user.email || (emailUsername.test(user.username) ? user.username : null);
  if (!userEmail) return { noEmail: true };
  // Delete any existing token for this user
  db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(user.id);
  const token = require('crypto').randomBytes(32).toString('hex');
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  db.prepare('INSERT INTO password_reset_tokens (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, user.id, expiresAt);
  return { token, userEmail };
}

function validateResetToken(token) {
  const now = Math.floor(Date.now() / 1000);
  return db.prepare('SELECT user_id FROM password_reset_tokens WHERE token = ? AND expires_at > ?').get(token, now) || null;
}

async function consumeResetToken(token, newPassword) {
  const now = Math.floor(Date.now() / 1000);
  const row = db.prepare('SELECT user_id FROM password_reset_tokens WHERE token = ? AND expires_at > ?').get(token, now);
  if (!row) return { error: 'invalid_token' };
  // Delete before the async hash so a second concurrent request can't slip through.
  const del = db.prepare('DELETE FROM password_reset_tokens WHERE token = ?').run(token);
  if (del.changes === 0) return { error: 'invalid_token' };
  const { hash, salt } = await hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, row.user_id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
  return { ok: true };
}

const MAX_FAILED_ATTEMPTS = 5;
const TEMP_LOCK_SECONDS   = 15 * 60;

async function verifyUser(username, password) {
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) return null;

  const now = Math.floor(Date.now() / 1000);

  // Automatic login lockouts apply to every account.
  if (user.locked_until) {
    if (user.locked_until === -1) {
      return { locked: true, hard: true };
    }
    if (user.locked_until > now) {
      const minsLeft = Math.ceil((user.locked_until - now) / 60);
      return { locked: true, hard: false, minsLeft };
    }
    // Temp lock expired - clear it
    db.prepare('UPDATE users SET locked_until = NULL, failed_login_attempts = 0 WHERE id = ?').run(user.id);
  }

  const ok = await verifyPassword(password, user.password_hash, user.salt);

  // A concurrent attempt or an administrator may have locked the account
  // while password verification was running.
  const currentLock = db.prepare('SELECT locked_until FROM users WHERE id = ?').get(user.id)?.locked_until;
  if (currentLock === -1) return { locked: true, hard: true };
  if (currentLock > now) return { locked: true, hard: false, minsLeft: Math.ceil((currentLock - now) / 60) };

  if (ok) {
    db.prepare('UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?').run(user.id);
    return { id: user.id, username: user.username };
  }

  // Count failures from the current database value, including concurrent attempts.
  const failure = db.prepare(`UPDATE users
    SET failed_login_attempts = COALESCE(failed_login_attempts, 0) + 1,
        locked_until = CASE WHEN COALESCE(failed_login_attempts, 0) + 1 >= ? THEN ? ELSE NULL END
    WHERE id = ? AND (locked_until IS NULL OR locked_until = 0)
    RETURNING failed_login_attempts, locked_until`).get(MAX_FAILED_ATTEMPTS, now + TEMP_LOCK_SECONDS, user.id);
  if (failure?.locked_until) {
    return { locked: true, hard: false, minsLeft: TEMP_LOCK_SECONDS / 60, justLocked: true };
  }

  return null;
}

// ── Sessions ──────────────────────────────────────────────────────────────────

function createSession(userId, { impersonation = false } = {}) {
  const token = generateToken();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at, is_impersonation) VALUES (?, ?, strftime(\'%s\',\'now\') + 1209600, ?)').run(token, userId, impersonation ? 1 : 0);
  return token;
}

function getSession(token) {
  return db.prepare('SELECT user_id, is_impersonation FROM sessions WHERE token = ? AND expires_at > strftime(\'%s\',\'now\')').get(token);
}

function refreshSession(token, platform) {
  const now = Math.floor(Date.now() / 1000);
  const expires = now + 1209600;
  const minute = Math.floor(now / 60);
  const session = db.prepare('SELECT expires_at, is_impersonation, platform, platform_minute FROM sessions WHERE token = ?').get(token);
  if (!session || session.expires_at <= now) return;
  const renew = session.expires_at <= expires - 60;
  const reportsPlatform = !session.is_impersonation && (platform === 'mobile' || platform === 'desktop');
  const sample = reportsPlatform && (session.platform_minute == null || session.platform_minute < minute);
  const platformChanged = reportsPlatform && platform !== session.platform;
  if (!renew && !platformChanged && !sample) return;
  tryBookkeepingWrite(() => {
    db.transaction(() => {
      if (sample) {
        const row = db.prepare(`UPDATE sessions SET platform_minute = ?
          WHERE token = ? AND expires_at > ? AND (platform_minute IS NULL OR platform_minute < ?)
          RETURNING user_id`).get(minute, token, now, minute);
        if (row) {
          db.prepare(`INSERT INTO user_platform_usage (user_id, desktop_minutes, mobile_minutes)
            VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET
            desktop_minutes = desktop_minutes + excluded.desktop_minutes,
            mobile_minutes = mobile_minutes + excluded.mobile_minutes`)
            .run(row.user_id, Number(platform === 'desktop'), Number(platform === 'mobile'));
        }
      }
      if (renew || platformChanged) {
        db.prepare('UPDATE sessions SET expires_at = MAX(expires_at, ?), platform = COALESCE(?, platform) WHERE token = ? AND expires_at > ?')
          .run(renew ? expires : session.expires_at, platformChanged ? platform : null, token, now);
      }
    })();
  });
}

function purgeExpiredSessions() {
  return db.prepare('DELETE FROM sessions WHERE expires_at <= strftime(\'%s\',\'now\')').run().changes;
}

function purgeOldNotifications() {
  const cutoff = Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60;
  return db.prepare('DELETE FROM notifications WHERE seen = 1 AND created_at < ?').run(cutoff).changes;
}

function purgeOldHeartbeats() {
  const cutoff = Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60;
  db.transaction(() => {
    db.prepare(`
      UPDATE users SET heartbeat_minutes_banked = heartbeat_minutes_banked + (
        SELECT COUNT(*) FROM xp_events
        WHERE xp_events.user_id = users.id
          AND xp_events.event = 'idle_heartbeat'
          AND xp_events.created_at < ?
      )
    `).run(cutoff);
    db.prepare(`DELETE FROM xp_events WHERE event = 'idle_heartbeat' AND created_at < ?`).run(cutoff).changes;
  })();
}

function walCheckpoint() {
  db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').run();
}

function deleteSession(token) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

module.exports = {
  hashPassword, verifyPassword, generateToken,
  getUserById, getUserByUsername, isUserAdmin, isUserModerator, canSeeAppXp, getAdminUsername, getRandomMaintenanceMessage,
  adminUpdateUser, updateUsername, updatePassword, updateAvatar, getUserPrefs, setUserPrefs,
  createUser, setUserEmail, getUserEmail,
  createPasswordResetToken, validateResetToken, consumeResetToken,
  verifyUser,
  createSession, getSession, refreshSession, purgeExpiredSessions,
  purgeOldNotifications, purgeOldHeartbeats, walCheckpoint, deleteSession,
};
