import { definition as magazineEdition, createEditionRoster } from '../812/definition.js';

export const definition = Object.freeze({
  ...magazineEdition,
  id: 4784,
  title: "In the Forest of Forgetting",
  language: 'en',
  stateKey: 'sim4784',
  i18nPrefix: 'battlesim4784',
});

export const { roster, loadRoster } = createEditionRoster(definition.id);
