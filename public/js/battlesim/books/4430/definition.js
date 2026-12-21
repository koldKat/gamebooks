import {createRosterLoader} from '../../roster-data.js';
import {normalizeEncounter, extendedCombatSkills, adjectives, equipmentModifiers} from '../../engines/slang/combat.js';

export const definition = Object.freeze({id: 4430, title: 'The Sky over Bangkok', family: 'slang',
  stateKey: 'sim4430', i18nPrefix: 'battlesim4430', combatSkills: Object.freeze(extendedCombatSkills),
  modifiers: Object.freeze([...adjectives, ...equipmentModifiers])});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 43 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error('Incomplete combat roster');
  encounters.splice(0, encounters.length, ...entries);
});
