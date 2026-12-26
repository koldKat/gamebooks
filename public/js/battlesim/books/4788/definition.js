import { definition as magazineEdition, createEditionRoster } from '../817/definition.js';

export const definition = Object.freeze({
  ...magazineEdition,
  id: 4788,
  title: "Area 51",
  language: 'en',
  stateKey: 'sim4788',
  i18nPrefix: 'battlesim4788',
});

export const { roster, loadRoster } = createEditionRoster(definition.id);
export { DIFFICULTIES } from '../817/definition.js';
