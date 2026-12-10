import { createWarOfWizardsRoster } from '../../engines/grey-star/war-of-wizards-roster.js';

export const definition = Object.freeze({id: 284, title: 'War of the Wizards', family: 'lone-wolf',
  stateKey: 'sim284', i18nPrefix: 'battlesim284', dateLocale: 'en-US',
  requireBookContext: true, roundWillpowerChoice: true, lockCombatSetup: true,
  itemModifiers: Object.freeze([]), daggerBonus: 0, invulnerabilityOption: true,
  initialWillpower: 50, initialEndurance: 30, potionHeal: 6, refillablePotions: true});

export const { loadRoster, getRules } = createWarOfWizardsRoster(definition.id);
