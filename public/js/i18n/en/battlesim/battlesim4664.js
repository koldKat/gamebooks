import original from './battlesim644.js';

export default Object.fromEntries(Object.entries(original).map(([key, value]) =>
  [key.replace('battlesim644.', 'battlesim4664.'), value.replaceAll('Wingrugur', 'Vingruger').replaceAll('Успех', 'SUCCESS').replaceAll('Камък', 'STONE').replaceAll('Scimitar', 'Yataghan')]));
