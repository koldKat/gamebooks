import original from './battlesim810.js';

const translated = Object.fromEntries(Object.entries(original).map(([key, text]) =>
  [key.replace('battlesim810.', 'battlesim4782.'), text]));

export default {
  ...translated,
  'battlesim4782.title': "The Way of the Quail (Preview) · Battle Simulator",
  'battlesim4782.encounter.2': "Pirate (2)",
  'battlesim4782.encounter.3': "Sea Kappa (3)",
  'battlesim4782.encounter.5': "Barbarian (5)",
  'battlesim4782.encounter.8': "Carrion Beetle (8)",
};
