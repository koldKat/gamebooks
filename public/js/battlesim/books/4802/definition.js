import { definition as magazineEdition, createIslandRoster } from '../838/definition.js';

export const definition = Object.freeze({
  ...magazineEdition,
  id: 4802,
  title: "The Island of Illusions",
  language: 'en',
  stateKey: 'sim4802',
  i18nPrefix: 'battlesim4802',
});

export const { roster, loadRoster } = createIslandRoster(definition.id);
