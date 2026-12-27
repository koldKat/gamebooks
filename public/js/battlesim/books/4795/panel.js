import { bindQuailPanel } from '../829/panel.js';
import { definition, quailEnemyRules } from './definition.js';

export const { init, render, setVisible } = bindQuailPanel(definition, quailEnemyRules);
