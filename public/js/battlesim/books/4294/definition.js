import { createArkhamRoster } from '../../engines/arkham-darkness.js';

export const definition = Object.freeze({
  id: 4294,
  title: 'Мрак над Аркъм',
  family: 'arkham-darkness',
  language: 'bg',
  stateKey: 'sim4294',
  i18nPrefix: 'battlesim4294',
});

export const { getEncounters, loadRoster } = createArkhamRoster(definition.id);
