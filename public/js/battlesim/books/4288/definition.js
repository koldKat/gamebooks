import { createShadowsCatalog } from '../../engines/forbidden-gateway-roster.js';

export const definition = Object.freeze({
  id: 4288,
  title: 'Където дебнат сенките',
  family: 'forbidden-gateway',
  language: 'bg',
  stateKey: 'sim4288',
  i18nPrefix: 'battlesim4288',
});

export const catalog = createShadowsCatalog(definition.id);
export const { loadRoster } = catalog;
