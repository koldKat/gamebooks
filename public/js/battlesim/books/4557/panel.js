import { createChroniclesOfOrmPanel } from '../399/panel.js';
import { definition, readRoster } from './definition.js';

const { init, render, setVisible } = createChroniclesOfOrmPanel(definition, readRoster);
export { init, render, setVisible };
