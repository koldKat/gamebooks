import beetle from './battlesim644.js';

const shared = Object.fromEntries(Object.entries(beetle)
  .map(([key,value]) => [key.replace('battlesim644.', ''), value])
  .filter(([key]) => !['stone','opponent.wingrugur','opponent.butchersword','context.yard','context.market','context.guard'].includes(key)));
const labels = {...shared, ...{
  "title": "Battle Simulator - The House of the Lizard",
  "note": "Each fighter starts with 10 Endurance. The opponent keeps one score and you add a new random number each round. Rottensword has exactly 80 points. In episode 18 sword and mail together add 15. In episodes 37 and 83 carry your remaining Endurance between opponents.",
  "sword": "Grinlong sword",
  "mail": "Mail shirt",
  "dagger": "Dagger",
  "scimitar": "Scimitar",
  "coin": "Gold coin",
  "walnut": "Walnut",
  "tassel": "Tassel",
  "blood": "Blood of the Great Serpent",
  "deadMan": "Codeword Dead Man",
  "success": "Codeword Success",
  "opponent.rottensword": "Rottensword",
  "nextOpponent": "Next opponent",
  "nextReady": "Opponent defeated. Continue against the next with your remaining Endurance.",
  "nextStarted": "Opponent {n} of {total}: your points {player}; opponent points {opponent} (random number {number})."
} };
export default Object.fromEntries(Object.entries(labels).map(([key,value]) => ['battlesim4653.' + key,value]));
