import { apiFetch } from '../../run-context.js';
import { createArmedArenaPanel } from '../../engines/arena-armed/panel.js';
import { definition, getRoster, loadRoster } from './definition.js';

export const loadData = () => loadRoster(apiFetch);
export const { init, render, setVisible } = createArmedArenaPanel(definition, getRoster);
