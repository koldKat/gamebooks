import { apiFetch } from '../../../core/state.js';
import { bindEmeraldPanel } from '../857/panel.js';
import * as edition from './definition.js';

export const { init, render, setVisible } = bindEmeraldPanel(edition);
export const loadData = () => edition.loadRoster(apiFetch);
