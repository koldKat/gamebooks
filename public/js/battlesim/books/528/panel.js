import { definition } from './definition.js';
import { connectGatewayPanel } from '../../engines/grailquest/gateway-panel.js';
import { getEnglishGatewayRoster } from '../../engines/grailquest/gateway-of-doom-roster.js';

export const { init, render, setVisible } = connectGatewayPanel(definition, getEnglishGatewayRoster);
export { init as initSim528, render as renderSim528, setVisible as setSim528Visible };
