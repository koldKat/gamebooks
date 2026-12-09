import { createGatesOfDeathRoster } from '../262/definition.js';
import { createFantasyApp } from '../../engines/fighting-fantasy/app.js';
import { definition } from './definition.js';

export const { init, render, setVisible, loadData } = createFantasyApp({
  definition, ...createGatesOfDeathRoster(definition.id),
});
