import { createRosterLoader } from '../../roster-data.js';

export function createWonderlandRoster(bookId) {
  const rules = {};
  let encounters = [];
  const loadRoster = createRosterLoader(bookId, 'ENCOUNTERS', rows => {
    const settings = rows.find(row => row.support)?.support.rules;
    if (!settings) throw new Error('Missing Wonderland encounter settings');
    Object.assign(rules, settings);
    encounters = rows.map(({ support, ...spec }) => spec);
  });
  return { rules, get encounters() { return encounters; }, loadRoster };
}

export const wonderlandRoster = createWonderlandRoster(636);
export let WONDERLAND_ENCOUNTERS = wonderlandRoster.encounters;
export const WONDERLAND_RULES = wonderlandRoster.rules;
export const isWonderlandTeapot = section => section === WONDERLAND_RULES.teapotSection;
export async function loadRoster(fetcher) {
  await wonderlandRoster.loadRoster(fetcher);
  WONDERLAND_ENCOUNTERS = wonderlandRoster.encounters;
}
