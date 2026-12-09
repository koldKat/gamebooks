import { definition } from './definition.js';
import { createStormslayerPanel } from '../259/shared-panel.js';

export const { init, render, setVisible, loadData } = createStormslayerPanel(definition);
