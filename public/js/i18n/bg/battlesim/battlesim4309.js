import serpentLabels from './battlesim680.js';

export default Object.fromEntries(Object.entries(serpentLabels)
  .map(([key, value]) => [key.replace('battlesim680.', 'battlesim4309.'), value]));
