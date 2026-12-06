import { createRosterLoader } from '../../roster-data.js';

export const SUPER_POWERS = [
  ['strength',   'battlesim213.power.strength'],
  ['psi',        'battlesim213.power.psi'],
  ['ets',        'battlesim213.power.ets'],
  ['energyblast','battlesim213.power.energyblast'],
];

export const HERO_POINT_PENALTY = 1;

export const SUPER_POWER_STAMINA_COST = 2;

export function createFearConfig(bookId) {
  const FEAR_RULES = {};
  const loadRoster = createRosterLoader(bookId, 'FEAR_RULES', entries => {
    const ceiling = entries[0]?.surrenderStaminaMax;
    if (entries.length !== 1 || !Number.isSafeInteger(ceiling) || ceiling < 0) {
      throw new Error('Incomplete Appointment with F.E.A.R. settings');
    }
    Object.assign(FEAR_RULES, entries[0]);
  });
  return { FEAR_RULES, loadRoster };
}
