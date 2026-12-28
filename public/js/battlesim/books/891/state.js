import { definition } from './definition.js';
import { createState as createEditionState } from '../../engines/cybernetic-wars/state.js';

export const createState = getContext => createEditionState(getContext, definition);
