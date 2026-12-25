import { createMagicRoster } from '../../engines/true-magic/catalogue.js';
export { DEFAULT_CHARACTER } from '../../engines/true-magic/catalogue.js';

export const definition = Object.freeze({
  id: 4744, title: 'True Magic', family: 'true-magic', language: 'en',
  stateKey: 'sim4744', i18nPrefix: 'battlesim4744',
});
export const { values, loadRoster } = createMagicRoster(definition.id);
