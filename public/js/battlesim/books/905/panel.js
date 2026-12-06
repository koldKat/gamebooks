import { createZombiesBookPanel } from '../../engines/blood-of-the-zombies/book-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createZombiesBookPanel(definition);
