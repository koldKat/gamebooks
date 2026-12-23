import { createRosterLoader } from '../../roster-data.js';
import { installMoneyRoster } from '../700/definition.js';

export const definition = Object.freeze({ id: 4689, title: 'Money and Gangsters 3', family: 'money-and-gangsters', stateKey: 'sim4689', i18nPrefix: 'battlesim4689', language: 'en' });
export const loadRoster = createRosterLoader(4689, 'CATALOG', installMoneyRoster);
