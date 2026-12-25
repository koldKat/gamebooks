import { createRosterLoader } from '../../roster-data.js';

export const DEFAULT_CHARACTER = Object.freeze({attack: 1, defence: 0, mobility: 6, skill: 4, stamina: 120});

export function createMagicRoster(id) {
  const values = {};
  const loadRoster = createRosterLoader(id, 'CATALOG', entries => {
    const ritual = entries.find(entry => entry.kind === 'ritual');
    values.ATTACKERS = Object.freeze(entries.find(entry => entry.kind === 'attackers').profiles.map(profile => Object.freeze(profile)));
    values.RITUAL_ENEMY = Object.freeze(ritual.profile);
    values.RITUAL_CHOICES = Object.freeze(ritual.ritualChoices);
    values.DUEL_CHOICES = Object.freeze(ritual.duelChoices);
    values.SPELL_COSTS = Object.freeze(ritual.spellCosts);
  });
  return {values, loadRoster};
}
