import {createShadowChaserRoster} from '../592/definition.js';

export const definition = Object.freeze({id:71, title:'Ловец на сенки',
  family:'usborne-adventure', stateKey:'sim71', i18nPrefix:'battlesim71', language:'bg'});
export const {encounters, loadRoster} = createShadowChaserRoster(definition.id);
