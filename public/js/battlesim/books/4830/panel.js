import { createRinglasPanel } from '../../engines/ringlas-saga/panel.js';
import * as edition from './definition.js';
import { apiFetch } from '../../../core/state.js';

export const { init, render, setVisible } = createRinglasPanel(edition);
export const loadData = () => edition.loadRoster(apiFetch);
