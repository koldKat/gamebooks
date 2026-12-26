import { createEdition } from '../../engines/mutated-flesh/edition.js';

export const definition = Object.freeze({
  "id": 4762,
  "title": "Mutated Flesh",
  "family": "mutated-flesh",
  "stateKey": "sim4762",
  "i18nPrefix": "battlesim4762",
  "language": "en"
});

export const { WEAPONS, ROSTER, FLESH_RULES, loadRoster } = createEdition(definition.id, {
  "crowbar": "crowbar",
  "axe": "axe",
  "chainsaw": "chainsaw",
  "pistol": "pistol",
  "shotgun": "pump-action shotgun"
}, {
  "doberman": "Mutant Dobermann",
  "stoev": "Dr Stoev",
  "stoev-punched": "Dr Stoev (after the punch)",
  "lenova": "Dr Lenova",
  "nurse": "Mutant nurse",
  "vendor": "Mutant shop assistant"
});
