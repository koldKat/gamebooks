import original from './battlesim857.js';

const translated = Object.fromEntries(Object.entries(original).map(([key, text]) =>
  [key.replace('battlesim857.', 'battlesim4818.'), text]));

export default {
  ...translated,
  'battlesim4818.note': 'Follows the printed example: a successful attack deals the full Fighting Form total + weapon damage − armour; a counterattack uses the difference + weapon damage − armour. Unspecified ties require manual resolution. Track money and hidden arithmetic clues in your notes.',
  'battlesim4818.combat': 'Fighting Form: die modifier',
  'battlesim4818.armour': 'Protection',
  'battlesim4818.gold': 'Gold pieces',
  'battlesim4818.newCharacterConfirm': 'Replace the character with the printed starting values? Fighting Form history will be preserved.',
  'battlesim4818.tieNote': 'Fighting Form tie. The book does not specify the outcome. Enter the agreed damage, or confirm 0 and 0 for no damage.',
};
