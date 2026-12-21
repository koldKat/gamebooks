import { createIcyPiratesPanel } from '../../engines/icy-pirates/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible } = createIcyPiratesPanel(definition);
export { init, render, setVisible };
