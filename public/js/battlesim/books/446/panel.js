import { createPortOfPerilRoster } from '../261/definition.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { definition } from './definition.js';

export const { init, render, setVisible, loadData } = createFantasyApp({
  definition, ...createPortOfPerilRoster(definition.id),
});
