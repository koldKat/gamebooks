import { createRosterLoader } from '../../roster-data.js';

export let UROWEN_SOURCE;
export const UROWEN_RULES = {};
export function createUrowenRoster(bookId, onLoad) {
  let source;
  const loadRoster = createRosterLoader(bookId, 'CATALOG', rows => {
    const encounters = rows.filter(row => row.catalog === 'encounters').map(row => row.spec);
    const animals = rows.filter(row => row.catalog === 'animals').map(row => row.spec);
    const rules = rows.find(row => row.support)?.support.rules;
    if (encounters.length !== 82 || animals.length !== 4 || !rules) throw new Error('Incomplete Urowen catalog');
    if (!Object.keys(UROWEN_RULES).length) Object.assign(UROWEN_RULES, rules);
    source = {bookId, encounters, animals};
    onLoad?.(source);
  });
  return {loadRoster, getSource: () => source};
}

export const {loadRoster} = createUrowenRoster(550, source => {
  UROWEN_SOURCE = source;
});
