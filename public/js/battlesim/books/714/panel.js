import { apiFetch } from '../../run-context.js';
import { createArenaTournamentPanel } from '../../engines/arena-tournament/panel.js';
import { definition, loadRoster, opponents } from './definition.js';

export const loadData = () => loadRoster(apiFetch);
export const { init, render, setVisible } = createArenaTournamentPanel(definition, () => opponents);
