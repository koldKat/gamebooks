import { definition as book } from './books/254/definition.js';
import { createRevengePanel } from './books/254/shared-panel.js';
import { normalizeSavedState } from './books/254/state.js';

export const definition = Object.freeze({ ...book, i18nPrefix: 'battlesim254encounters' });
export const { init, render, setVisible, loadData } = createRevengePanel(definition, normalizeSavedState);
