import { apiFetch } from '../../../core/state.js';
import { bindHousePanel } from '../860/panel.js';
import * as edition from './definition.js';

export const { init, render, setVisible } = bindHousePanel(edition);
export const loadData = () => edition.loadRoster(apiFetch);
