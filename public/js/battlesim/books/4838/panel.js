import { createZorroPanel } from '../../engines/masked-avenger/panel.js';
import * as edition from './definition.js';
import { apiFetch } from '../../../core/state.js';

export const { init, render, setVisible } = createZorroPanel(edition);
export const loadData = () => edition.loadRoster(apiFetch);
