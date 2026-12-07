import { apiFetch } from '../../run-context.js';
import { createVaultOfTheVampirePanel } from '../234/panel.js';
import { definition, loadRoster, rules } from './definition.js';

export const { init, render, setVisible } = createVaultOfTheVampirePanel(definition, rules);
export const loadData = () => loadRoster(apiFetch);
export { init as initSim4212, render as renderSim4212, setVisible as setSim4212Visible };
