import { createTigerRoster } from '../../engines/tiger-eye/roster.js';

// Book identity and declarative defaults; no DOM or saved-state access.
export const definition = Object.freeze({
  "id": 869,
  "title": "Тигрово око",
  "family": "tiger-eye",
  "stateKey": "sim869",
  "i18nPrefix": "battlesim869"
});

export const {
  RIVALS, SPECIAL2, RIVAL_RULES, RIVAL_LABELS, COMMON_RULES, loadRoster, tigerOptions, tigerResolve,
} = createTigerRoster(definition.id);
