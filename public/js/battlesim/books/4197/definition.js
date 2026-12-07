import { createRebelPlanetConfig } from '../../engines/rebel-planet/config.js';

export const definition = Object.freeze({
  id: 4197, title: 'Бунтовната планета', family: 'fighting-fantasy',
  stateKey: 'sim4197', i18nPrefix: 'battlesim4197', language: 'bg',
});

export const config = createRebelPlanetConfig(definition.id);
export const { REBEL_RULES, loadRoster } = config;
