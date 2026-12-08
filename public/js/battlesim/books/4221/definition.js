import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4221,
  title: 'Аленият прилив',
  family: 'fighting-fantasy',
  stateKey: 'sim4221',
  i18nPrefix: 'battlesim4221',
  language: 'bg',
});

let roster = [];
export const getRoster = () => roster;
export const getSettings = () => roster[0]?.support;
export const loadRoster = createRosterLoader(definition.id, 'CATALOG', entries => {
  if (!entries[0]?.support || entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
    throw new Error('Incomplete Crimson Tide roster');
  }
  roster = entries;
});
