import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { definition, getRoster, getSettings, loadRoster } from './definition.js';

export const { init, render, setVisible, loadData } = createFantasyApp({
  definition, getRoster, getSettings, loadRoster,
});
export { init as initSim261, render as renderSim261, setVisible as setSim261Visible };
