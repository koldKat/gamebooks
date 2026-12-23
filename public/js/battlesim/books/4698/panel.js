import { createDesertEditionPanel } from '../706/panel.js';
import { createDesertCombat } from '../706/combat.js';
import { definition, POSITIONS, DESERT_RULES } from './definition.js';

const getPositions = () => POSITIONS;
export const { init, render, setVisible } = createDesertEditionPanel(definition, getPositions, DESERT_RULES, createDesertCombat(getPositions, DESERT_RULES));
export { init as initSim4698, render as renderSim4698, setVisible as setSim4698Visible };
