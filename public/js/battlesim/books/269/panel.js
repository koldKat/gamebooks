import { createAliceBattlePanel } from '../636/panel.js';
import { definition, roster } from './definition.js';

export const { init, render, setVisible } = createAliceBattlePanel(definition, roster);
