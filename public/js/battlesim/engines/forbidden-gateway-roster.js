import { createRosterLoader } from '../roster-data.js';

const EMPTY_ROSTER = Object.freeze([]);

export function createShadowsCatalog(bookId, onLoad) {
  const catalog = { encounters: EMPTY_ROSTER, checks: EMPTY_ROSTER, rules: {} };
  catalog.loadRoster = createRosterLoader(bookId, 'ENCOUNTERS', rows => {
    const support = rows.find(row => row.support)?.support;
    if (!support?.checks?.length || !support.rules) throw new Error('Missing Shadows encounter settings');
    catalog.encounters = Object.freeze(rows.map(({support, ...spec}) => Object.freeze({
      ...spec, enemies: Object.freeze(spec.enemies.map(Object.freeze)),
    })));
    catalog.checks = Object.freeze(support.checks.map(Object.freeze));
    Object.assign(catalog.rules, support.rules);
    onLoad?.(catalog);
  });
  return catalog;
}

export let SHADOWS_ENCOUNTERS = EMPTY_ROSTER;
export let SHADOWS_CHECKS = EMPTY_ROSTER;
export const shadowsCatalog = createShadowsCatalog(539, ({encounters, checks}) => {
  SHADOWS_ENCOUNTERS = encounters;
  SHADOWS_CHECKS = checks;
});
export const { loadRoster, rules: SHADOWS_RULES } = shadowsCatalog;
