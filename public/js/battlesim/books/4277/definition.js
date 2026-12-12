import { createDenRoster } from '../../engines/grailquest/den-of-dragons-roster.js';

export const definition = Object.freeze({
  id: 4277,
  title: 'Леговището на драконите',
  family: 'grailquest',
  language: 'bg',
  stateKey: 'sim4277',
  i18nPrefix: 'battlesim4277',
});

export const { loadRoster, getRoster } = createDenRoster(definition.id);
