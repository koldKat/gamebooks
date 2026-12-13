import { createBlackwoodRoster } from '../551/definition.js';

export const definition = Object.freeze({
  id: 4292,
  title: 'Замъкът в блатата на Блекууд',
  family: 'dungeons-to-dominions',
  language: 'bg',
  stateKey: 'sim4292',
  i18nPrefix: 'battlesim4292',
});

export const { encounters, loadRoster } = createBlackwoodRoster(definition.id);
