import { createSheHulkRosterLoader, customRules as originalRules } from '../602/definition.js';

export const definition = Object.freeze({
  id: 4003,
  title: 'Ши-Хълк в Света на убийствата',
  family: 'marvel-multiverse-missions',
  stateKey: 'sim4003',
  i18nPrefix: 'battlesim4003',
});

export const customRules = {
  ...originalRules,
  consumables: {
    crystal: {
      ...originalRules.consumables.crystal,
      note: 'Кристалният додекаедър се разбива. Бонусът от 1 точка е премахнат и от трите показателя. Зачеркни предмета от инвентара си.',
    },
    pepperSpray: {
      ...originalRules.consumables.pepperSpray,
      note: 'Незаконният лютив спрей е изразходван. Зачеркни го от инвентара си.',
    },
  },
};

export const encounters = [];
export const loadRoster = createSheHulkRosterLoader(definition.id, encounters);
