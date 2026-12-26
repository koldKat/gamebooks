import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({id: 817, title: 'Зона 51', family: 'ammunition-resource', stateKey: 'sim817', i18nPrefix: 'battlesim817'});
export const RULES_REVISION = 1;
export const DIFFICULTIES = ['easy', 'hard', 'apocalyptic'];

export function createEditionRoster(bookId) {
  const roster = { encounters: [] };
  const loadRoster = createRosterLoader(bookId, 'CATALOG', entries => {
    roster.encounters.splice(0, roster.encounters.length, ...entries.flatMap(entry => entry.variants).sort((a, b) => a.order - b.order).map(variant => variant.spec));
  });
  roster.encounterPreset = function encounterPreset(section, difficulty = 'easy') {
    const row = roster.encounters.find(value => value.section === Number(section));
    const index = DIFFICULTIES.indexOf(difficulty);
    if (!row || index < 0) throw new RangeError('Invalid encounter');
    return {...row, count: row.counts?.[index] ?? row.count};
  };
  return { roster, loadRoster };
}

export const { roster, loadRoster } = createEditionRoster(definition.id);
export const ENCOUNTERS = roster.encounters;
export const encounterPreset = roster.encounterPreset;
