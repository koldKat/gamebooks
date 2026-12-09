import { definition } from './definition.js';
import { createNecromancerPanel } from '../260/shared-panel.js';

export const { init, render, setVisible, loadData } = createNecromancerPanel(definition);
