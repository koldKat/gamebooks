import {createSavageRealmsRoster} from '../581/definition.js';

export const definition = Object.freeze({
  id: 4299,
  title: 'Равновесието на съдбата: Сага за легорианските крале',
  family: 'savage-realms',
  language: 'bg',
  stateKey: 'sim4299',
  i18nPrefix: 'battlesim4299',
});

export const {encounters, loadRoster} = createSavageRealmsRoster(definition.id);
