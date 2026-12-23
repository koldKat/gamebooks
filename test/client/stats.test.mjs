import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const countSource = readFileSync(new URL('../../public/js/core/format-stat-count.js', import.meta.url), 'utf8').replace(/^export /gm, '');
const source = countSource + '\n' + readFileSync(new URL('../../public/js/stats.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, '');
const messages = vm.runInNewContext(readFileSync(new URL('../../public/js/i18n/en/stats.js', import.meta.url), 'utf8')
  .replace('export default', '(').replace(/;\s*$/, ')'));
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, value =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[value]);
const group = (star, n) => ({ count: n, average: star,
  distribution: Array.from({ length: 10 }, (_, index) => ({ star: (index + 1) / 2, n: (index + 1) / 2 === star ? n : 0 })) });

test('stats preserves community, hardware and runtime metrics without code or storage details', async () => {
  const body = { innerHTML: '' }, overlay = { classList: { add() {} } };
  const context = vm.createContext({ document: { getElementById: id => id === 'stats-modal-body' ? body : overlay },
    escapeHtml, bindCountryTooltip() {}, t: key => messages[key] || key,
    fetchPublic: async () => ({ ok: true, json: async () => ({ ratingsTotal: 10, squires: 7,
      diamondsMined: 123, rubiesMined: 7, appJobLevel: 2, appJobTitle: '<Sifter>', totalJobXp: 9000,
      companions: { players: 5, collected: 23, totalLevels: 18, totalJobLevels: 12, averageLevel: 2.75, averageTitle: 'Stray', bonusXp: 1248, bonusRubies: 1201 },
      heartbeatMinutes: (365 + 2) * 1440 + 3 * 60 + 27,
      avgPlayMinutesPerPlayer: 2 * 1440 + 3 * 60 + 27,
      linesOfCode: 1001, linesOfCodeBreakdown: { frontend: 401, backend: 300, battleSims: 300 },
      jsModules: 1500, jsModulesBreakdown: { frontend: 400, backend: 300, battleSims: 200, tests: 600 },
      ratingBreakdown: { books: group(4.5, 5), anthologies: group(3.5, 2), series: group(2, 3) },
      cpuModel: 'Example <CPU>', totalRamBytes: 8 * 1024 ** 3, uptimeSec: 1500, appAgeDays: 417,
      totalDowntimeS: 300, uptimePct: 99.97, avgSamples: 2, avgCpu: 1.2,
      avgHeapUsed: 64 * 1024 ** 2, avgHeapTotal: 128 * 1024 ** 2, avgRss: 200 * 1024 ** 2,
      dbSize: 12345, trafficIn: 12345, trafficOut: 12345, appTitle: 'Title', avgTitle: 'Title' }) }),
  });
  vm.runInContext(source, context);
  await context.openStatsModal();
  assert.ok(!body.innerHTML.includes('Failed to load'));
  assert.match(body.innerHTML, /id="stats-registered-users" class="country-count-tooltip"/);
  assert.doesNotMatch(body.innerHTML, /stats-val--players/);
  assert.doesNotMatch(body.innerHTML, /JS modules|Total lines of code|DB size|Traffic in|Traffic out/);
  assert.match(body.innerHTML, /Avg\. CPU<\/td><td class="stats-val">1\.2%/);
  assert.match(body.innerHTML, /Avg\. heap used \/ alloc\.<\/td><td class="stats-val">64\.0 MB \/ 128\.0 MB/);
  assert.match(body.innerHTML, /Avg\. process RAM<\/td><td class="stats-val">200\.0 MB/);
  assert.match(body.innerHTML, /Example &lt;CPU&gt;/);
  assert.match(body.innerHTML, /Total RAM<\/td><td class="stats-val">8\.0 GB/);
  assert.match(body.innerHTML, /Server uptime \(session\)<\/td><td class="stats-val">25m/);
  assert.match(body.innerHTML, /Total downtime<\/td><td class="stats-val">5m/);
  assert.match(body.innerHTML, /Uptime %<\/td><td class="stats-val">99.97%/);
  assert.equal((body.innerHTML.match(/class="stats-column"/g) || []).length, 3);
  const columns = body.innerHTML.split('<div class="stats-column">').slice(1);
  const columnSections = columns.map(column => [...column.matchAll(/stats-section--([\w-]+)/g)].map(match => match[1]));
  assert.deepEqual(columnSections, [
    ['players', 'xp-progression', 'companions', 'parties', 'crystals', 'open-world'],
    ['books', 'ratings', 'battle-sims'],
    ['gameplay', 'gold-coins-shop', 'forum', 'the-app', 'server'],
  ]);
  assert.equal((body.innerHTML.match(/class="stats-section stats-section--/g) || []).length, 14);
  assert.match(columns[0], /Rubies mined<\/td><td class="stats-val"><span class="stats-diamonds">123<\/span>/);
  assert.match(columns[0], /Diamonds mined<\/td><td class="stats-val"><span class="stats-rubies">7<\/span>/);
  assert.match(columns[0], /Players with companions<\/td><td class="stats-val">5<\/td>/);
  assert.match(columns[0], /Companions collected<\/td><td class="stats-val">23<\/td>/);
  assert.match(columns[0], /Total companion levels<\/td><td class="stats-val">18<\/td>/);
  assert.match(columns[0], /Total companion job levels<\/td><td class="stats-val">12<\/td>/);
  assert.match(columns[0], /Avg\. companion level<\/td><td class="stats-val">2 - Stray<\/td>/);
  assert.match(columns[0], /Bonus XP contributed<\/td><td class="stats-val">1,248<\/td>/);
  assert.match(columns[0], /Bonus rubies contributed<\/td><td class="stats-val">1,201<\/td>/);
  assert.match(body.innerHTML, /Age<\/td><td class="stats-val">1y 52d<\/td>/);
  assert.match(body.innerHTML,/App Job Level<\/td><td class="stats-val">2 - &lt;Sifter&gt;/);
  assert.doesNotMatch(body.innerHTML,/Total Job EV/);
  assert.ok(body.innerHTML.includes('4.5 / 5'));
  assert.ok(body.innerHTML.includes('0.5 / 5'));
  assert.ok(body.innerHTML.includes('4.50'));
  assert.ok(body.innerHTML.includes('3.50'));
  assert.ok(body.innerHTML.includes('Anthologies'));
  assert.ok(body.innerHTML.includes('Series'));
  const ratingTable = body.innerHTML.match(/<table class="stats-rating-table">([\s\S]*?)<\/table>/)[1];
  assert.ok(ratingTable.includes('Anths'));
  assert.ok(!ratingTable.includes('Anthologies'));
  assert.ok(body.innerHTML.includes('Anthologies in libraries'));
  assert.match(body.innerHTML, /Squires<\/td><td class="stats-val">7<\/td>/);
  assert.equal((ratingTable.match(/<tr/g) || []).length, 13);
  assert.ok(!body.innerHTML.includes('stats.rating'));
  assert.match(body.innerHTML, /Tracked play time<\/td><td class="stats-val">1y 2d 3h<\/td>/);
  assert.match(body.innerHTML, /Avg\. play time \/ player<\/td><td class="stats-val">2d 3h 27m<\/td>/);
});

test('rating bars scale to each category peak, not its total votes', async () => {
  const body = {innerHTML: ''}, overlay = {classList: {add() {}}};
  const books = group(5, 40);
  books.count = 70;
  books.distribution.find(row => row.star === 4).n = 20;
  books.distribution.find(row => row.star === 3).n = 10;
  const anthologies = group(5, 2);
  anthologies.count = 3;
  anthologies.distribution.find(row => row.star === 4).n = 1;
  const context = vm.createContext({
    document: {getElementById: id => id === 'stats-modal-body' ? body : overlay},
    escapeHtml, bindCountryTooltip() {}, t: key => messages[key] || key,
    fetchPublic: async () => ({ok: true, json: async () => ({
      ratingBreakdown: {books, anthologies, series: group(5, 0)},
    })}),
  });
  vm.runInContext(source, context);
  await context.openStatsModal();
  const fills = star => {
    const row = body.innerHTML.match(new RegExp(`<tr><th scope="row">${star} / 5</th>(.*?)</tr>`))[1];
    return [...row.matchAll(/--rating-fill:([\d.]+)%/g)].map(match => Number(match[1]));
  };
  assert.deepEqual(fills(5), [100, 100, 0]);
  assert.deepEqual(fills(4), [50, 50, 0]);
  assert.deepEqual(fills(3), [25, 0, 0]);
  assert.ok(!body.innerHTML.includes('NaN%'));
});
