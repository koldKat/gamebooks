import * as edition from './definition.js';
import { mountMutatedFleshPanel } from '../../engines/mutated-flesh/panel.js';

export const { init, render, setVisible } = mountMutatedFleshPanel(edition);
export { init as initSim4762, render as renderSim4762, setVisible as setSim4762Visible };
