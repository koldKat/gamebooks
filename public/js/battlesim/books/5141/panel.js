import { createKaloyanPanel } from '../../engines/kaloyan/panel.js';
import * as edition from './definition.js';

export const { init, render, setVisible, loadData } = createKaloyanPanel(edition);
