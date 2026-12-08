import { createRosterLoader } from '../../roster-data.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';

export function createRevengePanel(definition, normalizeSavedState) {
  let roster;
  const loadRoster = createRosterLoader(definition.id, 'CATALOG', entries => {
    const support = entries[0]?.support;
    if (!support?.defaults || !Array.isArray(support.items) ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Revenge of the Vampire roster');
    }
    roster = entries;
  });
  return createFantasyApp({
    definition,
    loadRoster,
    getRoster: () => roster,
    getSettings: () => roster[0].support,
    normalizeSavedState,
  });
}
