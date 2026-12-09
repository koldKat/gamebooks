import { createRosterLoader } from '../../roster-data.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { projectLegacySingleOpponentFight } from '../../engines/fighting-fantasy/legacy-state.js';

export function createStormslayerPanel(definition, { readLegacyState = false } = {}) {
  let roster;
  const loadRoster = createRosterLoader(definition.id, 'STORMSLAYER', entries => {
    const settings = entries[0]?.support;
    if (!settings?.defaults || !Array.isArray(settings.items) ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Stormslayer roster');
    }
    roster = entries;
  });
  return createFantasyApp({
    definition,
    loadRoster,
    getRoster: () => roster,
    getSettings: () => roster[0].support,
    normalizeSavedState: readLegacyState
      ? saved => projectLegacySingleOpponentFight(saved, {
        arrows:0, bolts:0, powderCharges:0, sureLuckUses:0, metalGear:0, allyStamina:8,
      })
      : undefined,
  });
}
