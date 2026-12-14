import {createHuntedPanel} from '../612/panel.js';
import {definition, getEncounters, loadRoster} from './definition.js';

export const {loadData, init, render, setVisible} = createHuntedPanel(definition, {getEncounters, loadRoster}, 4300);
