import { createRosterLoader } from '../../roster-data.js';

// Book identity and declarative defaults; no DOM or saved-state access.
export const definition = Object.freeze({
  "id": 240,
  "title": "Legend of the Shadow Warriors",
  "family": "fighting-fantasy",
  "stateKey": "sim240",
  "i18nPrefix": "battlesim240"
});

export const MAX_PROVISIONS = 10;

export const PROVISIONS_HEAL = 4;

export const WEAPONS = {
  unarmed: { normal: 2, lucky: 4, unlucky: 1, atkPenalty: 1 },
  sword: { normal: 2, lucky: 4, unlucky: 1, atkPenalty: 0 },
  mace:  { normal: 3, lucky: 4, unlucky: 0, atkPenalty: 0 },
  axe:   { normal: 4, lucky: 6, unlucky: 2, atkPenalty: 1 },
};

export const ARMOURS = {
  none:      { normal: 0, lucky: 0, unlucky: 0, hitsMax: 0, absorbAll: false },
  leather:   { normal: 1, lucky: 0, unlucky: 4, hitsMax: 5,  absorbAll: false },
  chainmail: { normal: 1, lucky: 0, unlucky: 2, hitsMax: 10, absorbAll: false },
  plate:     { normal: 0, lucky: 0, unlucky: 0, hitsMax: 5,  absorbAll: true  },
};

export const SIDE_WOUND_DMG = 2;

export const DISARM_MARGIN = 3;

export const MAX_SIDE_ENEMIES = 8;

export function createShadowRulesLoader(bookId, rules) {
  return createRosterLoader(bookId, 'SHADOW_RULES', entries => {
    const { skullWinFace } = entries[0] ?? {};
    if (entries.length !== 1 || !Number.isSafeInteger(skullWinFace) || skullWinFace < 1 || skullWinFace > 6) {
      throw new Error('Incomplete Behemoth skull settings');
    }
    Object.assign(rules, entries[0]);
  });
}

export const SHADOW_RULES = {};
export const loadRoster = createShadowRulesLoader(definition.id, SHADOW_RULES);
