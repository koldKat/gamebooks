import {createDragonRoadState} from '../../engines/dragon-road/state.js';
import {definition} from './definition.js';

export const createState = getContext => createDragonRoadState(getContext, definition);
