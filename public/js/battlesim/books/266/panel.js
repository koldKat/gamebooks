import { definition, getRoster, getSettings, loadRoster } from './definition.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';

export const { init, render, setVisible, loadData } =
  createFantasyApp({ definition, getRoster, getSettings, loadRoster });
export { init as initSim266, render as renderSim266, setVisible as setSim266Visible };
