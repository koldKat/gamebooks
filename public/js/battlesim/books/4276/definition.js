import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4276,
  title: 'Замъкът на мрака',
  family: 'grailquest',
  language: 'bg',
  stateKey: 'sim4276',
  i18nPrefix: 'battlesim4276',
});

export let ENCOUNTERS = Object.freeze([]);
export const loadRoster = createRosterLoader(definition.id, 'CASTLE_COMBAT', rows => {
  const sections = new Set(rows.map(entry => entry.section));
  if (sections.size !== rows.length || rows.some(entry => !entry.names?.bg || !entry.enemies?.length)) {
    throw new TypeError('Invalid Castle of Darkness encounter catalog');
  }
  ENCOUNTERS = Object.freeze(rows);
});
