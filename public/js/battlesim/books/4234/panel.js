import { createBloodbonesPanel } from '../256/shared-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible, loadData } = createBloodbonesPanel(definition);
