import { createRosterLoader } from '../../roster-data.js';

export function createSalamonisRoster(bookId) {
  let roster = [];
  const loadRoster = createRosterLoader(bookId, 'CATALOG', entries => {
    if (entries.length !== 37 || !entries[0]?.support?.defaults?.fixedScores ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Secrets of Salamonis roster');
    }
    roster = entries;
  });
  return {
    loadRoster,
    getRoster: () => roster,
    getSettings: () => roster[0]?.support,
  };
}
