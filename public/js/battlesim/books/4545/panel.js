import {definition, loadRoster, roster} from './definition.js';
import {createBloodySnowPanel} from '../../engines/bloody-snow/panel.js';

export const {init, render, setVisible, loadData} = createBloodySnowPanel({definition, loadRoster, roster, language:'en'});
