import {definition} from './definition.js';
import {createEternalBookPanel} from '../../engines/eternal-champions/book-panel.js';

export const {loadData, init, render, setVisible} = createEternalBookPanel(definition);
