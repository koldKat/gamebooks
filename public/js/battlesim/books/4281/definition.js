import { createRealmRoster } from '../../engines/grailquest/realm-of-chaos-roster.js';

export const definition = Object.freeze({
  id: 4281,
  title: 'Владенията на хаоса',
  family: 'grailquest',
  language: 'bg',
  stateKey: 'sim4281',
  i18nPrefix: 'battlesim4281',
  combatOnly: true,
});

export const { catalog, loadRoster } = createRealmRoster(definition.id);
