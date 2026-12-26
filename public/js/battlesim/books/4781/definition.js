import { definition as magazineEdition, createEditionRoster } from '../809/definition.js';

export const definition = Object.freeze({
  ...magazineEdition,
  id: 4781,
  title: "Dawn of the Darklords",
  language: 'en',
  stateKey: 'sim4781',
  i18nPrefix: 'battlesim4781',
});

export const { roster, loadRoster } = createEditionRoster(definition.id);
