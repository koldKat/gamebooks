'use strict';

const { publicName } = require('../public-name');

// Membership is account-wide. Parties and their book/run state are independent.
function createGuilds(db, { computeLevel, xpForLevel }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guilds (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 60)
    );
    CREATE TABLE IF NOT EXISTS guild_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      joined_at INTEGER NOT NULL DEFAULT (unixepoch()),
      contributed INTEGER NOT NULL DEFAULT 0, received INTEGER NOT NULL DEFAULT 0,
      carry REAL NOT NULL DEFAULT 0 CHECK(carry >= 0 AND carry < 1)
    );
    CREATE INDEX IF NOT EXISTS guild_roster ON guild_members(guild_id, id);
    CREATE TABLE IF NOT EXISTS guild_invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
      invited_by INTEGER NOT NULL REFERENCES guild_members(id) ON DELETE CASCADE,
      invitee INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(guild_id, invitee)
    );
    CREATE INDEX IF NOT EXISTS guild_incoming ON guild_invites(invitee);
    CREATE INDEX IF NOT EXISTS guild_outgoing ON guild_invites(invited_by);
    CREATE TRIGGER IF NOT EXISTS guild_last_member AFTER DELETE ON guild_members
      WHEN NOT EXISTS (SELECT 1 FROM guild_members WHERE guild_id=OLD.guild_id)
      BEGIN DELETE FROM guilds WHERE id=OLD.guild_id; END;
  `);

  const membership = db.prepare(`SELECT g.id, g.name, m.id AS membershipId,
      m.id=(SELECT MIN(id) FROM guild_members WHERE guild_id=g.id) AS leader
    FROM guild_members m JOIN guilds g ON g.id=m.guild_id WHERE m.user_id=?`);
  const members = db.prepare(`SELECT u.id, u.username, u.xp, m.contributed, m.received
    FROM guild_members m JOIN users u ON u.id=m.user_id WHERE m.guild_id=? ORDER BY m.id`);
  const incoming = db.prepare(`SELECT i.id, g.name, u.username FROM guild_invites i
    JOIN guilds g ON g.id=i.guild_id JOIN guild_members m ON m.id=i.invited_by
    JOIN users u ON u.id=m.user_id WHERE i.invitee=? ORDER BY i.id`);
  const outgoing = db.prepare(`SELECT i.id, u.username FROM guild_invites i JOIN users u ON u.id=i.invitee
    WHERE i.guild_id=? ORDER BY i.id`);
  const add = db.prepare('INSERT INTO guild_members(guild_id,user_id) VALUES(?,?)');
  const pending = db.prepare('SELECT * FROM guild_invites WHERE id=?');
  const recipients = db.prepare(`SELECT user_id FROM guild_members WHERE guild_id=?
    UNION SELECT invitee FROM guild_invites WHERE guild_id=?`).pluck();

  function safeInvite({ username, ...row }) {
    return { ...row, username: publicName(username) };
  }

  function snapshot(userId) {
    const guild = membership.get(userId);
    if (!guild) return { guild: null, incoming: incoming.all(userId).map(safeInvite) };
    const roster = members.all(guild.id).map(({ id, username, xp, contributed, received }, index) => {
      const level = computeLevel(xp);
      return { username: publicName(username), level, xp, next: xpForLevel(level + 1), floor: xpForLevel(level),
        contributed, received, you: id === userId, leader: index === 0 };
    });
    return { guild: { id: guild.id, name: guild.name, canRename: !!guild.leader,
      members: roster, outgoing: outgoing.all(guild.id).map(safeInvite) }, incoming: [] };
  }

  const change = db.transaction((userId, action, input) => {
    const current = membership.get(userId);
    const affected = new Set([userId]);
    let guildId = current?.id;
    const inviteId = input.inviteId;
    if (action === 'create' || action === 'rename') {
      const name = typeof input.name === 'string' ? input.name.trim() : '';
      if (!name || name.length > 60 || /[\x00-\x1f\x7f]/.test(name)) return { error: 'name' };
      if (action === 'create') {
        if (current) return { error: 'member' };
        guildId = db.prepare('INSERT INTO guilds(name) VALUES(?)').run(name).lastInsertRowid;
        add.run(guildId, userId);
      } else {
        if (!current?.leader) return { error: 'leader' };
        db.prepare('UPDATE guilds SET name=? WHERE id=?').run(name, guildId);
      }
    } else if (action === 'invite') {
      if (!current) return { error: 'missing' };
      const name = typeof input.username === 'string' ? input.username.trim() : '';
      const target = db.prepare('SELECT id FROM users WHERE username=?').get(name);
      if (!target) return { error: 'unknown' };
      if (target.id === userId) return { error: 'self' };
      if (membership.get(target.id)) return { error: 'member' };
      if (!db.prepare('INSERT OR IGNORE INTO guild_invites(guild_id,invited_by,invitee) VALUES(?,?,?)')
        .run(guildId, current.membershipId, target.id).changes) return { error: 'pending' };
    } else if (action === 'accept' || action === 'decline' || action === 'cancel') {
      const invite = Number.isSafeInteger(inviteId) && pending.get(inviteId);
      if (!invite || (action === 'cancel' ? guildId !== invite.guild_id : userId !== invite.invitee)) {
        return { error: 'expired' };
      }
      affected.add(invite.invitee);
      guildId = invite.guild_id;
      if (action === 'accept') {
        if (current) return { error: 'member' };
        add.run(guildId, userId);
      }
      db.prepare('DELETE FROM guild_invites WHERE id=?').run(inviteId);
    } else if (action === 'leave') {
      if (!current) return { error: 'missing' };
      for (const id of recipients.all(guildId, guildId)) affected.add(id);
      db.prepare('DELETE FROM guild_members WHERE user_id=?').run(userId);
    } else return { error: 'invalid' };
    if (action === 'create' || action === 'accept') {
      // Joining settles every other offer, including its sender's pending list.
      const other = db.prepare(`SELECT DISTINCT m.user_id FROM guild_invites i
        JOIN guild_members m ON m.guild_id=i.guild_id WHERE i.invitee=?`).pluck().all(userId);
      for (const id of other) affected.add(id);
      db.prepare('DELETE FROM guild_invites WHERE invitee=?').run(userId);
    }
    for (const id of recipients.all(guildId, guildId)) affected.add(id);
    return { affected: [...affected] };
  });

  const peers = db.prepare(`SELECT m.user_id AS id, m.carry, u.xp, u.bonus_gc_mint_purchased
    FROM guild_members s JOIN guild_members m ON s.guild_id=m.guild_id JOIN users u ON u.id=m.user_id
    WHERE s.user_id=? AND m.user_id<>s.user_id AND s.joined_at<=? AND m.joined_at<=?`);
  const credit = db.prepare('UPDATE users SET xp=xp+? WHERE id=?');
  const received = db.prepare('UPDATE guild_members SET received=received+?, carry=? WHERE user_id=?');
  const contributed = db.prepare('UPDATE guild_members SET contributed=contributed+? WHERE user_id=?');

  // Called inside the source award's transaction, after its uniqueness check.
  // Never replay the action or its multipliers for another player.
  function share(userId, amount, earnedAt, userCount, onCredit) {
    const when = earnedAt == null ? Number.MAX_SAFE_INTEGER : Math.floor(+earnedAt / 1000);
    const others = peers.all(userId, when, when);
    if (!others.length) return;
    contributed.run(amount, userId);
    const portion = amount / Math.max(2, others.length);
    for (const member of others) {
      const limit = xpForLevel(Math.max(userCount, computeLevel(member.xp)) + 1) - 1;
      const room = Math.max(0, limit - member.xp);
      if (!room) continue;
      // Preserve fractions across small awards, dropping overflow at the player cap.
      const total = member.carry + portion;
      const whole = Math.floor(total + 1e-9);
      const delta = Math.min(whole, room);
      received.run(delta, total >= room ? 0 : Math.max(0, total - whole), member.id);
      if (!delta) continue;
      credit.run(delta, member.id);
      onCredit(member, delta);
    }
  }

  return { snapshot, change: change.immediate, share };
}

module.exports = { createGuilds };
