import { createKingsportRoster } from '../../engines/kingsport.js';

export const definition = Object.freeze({
  id: 4295,
  title: 'Метаморфозата в Кингспорт',
  family: 'kingsport',
  language: 'bg',
  stateKey: 'sim4295',
  i18nPrefix: 'battlesim4295',
});

export const { getEncounters, loadRoster } = createKingsportRoster(definition.id);
