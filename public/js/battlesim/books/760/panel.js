import * as edition from './definition.js';
import { mountEuropaPanel } from '../../engines/europa/panel.js';

export const { init, render, setVisible } = mountEuropaPanel(edition);
export { init as initSim760, render as renderSim760, setVisible as setSim760Visible };
