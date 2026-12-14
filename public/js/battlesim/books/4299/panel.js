import {connectSavageRealmsPanel} from '../581/panel.js';
import {definition, encounters} from './definition.js';

export const {init, render, setVisible} = connectSavageRealmsPanel(definition, encounters);
