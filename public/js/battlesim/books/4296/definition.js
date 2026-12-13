import {createCravenManorRoster} from '../567/definition.js';

export const definition = Object.freeze({
  id: 4296,
  title: 'Призраците на имението Крейвън',
  family: 'craven-manor',
  language: 'bg',
  stateKey: 'sim4296',
  i18nPrefix: 'battlesim4296',
});

export const {encounters, loadRoster} = createCravenManorRoster(definition.id);
