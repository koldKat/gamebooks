import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 810,
  title: 'Пътят на Пъдпъдъка - промо',
  family: 'opposed-attack',
  stateKey: 'sim810',
  i18nPrefix: 'battlesim810',
});
export const RULES_REVISION = 1;

export function createEditionRoster(bookId) {
  const roster = { encounters: [], escapeRules: {} };
  const loadRoster = createRosterLoader(bookId, 'ENCOUNTERS', entries => {
    const rules = entries.find(entry => entry.support)?.support.rules;
    if (!rules) throw new Error('Incomplete Quail escape settings');
    Object.assign(roster.escapeRules, rules);
    roster.encounters.splice(0, roster.encounters.length, ...entries.map(({support, ...entry}) => entry));
  });
  return { roster, loadRoster };
}

export const { roster, loadRoster } = createEditionRoster(definition.id);
export const ENCOUNTERS = roster.encounters;
export const ESCAPE_RULES = roster.escapeRules;
