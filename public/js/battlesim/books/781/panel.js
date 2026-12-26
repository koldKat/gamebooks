import * as edition from './definition.js';
import { mountMutatedFleshPanel } from '../../engines/mutated-flesh/panel.js';

export const { init, render, setVisible } = mountMutatedFleshPanel(edition);
export { init as initSim781, render as renderSim781, setVisible as setSim781Visible };
