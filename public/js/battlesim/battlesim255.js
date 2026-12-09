import { definition as book } from './books/255/definition.js';
import * as legacy from './books/255/panel.js';
import { createMummyPanel } from './books/255/shared-panel.js';

export const definition = Object.freeze({ ...book, i18nPrefix:'battlesim255encounters' });
const modern = createMummyPanel(definition, { readLegacyState:true });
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
export { init as initSim255, render as renderSim255, setVisible as setSim255Visible };
