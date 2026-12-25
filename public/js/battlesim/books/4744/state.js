import {createMagicState} from '../../engines/true-magic/state.js';
import {definition} from './definition.js';

export const createState = getContext => createMagicState(getContext, definition);
