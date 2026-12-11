import * as catalog from './definition.js';
import { bindMagnakaiPanel } from '../../engines/lone-wolf/magnakai-browser.js';
import { apiFetch } from '../../run-context.js';

const panel = bindMagnakaiPanel(catalog);
export const { init, render, setVisible } = panel;
export const loadData = () => catalog.loadRoster(apiFetch);
