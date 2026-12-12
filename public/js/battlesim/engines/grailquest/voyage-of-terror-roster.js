import { createRosterLoader } from '../../roster-data.js';

export function createVoyageRoster(bookId, onLoaded = () => {}) {
  const catalog = {
    VOYAGE_ENCOUNTERS: Object.freeze([]),
    VOYAGE_DREAMS: Object.freeze([]),
    VOYAGE_NAVIGATION: Object.freeze([]),
    VOYAGE_ARGONAUTS: Object.freeze([]),
    VOYAGE_SUPPORT: Object.freeze({}),
    VOYAGE_RULES: {},
  };
  const loadRoster = createRosterLoader(bookId, 'CATALOG', rows => {
    const groups = ['VOYAGE_ENCOUNTERS', 'VOYAGE_DREAMS', 'VOYAGE_NAVIGATION']
      .map(name => rows.filter(row => row.catalog === name).map(row => row.spec));
    const support = rows.find(row => row.support)?.support;
    if (groups.some(group => !group.length) || !support?.argonauts?.length || !support.dragonTooth || !support.gnurlbash || !support.rules) {
      throw new Error('Incomplete encounter catalogs');
    }
    const { rules, ...profiles } = support;
    [catalog.VOYAGE_ENCOUNTERS, catalog.VOYAGE_DREAMS, catalog.VOYAGE_NAVIGATION] = groups.map(group => Object.freeze(group));
    catalog.VOYAGE_ARGONAUTS = Object.freeze(support.argonauts);
    catalog.VOYAGE_SUPPORT = Object.freeze(profiles);
    Object.assign(catalog.VOYAGE_RULES, rules);
    onLoaded(catalog);
  });
  return { catalog, loadRoster };
}

export let VOYAGE_ENCOUNTERS = Object.freeze([]);
export let VOYAGE_DREAMS = Object.freeze([]);
export let VOYAGE_NAVIGATION = Object.freeze([]);
export let VOYAGE_ARGONAUTS = Object.freeze([]);
export let VOYAGE_SUPPORT = Object.freeze({});

const source = createVoyageRoster(529, catalog => {
  ({ VOYAGE_ENCOUNTERS, VOYAGE_DREAMS, VOYAGE_NAVIGATION, VOYAGE_ARGONAUTS, VOYAGE_SUPPORT } = catalog);
});

export const { catalog, loadRoster } = source;
export const { VOYAGE_RULES } = catalog;
