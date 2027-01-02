'use strict';

// The original crystal rebrand swapped the display names. Move each wallet
// with its own rewards, trades and progress. SQLite updates trigger bodies,
// foreign keys and CHECK expressions without replaying any award.
function alignWalletNames(db) {
  db.transaction(() => {
    const columns = table => new Set(db.pragma('table_info(' + table + ')').map(row => row.name));
    const old = columns('user_diamonds');
    const other = columns('user_rubies');
    if (!old.size && !other.size) return; // new installation
    if (other.has('qualifying_events') && !old.has('qualifying_events')) return;
    if (!old.has('qualifying_events') || other.has('qualifying_events'))
      throw Error('Cannot identify the digging wallet. Check the crystal schema before startup.');

    // Include databases from before the completion wallet or Lucky Coins.
    db.exec('ALTER TABLE user_diamonds RENAME TO old_digging_wallet');
    if (other.size) db.exec('ALTER TABLE user_rubies RENAME TO user_diamonds');
    db.exec('ALTER TABLE old_digging_wallet RENAME TO user_rubies');
    for (const [table, existing, from, to] of [
      ['user_rubies', old, 'diamonds', 'rubies'],
      ['user_diamonds', other, 'rubies', 'diamonds'],
    ]) {
      for (const column of existing) {
        const renamed = column.replace(new RegExp('(^|_)' + from + '_'), '$1' + to + '_');
        if (column !== renamed) db.exec('ALTER TABLE ' + table + ' RENAME COLUMN ' + column + ' TO ' + renamed);
      }
    }
  }).immediate();
}

module.exports = { alignWalletNames };
