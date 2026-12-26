import { createState as createKungFuState } from '../../engines/kung-fu/state.js';
import { definition } from './definition.js';

export const createState = getContext => createKungFuState(getContext, definition.stateKey);
