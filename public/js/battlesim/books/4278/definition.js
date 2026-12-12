import { createGatewayRoster } from '../../engines/grailquest/gateway-of-doom-roster.js';

export const definition = Object.freeze({
  id: 4278,
  title: 'Портата на гибелта',
  family: 'grailquest',
  language: 'bg',
  stateKey: 'sim4278',
  i18nPrefix: 'battlesim4278',
});

export const { loadRoster, getRoster } = createGatewayRoster(definition.id);
