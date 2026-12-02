import { createDualSonicRoster } from '../../engines/sonic/dual-roster.js';

export const definition = Object.freeze({ id: 1449, title: 'Zone Rangers', family: 'sonic-dual', stateKey: 'sim1449', i18nPrefix: 'battlesim1449' });
export const { getRoster, getPlayerDefaults, loadRoster } = createDualSonicRoster(definition);
