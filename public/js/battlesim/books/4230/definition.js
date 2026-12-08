import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4230,
  title: 'Рицарите на гибелта',
  family: 'fighting-fantasy',
  stateKey: 'sim4230',
  i18nPrefix: 'battlesim4230',
  language: 'bg',
});

let roster = [];
export const getRoster = () => roster;
export const getSettings = () => roster[0]?.support;
export const loadRoster = createRosterLoader(definition.id, 'CATALOG', entries => {
  const support = entries[0]?.support;
  if (!support?.defaults || !Array.isArray(support.items) ||
      entries.some(entry => !entry.section || !entry.enemies?.length || !entry.printedRules?.length)) {
    throw new Error('Incomplete Knights of Doom roster');
  }
  roster = entries;
});
