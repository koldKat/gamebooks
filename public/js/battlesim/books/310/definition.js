// Identity and database-backed encounter presets for the original English edition.
import { createTigerRoster } from '../../engines/way-of-the-tiger/roster.js';

export const definition = Object.freeze({ id: 310, title: 'Avenger!', family: 'way-of-the-tiger',
  stateKey: 'sim310', i18nPrefix: 'battlesim310' });
export const { loadRoster, getEncounters } = createTigerRoster(definition.id);
