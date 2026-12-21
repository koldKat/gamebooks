import {createRosterLoader} from "../../roster-data.js";
import {normalizeEncounter} from "../../engines/slang-melee/combat.js";

export const definition = Object.freeze({id: 4428, title: "Assassin", family: "slang-melee",
  stateKey: "sim4428", i18nPrefix: "battlesim4428", checkOnly: true, checkItems: Object.freeze(["knife", "rope", "lockpick"])});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 69 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error("Incomplete combat roster");
  encounters.splice(0, encounters.length, ...entries);
});
