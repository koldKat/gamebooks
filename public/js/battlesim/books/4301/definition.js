import {createHuntedRoster} from '../612/definition.js';

export const definition = Object.freeze({
  id: 4301,
  title: 'Преследван',
  family: 'shadow-thief',
  language: 'bg',
  stateKey: 'sim4301',
  i18nPrefix: 'battlesim4301',
  classicI18nPrefix: 'battlesim4300',
  extendedRules: true,
});

export const {getEncounters, loadRoster} = createHuntedRoster(definition.id);
