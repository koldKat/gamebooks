import { createRosterLoader } from '../../roster-data.js';

export function defineArmedArena(id, title, language) {
  const definition = Object.freeze({ id, title, language, family: 'arena-armed', stateKey: 'sim' + id });
  let roster;
  const loadRoster = createRosterLoader(id, 'ARENA_ARMED', entries => {
    const weapons = entries.find(row => Array.isArray(row.weapons))?.weapons;
    if (!weapons?.length) throw new TypeError('Arena weapons table is missing');
    const fighters = entries.filter(row => row.kind === 'fighter');
    const name = language === 'bg' ? 'nameBg' : 'nameEn';
    const opponents = fighters.map(({ weapons: catalogue, ...row }) => ({ ...row, name: row[name] }));
    const presets = entries.filter(row => row.kind === 'preset').map(row => {
      const fighter = opponents.find(entry => entry.id === row.fighter);
      if (!fighter) throw new TypeError('Arena preset without a fighter');
      return { ...fighter, ...row, name: row[name] + ' (§' + row.section + ')' };
    });
    roster = {
      weapons: weapons.map(row => ({ ...row, name: row[name] })),
      opponents: [...presets, ...opponents],
    };
  });
  return { definition, loadRoster, getRoster: () => roster };
}
