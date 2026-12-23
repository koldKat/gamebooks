import source from './battlesim706.js';

const positions = Object.fromEntries([..."АБВГДЕЖЗИЙКЛ"].map((letter, index) => [letter, 'ABCDEFGHIJKL'[index]]));
export default Object.fromEntries(Object.entries(source).map(([key, value]) => {
  const translatedKey = key.replace('battlesim706.', 'battlesim4698.').replace(/position\.(.)$/, (_, letter) => 'position.' + positions[letter]);
  return [translatedKey, value];
}));
