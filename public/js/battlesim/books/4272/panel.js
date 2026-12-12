import { definition } from './definition.js';
import { createCretanSim } from '../../engines/cretan.js';

export const { init, render, setVisible } = createCretanSim({
  ...definition,
  bookId: definition.id,
  idPrefix: definition.stateKey,
});
