import {createHeroesPanel} from '../613/panel.js';
import {definition, getEncounters, loadRoster} from './definition.js';

export const {loadData, init, render, setVisible} = createHeroesPanel(definition, {getEncounters, loadRoster}, 4300);
