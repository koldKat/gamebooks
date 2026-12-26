import { createWrongTurnRoster } from '../../engines/wrong-turn/roster.js';
import { definition as magazineEdition } from '../797/definition.js';

export const definition = Object.freeze({
  // Identical fight schema. The app keeps each edition's runs under its own book ID.
  ...magazineEdition,
  id: 1309,
});

export const { roster, loadRoster } = createWrongTurnRoster(definition.id);
