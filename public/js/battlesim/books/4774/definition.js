import { createWrongTurnRoster } from '../../engines/wrong-turn/roster.js';
import { definition as magazineEdition } from '../797/definition.js';

export const definition = Object.freeze({
  ...magazineEdition,
  id: 4774,
  title: "Wrong Way Go Back!",
  language: 'en',
  stateKey: 'sim4774',
  i18nPrefix: 'battlesim4774',
});

export const { roster, loadRoster } = createWrongTurnRoster(definition.id);
