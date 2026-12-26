import { definition as magazineEdition, createEditionRoster } from '../810/definition.js';

export const definition = Object.freeze({
  ...magazineEdition,
  id: 4782,
  title: "The Way of the Quail (Preview)",
  language: 'en',
  stateKey: 'sim4782',
  i18nPrefix: 'battlesim4782',
});

export const { roster, loadRoster } = createEditionRoster(definition.id);
