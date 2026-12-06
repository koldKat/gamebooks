import { createCityBookPanel } from '../../engines/lost-in-the-city/book-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible, loadData } = createCityBookPanel(definition);
