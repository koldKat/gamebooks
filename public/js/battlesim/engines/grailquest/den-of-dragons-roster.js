import { createRosterLoader } from '../../roster-data.js';

export let DEN_ENCOUNTERS = Object.freeze([]);
export let DEN_DREAM_FIGHTS = Object.freeze([]);
export const DEN_RULES = {};
function denRoster(bookId, accept) {
  return createRosterLoader(bookId, 'CATALOG', rows => {
    const rules = rows.find(row => row.spec.bookRules)?.spec.bookRules;
    const catalogs = ['DEN_ENCOUNTERS', 'DEN_DREAM_FIGHTS'].map(name => rows.filter(row => row.catalog === name).map(row => {
      const { bookRules, ...spec } = row.spec;
      return spec;
    }));
    if (catalogs.some(rows => !rows.length)) throw new Error('Incomplete encounter catalogs');
    if (!rules) throw new Error('Missing encounter settings');
    accept({ story: Object.freeze(catalogs[0]), dream: Object.freeze(catalogs[1]), rules });
  });
}

export const loadRoster = denRoster(527, ({ story, dream, rules }) => {
  DEN_ENCOUNTERS = story;
  DEN_DREAM_FIGHTS = dream;
  Object.assign(DEN_RULES, rules);
});
export const getEnglishDenRoster = () => ({ story: DEN_ENCOUNTERS, dream: DEN_DREAM_FIGHTS, rules: DEN_RULES });

export function createDenRoster(bookId) {
  let catalog;
  return {
    loadRoster: denRoster(bookId, loaded => { catalog = loaded; }),
    getRoster: () => catalog,
  };
}

export const fields = ['life', 'maxLife', 'hit', 'bonus', 'armour', 'magicArmour', 'pendingWallop', 'permanent', 'experience', 'bolts', 'fireballs', 'lollipop', 'globs'];

export const flags = ['magicalWeapon', 'poisonProtected', 'invisible', 'dragonEJ', 'snuff', 'healingScroll', 'deathScroll', 'hypnosisScroll', 'antidoteScroll', 'disease'];

export const items = ['globs', 'snuff', 'healingScroll', 'deathScroll', 'hypnosisScroll', 'antidoteScroll'];

export const spells = ['panic', 'pow', 'pill', 'pad', 'pip', 'pin', 'repeat', 'invisibility', 'firefinger', 'fireball'];
