import { createFearConfig } from '../../engines/appointment-with-fear/config.js';

export const definition = Object.freeze({
  "id": 213,
  "title": "Appointment with F.E.A.R.",
  "family": "fighting-fantasy",
  "stateKey": "sim213",
  "i18nPrefix": "battlesim213"
});

export { SUPER_POWERS, HERO_POINT_PENALTY, SUPER_POWER_STAMINA_COST } from '../../engines/appointment-with-fear/config.js';
export const { FEAR_RULES, loadRoster } = createFearConfig(definition.id);
