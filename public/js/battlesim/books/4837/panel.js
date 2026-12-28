import { createCellarPanel } from '../../engines/cellar-dragon/panel.js';
import * as edition from './definition.js';
import { apiFetch } from '../../../core/state.js';

export const { init, render, setVisible } = createCellarPanel(edition);
export const loadData = () => edition.loadRoster(apiFetch);
