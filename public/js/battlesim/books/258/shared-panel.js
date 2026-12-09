import { createRosterLoader } from '../../roster-data.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { projectLegacySingleOpponentFight } from '../../engines/fighting-fantasy/legacy-state.js';

export function createHowlOfTheWerewolfPanel(definition, { readLegacyState = false } = {}) {
  let roster;
  const loadRoster = createRosterLoader(definition.id, 'HOWL_OF_THE_WEREWOLF', entries => {
    const settings = entries[0]?.support;
    if (!settings?.defaults || !Array.isArray(settings.items) ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Howl of the Werewolf roster');
    }
    roster = entries;
  });
  return createFantasyApp({
    definition,
    loadRoster,
    getRoster: () => roster,
    getSettings: () => roster[0].support,
    normalizeSavedState: readLegacyState
      ? saved => projectLegacySingleOpponentFight(saved, {allyStamina:9,regularBullets:0,silverBullets:0})
      : undefined,
  });
}
