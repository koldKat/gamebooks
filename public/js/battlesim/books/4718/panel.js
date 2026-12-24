import { createGalleonPanel } from '../../engines/golden-galleon/panel.js';
import * as edition from './definition.js';

export const { init, render, setVisible } = createGalleonPanel(edition);
