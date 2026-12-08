import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4229,
  title: 'Блатото на смъртта',
  family: 'fighting-fantasy',
  stateKey: 'sim4229',
  i18nPrefix: 'battlesim4229',
  language: 'bg',
});

let roster = [];
export const getRoster = () => roster;
export const getSettings = () => roster[0]?.support;
export const loadRoster = createRosterLoader(definition.id, 'CATALOG', entries => {
  if (!entries[0]?.support?.defaults || !Array.isArray(entries[0].support.items) ||
      entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
    throw new Error('Incomplete Deathmoor roster');
  }
  roster = entries;
});
