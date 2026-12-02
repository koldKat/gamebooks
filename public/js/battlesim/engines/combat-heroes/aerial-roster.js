import { createRosterLoader } from '../../roster-data.js';

const areas = ['front', 'side', 'rear'];
const firingCells = new Set(['M', '★', 1, 2, 3, 4]);

function validShip(ship) {
  return ship && typeof ship.title === 'string'
    && ship.startingValues?.skill === 16 && ship.startingValues?.endurance === 30
    && ship.firingGrid?.length === 19
    && ship.firingGrid.every(row => row?.length === 11 && row.every(cell => firingCells.has(cell)))
    && areas.every(area => Number.isSafeInteger(ship.boxes?.[area]) && ship.boxes[area] > 0
      && ship.criticalCharts?.[area]?.length === 9
      && ship.criticalCharts[area].every(row => typeof row?.name === 'string' && typeof row.effect === 'string'));
}

export function createAerialRoster(bookId, companionId) {
  let roster;
  const loadRoster = createRosterLoader(bookId, 'COMBAT_HEROES_AERIAL', entries => {
    const [entry] = entries;
    if (entries.length !== 1 || entry.ships?.length !== 2 || !entry.ships.every(validShip)
        || ![bookId, companionId].every(id => entry.ships.some(ship => ship.bookId === id))
        || typeof entry.encounter?.section !== 'string' || typeof entry.encounter?.name !== 'string') {
      throw new Error('Incomplete aerial duel roster');
    }
    roster = {
      player: entry.ships.find(ship => ship.bookId === bookId),
      opponent: entry.ships.find(ship => ship.bookId === companionId),
      encounter: entry.encounter,
    };
  });
  return { loadRoster, getRoster: () => roster };
}
