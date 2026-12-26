import * as edition from './definition.js';
import { mountKungFuPanel } from '../../engines/kung-fu/panel.js';

export const { init, render, setVisible } = mountKungFuPanel(edition);
export { init as initSim4754, render as renderSim4754, setVisible as setSim4754Visible };
