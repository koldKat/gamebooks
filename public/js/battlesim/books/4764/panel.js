import * as edition from './definition.js';
import * as combat from './combat.js';
import { createState } from './state.js';
import { mountSamsonPanel } from '../../engines/samson/panel.js';

export const { init, render, setVisible } = mountSamsonPanel(edition, combat, createState);
export { init as initSim4764, render as renderSim4764, setVisible as setSim4764Visible };
