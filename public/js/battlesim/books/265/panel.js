import { definition, getRoster, getSettings, loadRoster } from './definition.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';

export const { init, render, setVisible, loadData } =
  createFantasyApp({ definition, getRoster, getSettings, loadRoster });

export { init as initSim265, render as renderSim265, setVisible as setSim265Visible };
