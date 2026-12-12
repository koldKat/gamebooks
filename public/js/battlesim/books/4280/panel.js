import { catalog, definition } from './definition.js';
import { connectKingdomPanel } from '../530/shared-panel.js';

export const { init, render, setVisible } = connectKingdomPanel(
  definition, () => [...catalog.encounters, ...catalog.dreams], () => catalog.support,
);
