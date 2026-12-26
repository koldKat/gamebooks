import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 809,
  title: 'Зората на Мрачните Лордове',
  family: 'lone-wolf',
  stateKey: 'sim809',
  i18nPrefix: 'battlesim809',
});
export const RULES_REVISION = 1;

export function createEditionRoster(bookId) {
  const roster = { encounters: [] };
  const loadRoster = createRosterLoader(bookId, 'ENCOUNTERS', entries => {
    roster.encounters.splice(0, roster.encounters.length, ...entries);
  });
  return { roster, loadRoster };
}

export const { roster, loadRoster } = createEditionRoster(definition.id);
export const ENCOUNTERS = roster.encounters;
