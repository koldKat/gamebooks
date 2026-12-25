import { createRosterLoader } from '../../roster-data.js';

// LIFE and combat mastery have no reliable starting formula in this source.
export const CHARACTER_FIELDS = Object.freeze([
  'attack', 'defence', 'shooting', 'life', 'mastery', 'speed',
  'magicStrength', 'magicEnergy', 'magicResistance',
]);

export function createDragonRoadRoster(id) {
  const values = {};
  const loadRoster = createRosterLoader(id, 'CATALOG', entries => {
    values.WARRIORS = Object.freeze(entries.filter(entry => entry.kind === 'warrior').map(entry => entry.profile));
    values.NECROMOR = Object.freeze(entries.find(entry => entry.kind === 'necromor').profile);
    const dragon = entries.find(entry => entry.kind === 'dragon').profile;
    dragon.attacks = Object.freeze(dragon.attacks.map(attack => Object.freeze(attack)));
    values.IRON_DRAGON = Object.freeze(dragon);
  });
  return {values, loadRoster};
}
