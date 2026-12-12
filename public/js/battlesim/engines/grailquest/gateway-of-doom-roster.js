import { createRosterLoader } from '../../roster-data.js';

export let GATEWAY_ENCOUNTERS = Object.freeze([]);
export let GATEWAY_WANDERING = Object.freeze([]);
export let GATEWAY_DREAMS = Object.freeze([]);
export const GATEWAY_RULES = {};
function gatewayRoster(bookId, accept) {
  return createRosterLoader(bookId, 'CATALOG', rows => {
    const rules = rows.find(row => row.spec.bookRules)?.spec.bookRules;
    const catalogs = ['GATEWAY_ENCOUNTERS', 'GATEWAY_WANDERING', 'GATEWAY_DREAMS'].map(name => rows.filter(row => row.catalog === name).map(row => {
      const { bookRules, ...spec } = row.spec;
      return spec;
    }));
    if (catalogs.some(rows => !rows.length)) throw new Error('Incomplete encounter catalogs');
    if (!rules) throw new Error('Missing encounter settings');
    accept({
      encounters: Object.freeze(catalogs[0]),
      wandering: Object.freeze(catalogs[1]),
      dreams: Object.freeze(catalogs[2]),
      rules,
    });
  });
}

export const loadRoster = gatewayRoster(528, ({ encounters, wandering, dreams, rules }) => {
  Object.assign(GATEWAY_RULES, rules);
  GATEWAY_ENCOUNTERS = encounters;
  GATEWAY_WANDERING = wandering;
  GATEWAY_DREAMS = dreams;
});

export const getEnglishGatewayRoster = () => ({
  encounters: GATEWAY_ENCOUNTERS,
  wandering: GATEWAY_WANDERING,
  dreams: GATEWAY_DREAMS,
  rules: GATEWAY_RULES,
});

export function createGatewayRoster(bookId) {
  let catalog;
  return {
    loadRoster: gatewayRoster(bookId, loaded => { catalog = loaded; }),
    getRoster: () => catalog,
  };
}
