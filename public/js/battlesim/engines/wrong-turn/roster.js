import { createRosterLoader } from '../../roster-data.js';

export function createWrongTurnRoster(bookId) {
  const roster = {
    encounters: [],
    rules: {},
    encounterFor(section) {
      return roster.encounters.find(entry => entry.section === Number(section));
    },
  };

  const loadRoster = createRosterLoader(bookId, 'ENCOUNTERS', entries => {
    const rules = entries.find(entry => entry.support)?.support.rules;
    if (!rules) throw new Error('Incomplete Wrong Turn settings');
    roster.rules = rules;
    roster.encounters = entries.map(({ support, ...entry }) => entry);
  });
  return { roster, loadRoster };
}
