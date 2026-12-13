import { prepareCustomDemonEncounter } from './opponents.js';
import { createDemondoomRoster, demondoomEnemy, installDemondoomRoster, DEMONDOOM_RULES } from './demondoom-roster.js';

import { createRosterLoader } from '../../roster-data.js';

export let DEMONDOOM_ENCOUNTERS = Object.freeze([]);

export function createDemondoomCatalog(bookId, installRoster = createDemondoomRoster) {
  let presets = Object.freeze([]);
  let roster = Object.freeze([]);
  const loadRoster = createRosterLoader(bookId, 'BOOK_DATA', rows => {
    const encounters = rows.flatMap(row => row.encounters).sort((a,b) => a.index-b.index);
    if (!rows.some(row => row.kind === 'fixed') || !encounters.length || new Set(encounters.map(row => row.index)).size !== encounters.length) throw new Error('Incomplete encounter catalog');
    presets = Object.freeze(encounters.map(({spec}) => Object.freeze({...spec,
      ...(spec.enemies ? {enemies: Object.freeze(spec.enemies)} : {}),
      ...(Array.isArray(spec.win) ? {win: Object.freeze(spec.win)} : {}),
      ...(Array.isArray(spec.defeat) ? {defeat: Object.freeze(spec.defeat)} : {}),
    })));
    roster = installRoster(rows, presets);
  });
  return {
    loadRoster,
    get encounters() { return presets; },
    get roster() { return roster; },
    prepareEncounter(section, player, options) {
      return prepareEncounter(presets, roster, section, player, options);
    },
  };
}

export const originalDemondoomCatalog = createDemondoomCatalog(536, (rows, presets) => {
  const roster = installDemondoomRoster(rows);
  DEMONDOOM_ENCOUNTERS = presets;
  return roster;
});
export const { loadRoster, prepareEncounter: prepareDemondoomEncounter } = originalDemondoomCatalog;

function prepareEncounter(presets, roster, section, player, options = {}) {
  const custom = prepareCustomDemonEncounter(section, player, options.opponents);
  if (custom) return custom;
  const original = presets.find(encounter => encounter.section === Number(section));
  if (!original) throw new Error('Unknown Demondoom encounter');
  const encounter = structuredClone(original);
  let count = encounter.count ?? 1;
  if (encounter.rolledCount) {
    count = options.spawnCount;
    if (!Number.isInteger(count) || count < DEMONDOOM_RULES.spawnMin || count > DEMONDOOM_RULES.spawnMax) throw new Error('Roll two dice for the number of Spawn');
  }
  const names = encounter.enemies ?? Array.from({length:count}, () => encounter.enemy);
  const enemies = names.map(name => demondoomEnemy(name, {
    weapon: encounter.weapon, armour: encounter.armour ?? 0, shield: !!encounter.shield,
    manualWeapon: encounter.weapon === undefined && !['regent','regina','cupric'].includes(encounter.rule),
  }, roster));
  const character = structuredClone(player);
  if (encounter.playerWeapon !== undefined) character.weapon = encounter.playerWeapon;
  if (encounter.mode === 'doom') character.weapon = 'doombringer';
  if (encounter.mode === 'other-weapon' && character.weapon === 'doombringer') throw new Error('Select the ordinary weapon used for this route');
  if (encounter.mode === 'magic-or-unarmed') character.weapon = 'unarmed';
  if (encounter.halvePlayerStrength) character.strength /= 2;
  if (encounter.speedPenalty) character.speed = Math.max(0, character.speed - encounter.speedPenalty);
  return {encounter,player:character,enemies,options:structuredClone(options)};
}
