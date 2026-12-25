import * as edition from './definition.js';
import { mountEuropaPanel } from '../../engines/europa/panel.js';

export const { init, render, setVisible } = mountEuropaPanel(edition);
export { init as initSim4745, render as renderSim4745, setVisible as setSim4745Visible };
