import { createRosterLoader } from '../../roster-data.js';

export const RULES_REVISION = 1;
export const CHARACTER_FIELDS = ['strength', 'life', 'faith', 'wisdom', 'charm', 'justice', 'debate'];

export function createSamsonRoster(id, apply) {
  return createRosterLoader(id, 'ENCOUNTERS', entries => {
    const routes = new Set(entries.filter(entry => !entry.lossLimit).map(entry => entry.lose));
    if (routes.size !== 1 || !Number.isSafeInteger([...routes][0])) throw new Error('Ambiguous Samson death destination');
    apply(entries, [...routes][0]);
  });
}
