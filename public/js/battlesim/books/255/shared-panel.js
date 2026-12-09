import { createRosterLoader } from '../../roster-data.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { projectLegacySingleOpponentFight } from '../../engines/fighting-fantasy/legacy-state.js';

export function createMummyPanel(definition, { readLegacyState = false } = {}) {
  let roster;
  const loadRoster = createRosterLoader(definition.id, 'CATALOG', entries => {
    const settings = entries[0]?.support;
    if (!settings?.defaults || !Array.isArray(settings.items) ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Curse of the Mummy roster');
    }
    roster = entries;
  });

  return createFantasyApp({
    definition,
    loadRoster,
    getRoster: () => roster,
    getSettings: () => roster[0].support,
    normalizeSavedState: readLegacyState ? saved => projectLegacySingleOpponentFight(saved, { poison:0 }) : undefined,
  });
}
