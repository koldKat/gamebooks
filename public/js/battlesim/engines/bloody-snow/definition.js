import {createRosterLoader} from '../../roster-data.js';

export function createBloodySnowDefinition({id, title}) {
  const definition = Object.freeze({id, title, family:'bloody-snow', stateKey:`sim${id}`, i18nPrefix:`battlesim${id}`});
  const roster = {setup:null, encounters:[]};
  const loadRoster = createRosterLoader(definition.id, 'ENCOUNTERS', rows => {
    const setup = rows[0]?.setup;
    if (rows.length !== 7 || new Set(rows.map(row => row.section)).size !== 7 ||
      setup?.heroes?.length !== 6 || !setup.weapons?.length ||
      rows.some(row => !row.name || !row.opponents?.length)) throw new Error('Incomplete Bloody Snow roster');
    roster.setup = setup;
    roster.encounters = rows;
  });
  return {definition, roster, loadRoster};
}
