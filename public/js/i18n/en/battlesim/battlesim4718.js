import standard from './battlesim728.js';

const labels = Object.fromEntries(Object.entries(standard).map(
  ([key, value]) => [key.replace('battlesim728.', 'battlesim4718.'), value],
));
export default {
  ...labels,
  'battlesim4718.title': 'The Golden Galleon vs the Jolly Roger',
  'battlesim4718.ammo': 'Ammunition points',
  'battlesim4718.weapons': 'Muskets and cutlasses',
  'battlesim4718.manoeuvre': 'Handling',
  'battlesim4718.note': 'Enter the ship’s current ratings, surviving soldiers and ammunition. Pick a firing position from the diagram. Apply repairs and cargo changes in the reader.',
  'battlesim4718.seaWolves': 'Old salts among the crew',
  'battlesim4718.arcNote': 'Choose your firing arc from the diagram, or manoeuvre without firing.',
  'battlesim4718.damageLine': 'Your ship loses {durability} durability and {movement} points each from speed and handling.',
  'battlesim4718.phase.98': 'The old salts take charge',
  'battlesim4718.pirateLine': '{target}: {durability} durability; range {distance}',
  'battlesim4718.fire': 'Fire salvo',
  'battlesim4718.volleyLine': '{arc} at Pirate {target}: {amount} damage, {cost} ammunition ({result}).',
};
