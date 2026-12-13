import {connectCravenManorPanel} from '../567/panel.js';
import {definition, encounters} from './definition.js';

export const {init, render, setVisible} = connectCravenManorPanel(definition, encounters);
