import { createVoyageRoster } from '../../engines/grailquest/voyage-of-terror-roster.js';

export const definition = Object.freeze({
  id: 4279,
  title: 'Плаване на ужаса',
  family: 'grailquest',
  language: 'bg',
  stateKey: 'sim4279',
  i18nPrefix: 'battlesim4279',
  combatOnly: true,
});

export const { catalog, loadRoster } = createVoyageRoster(definition.id);
