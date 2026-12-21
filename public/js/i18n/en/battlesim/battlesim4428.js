import shared from "./battlesim4427.js";

const labels = Object.fromEntries(Object.entries(shared).map(([key, value]) => [key.split(".").slice(1).join("."), value]));
Object.assign(labels, {
  title: "Assassin",
  rules: "Resolve Vlada’s combat checks. Roll two dice, subtract the second from the first and apply the indicated modifiers. You may spend an action point to add +2. Wounds accumulate up to 6.",
  attractive: "Beautiful", rawResult: "Unmodified roll (determines the destination)",
  player: "Vlada", "grip.player": "Vlada has grappled the opponent", "grip.enemy": "The opponent has grappled Vlada"
});
export default Object.fromEntries(Object.entries(labels).map(([key, value]) => [`battlesim4428.${key}`, value]));
