import { prepareCustomDemonEncounter } from './opponents.js';
import { createRosterLoader } from '../../roster-data.js';

export let ANCIENT_EVIL_ROSTER = Object.freeze({});
export let ANCIENT_EVIL_ENCOUNTERS = Object.freeze([]);
export const ANCIENT_EVIL_RULES = {};

export function createAncientEvilCatalog(bookId, installOriginal) {
  let roster = Object.freeze({});
  let presets = Object.freeze([]);
  let rules;

  const loadRoster = createRosterLoader(bookId, 'BOOK_DATA', rows => {
    const encounters = rows.flatMap(row => row.encounters).sort((a, b) => a.index - b.index);
    rules = rows.find(row => row.support)?.support.rules;
    if (!rows.length || !encounters.length || !rules || new Set(rows.map(row => row.key)).size !== rows.length || new Set(encounters.map(row => row.index)).size !== encounters.length) throw new Error('Incomplete Ancient Evil catalog');
    roster = Object.freeze(Object.fromEntries(rows.map(row => [row.key, Object.freeze(row.enemy)])));
    presets = Object.freeze(encounters.map(({ spec }) => Object.freeze({ ...spec, enemies: Object.freeze(spec.enemies) })));
    installOriginal?.(roster, presets, rules);
  });
  return {
    loadRoster,
    get encounters() { return presets; },
    get roster() { return roster; },
    get rules() { return installOriginal ? ANCIENT_EVIL_RULES : rules; },
    prepareEncounter(section, player, options) {
      return prepareEncounter(roster, presets, installOriginal ? undefined : rules, section, player, options);
    },
  };
}

export const originalAncientEvilCatalog = createAncientEvilCatalog(537, (roster, presets, rules) => {
  ANCIENT_EVIL_ROSTER = roster;
  Object.assign(ANCIENT_EVIL_RULES, rules);
  ANCIENT_EVIL_ENCOUNTERS = presets;
});
export const { loadRoster, prepareEncounter: prepareAncientEvilEncounter } = originalAncientEvilCatalog;

function prepareEncounter(roster, presets, rules, section, player, options = {}) {
  const custom = prepareCustomDemonEncounter(section, player, options.opponents);
  if (custom) return { ...custom, ...(rules && { rules }) };
  const encounter = presets.find(e => e.section === String(section));
  if (!encounter) throw new Error('Unknown Ancient Evil encounter');
  const preparedPlayer = structuredClone(player);
  if (Object.hasOwn(encounter, 'playerWeapon')) preparedPlayer.weapon = encounter.rule === 'plank' ? options.playerWeapon : encounter.playerWeapon;
  if (encounter.rule === 'plank' && !Number.isFinite(preparedPlayer.weapon)) throw new Error("Supply the staff's unprinted weapon modifier");
  if (encounter.rule !== 'freya') delete preparedPlayer.freyaPoison;
  if (preparedPlayer.magicSection !== String(section)) preparedPlayer.magicArmour = 0;
  preparedPlayer.magicSection = String(section);
  const enemies = encounter.enemies.map(key => structuredClone(roster[key]));
  if (encounter.enemyArmour) enemies.forEach(e => { e.armour = encounter.enemyArmour; });
  if (encounter.rule === 'plank') enemies[0].weapon = options.staffWeapon;
  return { encounter: structuredClone(encounter), player: preparedPlayer, enemies, ...(rules && { rules }) };
}
