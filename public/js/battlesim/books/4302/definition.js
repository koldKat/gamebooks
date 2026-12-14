import {createHeroesRoster} from '../613/definition.js';

export const definition = Object.freeze({
  id: 4302,
  title: 'Герои',
  family: 'shadow-thief',
  language: 'bg',
  stateKey: 'sim4302',
  i18nPrefix: 'battlesim4302',
  classicI18nPrefix: 'battlesim4300',
  extendedRules: true,
  mountedCombat: true,
});

export const {getEncounters, loadRoster} = createHeroesRoster(definition.id);
