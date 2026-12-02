import { createRosterLoader } from '../../roster-data.js';

export function createSonicRoster(definition) {
  let roster = [], defaults;
  const getRoster = () => roster;
  const getPlayerDefaults = () => defaults;
  const loadRoster = createRosterLoader(definition.id, 'CATALOG', entries => {
    const player = entries.find(entry => entry.playerDefaults)?.playerDefaults;
    if (entries.length !== 60 || new Set(entries.map(entry => entry.section)).size !== 60
        || !player?.abilities || !player?.abilityNames || !player?.customEnemyDefaults
        || entries.some(entry => !entry.enemies?.length || !entry.ability || !entry.enemyCounterThreshold)) throw new Error('Incomplete Sonic roster');
    roster = entries; defaults = player;
  });
  return { getRoster, getPlayerDefaults, loadRoster };
}
