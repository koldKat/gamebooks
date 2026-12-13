import { createUrowenRoster } from '../../engines/urowen/roster.js';

export const definition = Object.freeze({
  id: 4291,
  title: 'Героите на Уроуен',
  family: 'urowen',
  language: 'bg',
  stateKey: 'sim4291',
  i18nPrefix: 'battlesim4291',
});

export const { loadRoster, getSource } = createUrowenRoster(definition.id);
