import { createValleyEdition } from '../../engines/legendary-kingdoms/valley.js';

export const definition = Object.freeze({
  id: 4315,
  title: 'Долината на костите',
  family: 'legendary-kingdoms',
  stateKey: 'sim4315',
  i18nPrefix: 'battlesim4315',
});

export const edition = createValleyEdition(definition.id);
export const loadRoster = edition.loadRoster;
