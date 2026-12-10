import { createGiantsRoster } from '../266/roster.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { definition } from './definition.js';

export const { init, render, setVisible, loadData } =
  createFantasyApp({ definition, ...createGiantsRoster(definition.id) });
