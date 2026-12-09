import { definition as book } from './books/256/definition.js';
import * as legacy from './books/256/panel.js';
import { createBloodbonesPanel } from './books/256/shared-panel.js';

export const definition = Object.freeze({ ...book, i18nPrefix: 'battlesim256encounters' });
const modern = createBloodbonesPanel(definition, { readLegacyState: true });
let panel, loading;

export function loadData() {
  if (panel) return Promise.resolve();
  loading ??= modern.loadData().then(() => { panel = modern; }, error => {
    if (error.message !== 'The book roster has not been installed') throw error;
    panel = legacy;
  }).finally(() => { loading = undefined; });
  return loading;
}

export function init() { (panel ?? legacy).init(); }
export function render() { (panel ?? legacy).render(); }
export function setVisible(visible) { (panel ?? legacy).setVisible(visible); }
export { init as initSim256, render as renderSim256, setVisible as setSim256Visible };
