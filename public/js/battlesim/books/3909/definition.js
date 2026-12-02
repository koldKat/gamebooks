import { createDualSonicRoster } from '../../engines/sonic/dual-roster.js';

export const definition = Object.freeze({ id: 3909, title: 'Пазителите на зоните', family: 'sonic-dual', stateKey: 'sim3909', i18nPrefix: 'battlesim3909' });
export const { getRoster, getPlayerDefaults, loadRoster } = createDualSonicRoster(definition);
