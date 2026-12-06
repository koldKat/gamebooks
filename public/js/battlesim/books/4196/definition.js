import { createFearConfig } from '../../engines/appointment-with-fear/config.js';

export const definition = Object.freeze({
  id: 4196, title: 'Среща с F.E.A.R.', family: 'fighting-fantasy',
  stateKey: 'sim4196', i18nPrefix: 'battlesim4196', language: 'bg',
});

export const { FEAR_RULES, loadRoster } = createFearConfig(definition.id);
