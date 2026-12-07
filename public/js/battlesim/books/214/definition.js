import { createRebelPlanetConfig } from '../../engines/rebel-planet/config.js';

// Book identity and declarative defaults; no DOM or saved-state access.
export const definition = Object.freeze({
  "id": 214,
  "title": "Rebel Planet",
  "family": "fighting-fantasy",
  "stateKey": "sim214",
  "i18nPrefix": "battlesim214"
});

export const config = createRebelPlanetConfig(definition.id);
export const { REBEL_RULES, loadRoster } = config;
