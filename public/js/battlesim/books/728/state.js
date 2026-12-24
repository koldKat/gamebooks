import { createState as createGalleonState } from '../../engines/golden-galleon/state.js';
import { definition } from './definition.js';

export function createState(getContext) {
  return createGalleonState(definition, getContext);
}
