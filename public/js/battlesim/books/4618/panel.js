import { createKralskaSim, resolveRound } from '../../engines/kralska.js';
import { definition } from './definition.js';

export { resolveRound };

export const { init, render, setVisible } = createKralskaSim({
  bookId: definition.id,
  idPrefix: definition.stateKey,
  stateKey: definition.stateKey,
  i18nPrefix: definition.i18nPrefix,
  startSila: 5,
  startIzd: 20,
  preserveDeadPlayer: true,
});
