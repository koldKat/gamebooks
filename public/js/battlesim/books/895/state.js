import { definition } from './definition.js';
import { createState as createEditionState } from '../../engines/mountain-of-death/state.js';

export const createState = getContext => createEditionState(getContext, definition);
