import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({id: 812, title: 'В Гората на забравата', family: 'alternating-attack-defence', stateKey: 'sim812', i18nPrefix: 'battlesim812'});
export const RULES_REVISION = 1;

export function createEditionRoster(bookId) {
  const roster = { encounters: [], rules: {} };
  const loadRoster = createRosterLoader(bookId, 'CATALOG', entries => {
    const rules = entries.find(entry => entry.support)?.support.rules;
    if (!rules) throw new Error('Incomplete Forest settings');
    Object.assign(roster.rules, rules);
    roster.encounters.splice(0, roster.encounters.length, ...entries.flatMap(entry => entry.variants).sort((a, b) => a.order - b.order).map(variant => variant.spec));
  });
  return { roster, loadRoster };
}

export const { roster, loadRoster } = createEditionRoster(definition.id);
export const ENCOUNTERS = roster.encounters;
export const FOREST_RULES = roster.rules;
