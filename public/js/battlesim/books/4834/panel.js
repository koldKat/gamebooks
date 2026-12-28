import { createGalacticPanel } from '../../engines/galactic-giant/panel.js';
import * as edition from './definition.js';
import { apiFetch } from '../../../core/state.js';

export const { init, render, setVisible } = createGalacticPanel(edition);
export const loadData = () => edition.loadRoster(apiFetch);
