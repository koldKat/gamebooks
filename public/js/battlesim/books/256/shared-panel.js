import { createRosterLoader } from '../../roster-data.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { projectLegacySingleOpponentFight } from '../../engines/fighting-fantasy/legacy-state.js';

export function createBloodbonesPanel(definition, { readLegacyState = false } = {}) {
  let roster;
  const loadRoster = createRosterLoader(definition.id, 'BLOODBONES', entries => {
    if (!entries[0]?.support?.defaults || !Array.isArray(entries[0].support.items) ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Bloodbones roster');
    }
    roster = entries;
  });
  return createFantasyApp({
    definition,
    loadRoster,
    getRoster: () => roster,
    getSettings: () => roster[0].support,
    normalizeSavedState: readLegacyState
      ? saved => projectLegacySingleOpponentFight(saved, { antidoteDoses: 0 })
      : undefined,
  });
}
