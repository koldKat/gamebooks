import * as edition from './definition.js';
import * as combat from './combat.js';
import { createState } from './state.js';
import { mountSamsonPanel } from '../../engines/samson/panel.js';

export const { init, render, setVisible } = mountSamsonPanel(edition, combat, createState);
export { init as initSim783, render as renderSim783, setVisible as setSim783Visible };
