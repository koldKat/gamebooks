import * as edition from './definition.js';
import { mountKungFuPanel } from '../../engines/kung-fu/panel.js';

export const { init, render, setVisible } = mountKungFuPanel(edition);
export { init as initSim772, render as renderSim772, setVisible as setSim772Visible };
