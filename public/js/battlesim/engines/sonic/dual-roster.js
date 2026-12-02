import { createRosterLoader } from '../../roster-data.js';

export function createDualSonicRoster(definition) {
  let roster = [], defaults;
  const getRoster = () => roster;
  const getPlayerDefaults = () => defaults;
  const loadRoster = createRosterLoader(definition.id, 'CATALOG', entries => {
    const player = entries.find(entry => entry.playerDefaults)?.playerDefaults;
    if (entries.length !== 21 || new Set(entries.map(entry => entry.section)).size !== 21
        || Object.keys(player?.heroes ?? {}).length !== 2 || !player?.abilityNames
        || entries.some(entry => !entry.enemies?.length || !entry.rules)) throw new Error('Incomplete dual-hero roster');
    roster = entries; defaults = player;
  });
  return { getRoster, getPlayerDefaults, loadRoster };
}
