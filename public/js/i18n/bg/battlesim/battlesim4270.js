import controls from './battlesim4268.js';

export default Object.fromEntries(Object.entries(controls).map(([key, value]) => [
  key.replace('battlesim4268.', 'battlesim4270.'),
  key === 'battlesim4268.title' ? 'Замъкът на изгубените души' : value,
]));
