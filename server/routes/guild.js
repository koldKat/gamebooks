'use strict';

const db = require('../db');
const { authenticate, send, readBody, isRequestImpersonating } = require('../request-helpers');
const { userBadgePush } = require('../sse');

async function handleGuild(req, res, action) {
  const userId = await authenticate(req, res);
  if (userId === null) return;
  if (action) {
    if (isRequestImpersonating(req)) return send(res, 403, { error: 'impersonating' });
    const body = await readBody(req);
    const result = db.guilds.change(userId, action, body ?? {});
    if (result.error) return send(res, 400, { error: result.error });
    for (const id of result.affected) userBadgePush(id, { type: 'badge_state_changed', guildChanged: true });
  }
  send(res, 200, db.guilds.snapshot(userId));
}

module.exports = { handleGuild };
