import {createRosterLoader} from "../../roster-data.js";
import {normalizeEncounter} from "../../engines/slang-melee/combat.js";

export const definition = Object.freeze({id: 4422, title: "Sin mirar atrás", family: "slang-melee",
  stateKey: "sim4422", i18nPrefix: "battlesim4422"});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 68 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error("Incomplete combat roster");
  encounters.splice(0, encounters.length, ...entries);
});
