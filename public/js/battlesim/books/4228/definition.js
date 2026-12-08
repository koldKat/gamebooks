import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4228,
  title: 'Легендата за Загор',
  family: 'fighting-fantasy',
  stateKey: 'sim4228',
  i18nPrefix: 'battlesim4228',
  language: 'bg',
});

let roster = [];
export const getRoster = () => roster;
export const getSettings = () => roster[0]?.support;
export const loadRoster = createRosterLoader(definition.id, 'CATALOG', entries => {
  if (!entries[0]?.support?.characterProfiles?.length ||
      entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
    throw new Error('Incomplete Legend of Zagor roster');
  }
  roster = entries;
});
