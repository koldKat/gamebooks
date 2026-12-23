import original from './battlesim654.js';

export default Object.fromEntries(Object.entries(original).map(([key, value]) =>
  [key.replace('battlesim654.', 'battlesim4674.'), value.replaceAll('Lunar Orc', 'Moon Orc').replaceAll('Incitat', 'Incitatus').replaceAll('Eyrin', 'Eirin').replaceAll('Dark Elf Necrolith', 'Dark Elf Necrolyte').replaceAll('Ghost of Horror', 'Spectre of Terror')]));
