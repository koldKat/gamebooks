import { createSalamonisRoster } from '../265/roster.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { definition } from './definition.js';

export const { init, render, setVisible, loadData } =
  createFantasyApp({ definition, ...createSalamonisRoster(definition.id) });
