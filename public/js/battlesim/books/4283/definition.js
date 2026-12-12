import { createLegionRoster } from '../../engines/grailquest/legion-of-the-dead-roster.js';

export const definition = Object.freeze({
  id: 4283,
  title: 'Легионът на мъртвите',
  family: 'grailquest',
  language: 'bg',
  stateKey: 'sim4283',
  i18nPrefix: 'battlesim4283',
  combatOnly: true,
});

export const { catalog, loadRoster } = createLegionRoster(definition.id);
