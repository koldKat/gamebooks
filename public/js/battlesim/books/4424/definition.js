import {createRosterLoader} from '../../roster-data.js';
import {normalizeEncounter, extendedCombatSkills, adjectives, equipmentModifiers} from '../../engines/slang/combat.js';

export const definition = Object.freeze({id: 4424, title: 'El cielo sobre Bangkok', family: 'slang',
  stateKey: 'sim4424', i18nPrefix: 'battlesim4424', combatSkills: Object.freeze(extendedCombatSkills),
  modifiers: Object.freeze([...adjectives, ...equipmentModifiers])});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 43 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error('Incomplete combat roster');
  encounters.splice(0, encounters.length, ...entries);
});
