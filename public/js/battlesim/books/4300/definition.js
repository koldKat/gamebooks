import {createJailbreakRoster} from '../611/definition.js';

export const definition = Object.freeze({
  id: 4300,
  title: 'Бягство от затвора',
  family: 'shadow-thief',
  language: 'bg',
  stateKey: 'sim4300',
  i18nPrefix: 'battlesim4300',
  classicI18nPrefix: 'battlesim4300',
});

export const {getEncounters, loadRoster} = createJailbreakRoster(definition.id);
