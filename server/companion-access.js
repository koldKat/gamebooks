'use strict';

const { isTesterAccount } = require('./tester-accounts');

// Identify accounts authorized to test companion trading and single-copy counts.
function canTestCompanions(account) {
  return account?.is_admin === 1 || isTesterAccount(account?.id);
}

module.exports = { canTestCompanions };
