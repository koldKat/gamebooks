import { createSonicRoster } from '../../engines/sonic/roster.js';

export const definition = Object.freeze({ id: 3910, title: 'Соник в окото на бурята', family: 'sonic', stateKey: 'sim3910', i18nPrefix: 'battlesim3910' });
export const { getRoster, getPlayerDefaults, loadRoster } = createSonicRoster(definition);
