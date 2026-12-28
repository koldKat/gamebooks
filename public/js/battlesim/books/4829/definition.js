import { createTigerRoster } from '../../engines/tiger-eye/roster.js';

// Book identity and declarative defaults; no DOM or saved-state access.
export const definition = Object.freeze({
  "id": 4829,
  "title": "Tiger’s Eye",
  "family": "tiger-eye",
  "stateKey": "sim4829",
  "i18nPrefix": "battlesim4829"
});

export const {
  RIVALS, SPECIAL2, RIVAL_RULES, RIVAL_LABELS, COMMON_RULES, loadRoster, tigerOptions, tigerResolve,
} = createTigerRoster(definition.id);
