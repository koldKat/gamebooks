import shared from "./battlesim4425.js";

const labels = Object.fromEntries(Object.entries(shared).map(([key, value]) => [key.split(".").slice(1).join("."), value]));
Object.assign(labels, {
  title: "The Sky over Bangkok",
  rules: "Resolve Delgado’s combat checks. Subtract the second die from the first, then add the attribute, difficulty, difficulty level and modifiers. You may spend an action point to add +2. Follow the outcome specified by the episode.",
  athletics: "Athletics", stealth: "Stealth", knife: "Knife", rope: "Rope", lockpick: "Lock pick", shotgun: "Shotgun", submachineGun: "Submachine gun",
  impassive: "Impassive", elegant: "Elegant", applicable: "Applicable modifiers (+2 each)", modifiers: "Adjectives and equipment",
  customNote: "Select only the modifiers that apply to the check specified by the book.",
  positiveRequired: "In this episode, zero leads to failure.", reversedBranch: "This encounter reverses the check destinations in the original.",
  "status.win": "Victory / success", "status.loss": "Defeat / failure"
});
export default Object.fromEntries(Object.entries(labels).map(([key, value]) => [`battlesim4430.${key}`, value]));
