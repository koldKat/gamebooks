import { createHouseOfHellRoster } from '../../engines/house-of-hell/roster.js';

export const definition = Object.freeze({
  id: 142, title: 'Къща от ада', family: 'fighting-fantasy',
  stateKey: 'sim142', i18nPrefix: 'battlesim142', language: 'bg',
});

export const { loadRoster, readRoster } = createHouseOfHellRoster(definition.id);
