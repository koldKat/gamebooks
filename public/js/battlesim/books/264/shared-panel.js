import { createRosterLoader } from '../../roster-data.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { projectLegacySingleOpponentFight } from '../../engines/fighting-fantasy/legacy-state.js';

export function createCrystalOfStormsPanel(definition, { readLegacyState = false } = {}) {
  let roster = [];
  const loadRoster = createRosterLoader(definition.id, 'CRYSTAL_OF_STORMS_ENCOUNTERS', entries => {
    if (!entries[0]?.support?.defaults || !Array.isArray(entries[0].support.items) ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Crystal of Storms roster');
    }
    roster = entries;
  });
  const getSettings = () => roster[0]?.support;
  function normalizeSavedState(saved) {
    const data = projectLegacySingleOpponentFight(saved);
    if (!data.character || Number.isInteger(data.character.vesselSkill)) return data;
    const {extraStats, skillOffsets} = getSettings().defaults;
    const addFields = character => ({
      ...extraStats,
      vesselSkill: Math.max(0, character.skillInitial + skillOffsets.vesselSkill),
      ...character,
    });
    return {...data, character:addFields(data.character),
      fight:data.fight && {...data.fight, character:addFields(data.fight.character)}};
  }
  return createFantasyApp({
    definition, loadRoster, getRoster: () => roster, getSettings,
    normalizeSavedState: readLegacyState ? normalizeSavedState : undefined,
  });
}
