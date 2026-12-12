import { definition } from './definition.js';
import { realmCatalog } from '../../engines/grailquest/realm-of-chaos-roster.js';
import { connectRealmPanel } from './shared-panel.js';

export const { init, render, setVisible } = connectRealmPanel(definition, realmCatalog);
export { init as initSim531, render as renderSim531, setVisible as setSim531Visible };
