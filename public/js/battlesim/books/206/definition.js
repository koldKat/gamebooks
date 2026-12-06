import { createHouseOfHellRoster } from '../../engines/house-of-hell/roster.js';

export const definition = Object.freeze({
  id: 206, title: 'House of Hell', family: 'fighting-fantasy',
  stateKey: 'sim206', i18nPrefix: 'battlesim206',
});

export let KRIS_KNIFE_RULES = [];
export let FIRESPRITE_LUCKY_DMG;
export let FIRESPRITE_UNLUCKY_DMG;
export let FIRESPRITE_BASELINE_DMG;
export let GHOUL_PARALYSIS_THRESHOLD;

export const { loadRoster, readRoster } = createHouseOfHellRoster(definition.id, roster => {
  ({
    KRIS_KNIFE_RULES, FIRESPRITE_LUCKY_DMG, FIRESPRITE_UNLUCKY_DMG,
    FIRESPRITE_BASELINE_DMG, GHOUL_PARALYSIS_THRESHOLD,
  } = roster);
});
