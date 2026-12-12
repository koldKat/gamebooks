import { createTombRoster } from '../../engines/grailquest/tomb-of-nightmares-roster.js';

export const definition = Object.freeze({
  id: 4282,
  title: 'Гробницата на кошмарите',
  family: 'grailquest',
  language: 'bg',
  stateKey: 'sim4282',
  i18nPrefix: 'battlesim4282',
  combatOnly: true,
});

export const { catalog, loadRoster } = createTombRoster(definition.id);
