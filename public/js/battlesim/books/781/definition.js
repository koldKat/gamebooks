import { createEdition } from '../../engines/mutated-flesh/edition.js';

export const definition = Object.freeze({
  "id": 781,
  "title": "Мутирала плът",
  "family": "mutated-flesh",
  "stateKey": "sim781",
  "i18nPrefix": "battlesim781",
  "language": "bg"
});

export const { WEAPONS, ROSTER, FLESH_RULES, loadRoster } = createEdition(definition.id, {
  "crowbar": "Кози крак",
  "axe": "Брадва",
  "chainsaw": "Моторна резачка",
  "pistol": "Пистолет",
  "shotgun": "Пушка помпа"
}, {
  "doberman": "Мутирал доберман",
  "stoev": "Д-р Стоев",
  "stoev-punched": "Д-р Стоев (след юмручен удар)",
  "lenova": "Д-р Ленова",
  "nurse": "Медицинска сестра-мутант",
  "vendor": "Продавач-мутант"
});
