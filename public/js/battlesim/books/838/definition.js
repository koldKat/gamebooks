import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({id: 838, title: 'Островът на илюзиите', family: 'island-of-illusions', stateKey: 'sim838', i18nPrefix: 'battlesim838'});
export const RULES_REVISION = 1;
export const MODES = ['duel', 'pirates', 'octopus', 'dogs'];
export function createIslandRoster(bookId) {
  const roster = { enemies: [], encounters: [], rules: {} };
  const loadRoster = createRosterLoader(bookId, 'CATALOG', entries => {
    const rules = entries.find(entry => entry.support)?.support.rules;
    if (!rules) throw new Error('Incomplete Island of Illusions settings');
    Object.assign(roster.rules, rules);
    const enemies = entries.filter(entry => Number.isInteger(entry.profileIndex))
      .sort((a, b) => a.profileIndex - b.profileIndex).map(entry => entry.profile);
    const encounters = entries.flatMap(entry => entry.variants).sort((a, b) => a.order - b.order).map(variant => variant.spec);
    roster.enemies.splice(0, roster.enemies.length, ...enemies);
    roster.encounters.splice(0, roster.encounters.length, ...encounters);
  });
  function encounterPreset(section) {
    const preset = roster.encounters.find(entry => entry.section === Number(section));
    if (!preset) throw new RangeError('Unknown encounter');
    return structuredClone(preset);
  }
  roster.encounterPreset = encounterPreset;
  return { roster, loadRoster };
}

export const { roster, loadRoster } = createIslandRoster(definition.id);
export const { enemies: ENEMIES, encounters: ENCOUNTERS, rules: ISLAND_RULES, encounterPreset } = roster;
