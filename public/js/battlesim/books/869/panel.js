import { createTigerPanel } from '../../engines/tiger-eye/panel.js';
import * as edition from './definition.js';
import { apiFetch } from '../../../core/state.js';

export const { init, render, setVisible } = createTigerPanel(edition);
export const loadData = () => edition.loadRoster(apiFetch);
