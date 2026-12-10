import { apiFetch } from '../../run-context.js';
import { createRosterLoader } from '../../roster-data.js';
import { createBloodIslandPanel } from '../267/panel.js';
import { definition } from './definition.js';

let rules;
const loadRoster = createRosterLoader(definition.id, 'ENCOUNTER_RULES', entries => {
  rules = {
    ENCOUNTER_RULES: Object.fromEntries(entries.map(entry => [entry.enemy, entry])),
    CALDWELL_NAME_RULES: entries.filter(entry => entry.namePattern)
      .map(entry => new RegExp(entry.namePattern, entry.flags)),
    CALDWELL_RULE: entries.find(entry => entry.doublesDamage !== undefined),
  };
});

export const loadData = () => loadRoster(apiFetch);
export const { init, render, setVisible } = createBloodIslandPanel(definition, () => rules);
