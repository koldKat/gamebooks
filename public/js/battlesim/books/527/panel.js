import { definition } from './definition.js';
import { getEnglishDenRoster } from '../../engines/grailquest/den-of-dragons-roster.js';
import { connectDenPanel } from '../../engines/grailquest/den-panel.js';

export const { init, render, setVisible } = connectDenPanel(definition, getEnglishDenRoster, { legacySleep: true });
export { init as initSim527, render as renderSim527, setVisible as setSim527Visible };
