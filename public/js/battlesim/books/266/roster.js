import { createRosterLoader } from '../../roster-data.js';

export function createGiantsRoster(bookId) {
  let roster = [];
  const loadRoster = createRosterLoader(bookId, 'CATALOG', entries => {
    if (entries.length !== 31 || entries[0]?.support?.defaults?.provisions !== 10 ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Shadow of the Giants roster');
    }
    roster = entries;
  });
  return {
    loadRoster,
    getRoster: () => roster,
    getSettings: () => roster[0]?.support,
  };
}
