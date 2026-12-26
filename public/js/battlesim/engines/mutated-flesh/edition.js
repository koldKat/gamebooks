import { loadRosterDataset } from '../../roster-data.js';

export function createEdition(id, weapons, enemies) {
  const WEAPONS = [
    { id: 'crowbar',  bonus: 2,  stat: 'physique', ammoMax: null },
    { id: 'axe',      bonus: 4,  stat: 'physique', ammoMax: null },
    { id: 'chainsaw', bonus: 16, stat: 'physique', ammoMax: null },
    { id: 'pistol',   bonus: 4,  stat: 'shooting', ammoMax: 2 },
    { id: 'shotgun',  bonus: 14, stat: 'shooting', ammoMax: 5 },
  ].map(weapon => ({ ...weapon, name: weapons[weapon.id] }));

  const ROSTER = [];
  const FLESH_RULES = {};
  // Preserve saved encounter IDs during the legacy API transition. All numeric
  // enemy stats and encounter settings come from the database.
  const legacyIds = new Map(Object.entries(enemies).map(([key, name]) => [name, key]));
  let loading;
  function loadRoster(fetcher) {
    if (ROSTER.length) return Promise.resolve();
    if (!loading) loading = loadRosterDataset(id, 'ROSTER', fetcher, row => {
      const id = legacyIds.get(row.name);
      if (!id) return null;
      if (!Number.isFinite(row.attack) || row.attack < 0 || !Number.isFinite(row.hp) || row.hp < 1) throw new TypeError('Invalid enemy stats');
      return { id, name: row.name, dmg: row.attack, life: row.hp };
    }).then(rows => {
      const order = [...legacyIds.values()];
      if (order.some(id => !rows.some(row => row.id === id))) throw new Error('Incomplete book roster');
      const rules = rows.find(row => row.support)?.support.rules;
      if (!rules) throw new Error('Incomplete Mutated Flesh settings');
      const profiles = rows.map(({support,...profile}) => profile);
      profiles.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
      Object.assign(FLESH_RULES, rules);
      ROSTER.splice(0, ROSTER.length, ...profiles);
    }).finally(() => { loading = null; });
    return loading;
  }
  return { WEAPONS, ROSTER, FLESH_RULES, loadRoster };
}
