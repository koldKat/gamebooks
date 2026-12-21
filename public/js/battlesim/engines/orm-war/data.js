import {loadRosterDataset} from '../../roster-data.js';
import {validateDamageChart} from './combat.js';

export function createOrmCatalog(bookId) {
  let catalog, pending;
  return {
    load(fetcher) {
      if (catalog) return Promise.resolve();
      if (!pending) pending=loadRosterDataset(bookId,'ORM_WAR',fetcher).then(entries=>{
        const chart=entries.find(entry=>entry.kind==='chart')?.chart;
        const roster=entries.filter(entry=>entry.kind==='opponent');
        validateDamageChart(chart);
        if (!roster.length || roster.some(entry=>!entry.name || !entry.mode)) throw new RangeError('Incomplete Orm combat catalog');
        catalog={chart,roster};
      }).finally(()=>{pending=null;});
      return pending;
    },
    getRoster:()=>catalog?.roster ?? [],
    getChart:()=>catalog?.chart ?? [],
  };
}
