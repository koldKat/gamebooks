import { createKingdomRoster } from '../../engines/grailquest/kingdom-of-horror-roster.js';

export const definition = Object.freeze({
  id: 4280,
  title: 'Царството на ужаса',
  family: 'grailquest',
  language: 'bg',
  stateKey: 'sim4280',
  i18nPrefix: 'battlesim4280',
  combatOnly: true,
});

export const { catalog, loadRoster } = createKingdomRoster(definition.id);
