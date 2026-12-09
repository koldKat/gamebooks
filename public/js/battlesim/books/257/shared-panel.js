import { createRosterLoader } from '../../roster-data.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { projectLegacySingleOpponentFight } from '../../engines/fighting-fantasy/legacy-state.js';

export function createEyeOfTheDragonPanel(definition, { readLegacyState = false } = {}) {
  let roster;
  const loadRoster = createRosterLoader(definition.id, 'EYE_OF_THE_DRAGON', entries => {
    const settings = entries[0]?.support;
    if (!settings?.defaults || !Array.isArray(settings.items) ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Eye of the Dragon roster');
    }
    roster = entries;
  });
  return createFantasyApp({
    definition,
    loadRoster,
    getRoster: () => roster,
    getSettings: () => roster[0].support,
    normalizeSavedState: readLegacyState ? projectLegacySingleOpponentFight : undefined,
  });
}
