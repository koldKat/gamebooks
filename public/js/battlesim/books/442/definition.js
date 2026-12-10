import { definition as sourceEdition } from '../284/definition.js';
import { createWarOfWizardsRoster } from '../../engines/grey-star/war-of-wizards-roster.js';

export const definition = Object.freeze({ ...sourceEdition, id: 442, title: 'Войната на маговете',
  stateKey: 'sim442', i18nPrefix: 'battlesim442', dateLocale: 'bg-BG', shortSkillLabel: 'Умение', shortEnduranceLabel: 'Издр.' });

export const { loadRoster, getRules } = createWarOfWizardsRoster(definition.id);
