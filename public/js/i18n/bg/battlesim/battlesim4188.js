import { messages } from './lost-in-the-city.js';

export default Object.fromEntries(Object.entries(messages).map(([key, value]) => ['battlesim4188.' + key, value]));
