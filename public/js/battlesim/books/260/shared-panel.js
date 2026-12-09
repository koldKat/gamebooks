// Connect both editions of Night of the Necromancer to the shared combat panel.
import { createRosterLoader } from '../../roster-data.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { projectLegacySingleOpponentFight } from '../../engines/fighting-fantasy/legacy-state.js';

export function createNecromancerPanel(definition, { readLegacyState = false } = {}) {
  let roster;
  const loadRoster = createRosterLoader(definition.id, 'NIGHT_NECROMANCER', entries => {
    const support = entries[0]?.support;
    if (!support?.combatRules?.formReversion || !Array.isArray(support.characterProfiles) ||
        entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
      throw new Error('Incomplete Night of the Necromancer roster');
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
        profile:'ghost',
        will:Math.max(1, saved.player?.will ?? 6),
        reserveSkill:0, reserveSkillInitial:0, reserveStamina:0, reserveStaminaInitial:0,
        alarmCodewords:1,
      })
      : undefined,
  });
}
