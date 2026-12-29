import {definition} from './definition.js';
import {createCardState} from '../../engines/code-cards/state.js';

export const createState = getContext => createCardState(definition, getContext);
