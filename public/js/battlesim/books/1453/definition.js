import { createSonicRoster } from '../../engines/sonic/roster.js';

export const definition = Object.freeze({ id: 1453, title: "Stormin' Sonic", family: 'sonic', stateKey: 'sim1453', i18nPrefix: 'battlesim1453' });
export const { getRoster, getPlayerDefaults, loadRoster } = createSonicRoster(definition);
