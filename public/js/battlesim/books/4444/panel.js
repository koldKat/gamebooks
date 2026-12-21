import { createPontiacPanel } from '../../engines/pontiac/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible } = createPontiacPanel(definition);
export { init, render, setVisible };
