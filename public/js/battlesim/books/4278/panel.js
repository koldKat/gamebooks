import { definition, getRoster } from './definition.js';
import { connectGatewayPanel } from '../../engines/grailquest/gateway-panel.js';

export const { init, render, setVisible } = connectGatewayPanel(definition, getRoster);
