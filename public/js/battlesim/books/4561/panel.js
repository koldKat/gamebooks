import { createAlkyriaPrincePanel } from '../412/panel.js';
import { definition, readRoster } from './definition.js';

const { init, render, setVisible } = createAlkyriaPrincePanel(definition, readRoster);
export { init, render, setVisible };
