import { createKetherPanel } from '../../engines/rings-of-kether/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createKetherPanel(definition);
