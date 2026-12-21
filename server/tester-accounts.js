'use strict';

// Keep tester permissions tied to account IDs when a username changes.
const testerAccountIds = Object.freeze([17, 174]);

function isTesterAccount(userId) {
  return testerAccountIds.includes(userId);
}

module.exports = { testerAccountIds, isTesterAccount };
