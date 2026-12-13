import { createInnsmouthRoster } from '../../engines/innsmouth.js';

export const definition = Object.freeze({
  id: 4290,
  title: 'Инсмут: Откраднатото дете',
  family: 'innsmouth',
  language: 'bg',
  stateKey: 'sim4290',
  i18nPrefix: 'battlesim4290',
});

export const { loadRoster, getEncounters } = createInnsmouthRoster(definition.id);
