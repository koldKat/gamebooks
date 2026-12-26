import original from './battlesim809.js';

const translated = Object.fromEntries(Object.entries(original).map(([key, text]) =>
  [key.replace('battlesim809.', 'battlesim4781.'), text]));

export default {
  ...translated,
  'battlesim4781.title': "Dawn of the Darklords · Battle Simulator",
  'battlesim4781.encounter.44': "Old Thaddeus (44)",
  'battlesim4781.encounter.50': "Giaks (50)",
  'battlesim4781.encounter.64': "Helghast (64)",
  'battlesim4781.combatNote': "Old Thaddeus breaks your sword. The −4 penalty is automatic. You may evade him and the Giaks after three rounds. You need the Silver Warhammer to fight the Helghast and cannot evade it.",
};
