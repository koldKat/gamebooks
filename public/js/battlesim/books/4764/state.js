import { definition } from './definition.js';
import { createStore } from '../../engines/samson/state.js';

export const createState = getContext => createStore(definition, getContext);
