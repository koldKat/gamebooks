import { createCitadelPanel } from '../../engines/citadel-of-chaos/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createCitadelPanel(definition);
