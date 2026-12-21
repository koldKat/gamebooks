import {createRosterLoader} from "../../roster-data.js";
import {normalizeEncounter} from "../../engines/slang-melee/combat.js";

export const definition = Object.freeze({id: 4427, title: "Don't Look Back", family: "slang-melee",
  stateKey: "sim4427", i18nPrefix: "battlesim4427"});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 68 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error("Incomplete combat roster");
  encounters.splice(0, encounters.length, ...entries);
});
