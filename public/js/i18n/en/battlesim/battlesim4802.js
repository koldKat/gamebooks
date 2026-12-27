import original from './battlesim838.js';

const translated = Object.fromEntries(Object.entries(original).map(([key, text]) =>
  [key.replace('battlesim838.', 'battlesim4802.'), text]));

export default {
  ...translated,
  'battlesim4802.title': 'The Island of Illusions',
  'battlesim4802.note': 'Start with 2d6 +20 Vigour, 1d6 +3 Agility and 10 gold. Track time, items and non-combat damage manually.',
  'battlesim4802.life': 'Vigour',
  'battlesim4802.mode.dogs': 'Pack of hounds',
  'battlesim4802.hp': 'Vigour',
  'battlesim4802.remainingNote': 'Enter the surviving pirate’s remaining Vigour from the previous fight. Starting against both pirates carries it over automatically.',
  'battlesim4802.magicSail': 'Magical Sail (+1 in the whirlpool)',
  'battlesim4802.invalid': 'Check the values, target and opponent Vigour. Zero Vigour or Agility prevents a new fight.',
  'battlesim4802.totals': 'Your Vigour: {life} · {enemies}',
  'battlesim4802.note.duel': 'Roll 2d6: a hit costs the selected opponent 3 Vigour; otherwise you lose 3. There is no extra counterattack.',
  'battlesim4802.note.pirates': '2–3: lose 6; 4–7: lose 3; 8–12: selected pirate loses 3. After the first kill, the survivor keeps their remaining Vigour and uses section 38’s table: hit on 6–12.',
  'battlesim4802.note.octopus': 'A hit costs the octopus 3 Vigour. A miss costs you an extra die ×3; that die is used only when taking damage.',
  'battlesim4802.note.dogs': '2: lose 9; 3: lose 6; 4–6: lose 3; 7–12: selected hound loses 3. Kill three hounds with 5 Vigour each; the rest flee.',
  'battlesim4802.agilityResult': 'Agility: {dice} = {sum}, against {agility} – {result}. Follow the result in the text.',
  'battlesim4802.event.survivor': 'One pirate remains with {hp} Vigour. Continue using section 38’s table.',
  'battlesim4802.event.loss': 'Your Vigour reaches zero. The adventure ends.',
};
