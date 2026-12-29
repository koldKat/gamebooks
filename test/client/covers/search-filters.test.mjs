import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.localStorage = { getItem: () => null };
const { availableCoverLanguages, coverLanguage, coverLanguageCodes, coverLanguageFlag, matchesCoverSearch, parseCoverSearch } = await import('../../../public/js/covers/search-filters.js');

const books = [
  { name: 'Твоят първи покемон!', language: 'bg', authors: 'Симча Уайтхил', age_rating: 3 },
  { name: 'Пътят на светлината', language: 'bg', age_rating: 7 },
  { name: 'Your First Pokémon', language: 'en', description: 'Choose your first Pokémon and head out on an adventure.', age_rating: 3 },
  { name: 'El castillo', language: 'es', description: 'Eres el guardián del castillo. Elige tu aventura y encuentra la salida.', age_rating: 7 },
  { name: 'La Forteresse du Chaudron Noir', language: 'fr', description: 'Dans la contrée, vous traversez la forêt.', age_rating: 7 },
  { name: 'Покемон', language: 'bg', isContainer: true },
  { name: 'Покемон', isSeries: true, coverCandidates: [{ language: 'bg' }] },
];

function results(input) {
  const search = parseCoverSearch(input);
  return books.filter(book => matchesCoverSearch(book, search));
}

test('cover search intersects exact age, edition language, and author', () => {
  assert.deepEqual(results('3+ BG уайтхил'), [books[0]]);
  assert.deepEqual(results('7+ bg'), [books[1]]);
  assert.deepEqual(results('3+ en'), [books[2]]);
  assert.deepEqual(results('es 7+'), [books[3]]);
  assert.deepEqual(results('es 3+'), []);
});

test('standalone language codes leave unrelated titles out', () => {
  assert.deepEqual(results('en'), [books[2]]);
  assert.deepEqual(results('es'), [books[3]]);
  assert.deepEqual(results('bg'), [books[0], books[1], books[5], books[6]]);
  assert.deepEqual(results('sashii'), []);
  assert.deepEqual(results('mandarinka'), []);
});

test('a verified edition language takes precedence over its title script', () => {
  const book = { name: 'Битва под волнами', language: 'ru', coverUrl: '/covers/russian.jpg' };
  assert.ok(matchesCoverSearch(book, parseCoverSearch('ru')));
  assert.ok(!matchesCoverSearch(book, parseCoverSearch('bg')));
  const unspecified = { name: book.name, description: 'В последние дни Второй мировой войны…', coverUrl: '/covers/unknown.jpg' };
  assert.equal(coverLanguage(unspecified), 'und');
  assert.ok(!availableCoverLanguages([book, unspecified]).has('und'));
  assert.ok(!matchesCoverSearch(unspecified, parseCoverSearch('bg')));
  assert.ok(!matchesCoverSearch(unspecified, parseCoverSearch('ru')));
});

test('scheduled languages appear before their first public covers, without including other unavailable languages', () => {
  const english = { name: 'The Castle', language: 'en', coverUrl: '/covers/castle.jpg' };
  const irish = { name: 'An Caisleán', language: 'ga', coverUrl: '/covers/caislean.jpg' };
  const noCover = { language: 'ja' };
  const series = { isSeries: true, language: 'es', coverUrl: '/covers/series.jpg' };
  assert.deepEqual(availableCoverLanguages([english, noCover, series]), new Set(['en', 'fi', 'ga', 'ja', 'ko']));
  assert.deepEqual(availableCoverLanguages([english, irish]), new Set(['en', 'fi', 'ga', 'ja', 'ko']));
  assert.equal(coverLanguageFlag('ga'), 'ie');
  assert.equal(matchesCoverSearch(english, parseCoverSearch('ga')), false);
  assert.equal(matchesCoverSearch(irish, parseCoverSearch('ga')), true);
});

test('Portuguese has one edition language and filter', () => {
  const book = { name: 'Batalha sob as ondas', language: 'pt', age_rating: 16 };
  assert.ok(!coverLanguageCodes.includes('pt-br'));
  assert.equal(coverLanguageFlag('pt'), 'pt');
  assert.ok(matchesCoverSearch(book, parseCoverSearch('16+ pt')));
});

test('NR search includes only explicitly reviewed titles without a rating', () => {
  const search = parseCoverSearch('NR bg');
  const reviewed = { name:'Лабиринтът', language:'bg', age_rating:'nr' };
  assert.ok(matchesCoverSearch(reviewed, search));
  assert.ok(!matchesCoverSearch({ name:reviewed.name }, search));
  assert.ok(!matchesCoverSearch({ ...reviewed, age_rating:7 }, search));
  assert.ok(!matchesCoverSearch({ ...reviewed, isContainer:true }, search));
  assert.deepEqual(parseCoverSearch('The Narrow Road').terms, ['the narrow road']);
});

test('new language definitions expose search codes and work with exact age filters', () => {
  assert.equal(coverLanguageFlag('ga'), 'ie');
  assert.equal(coverLanguageFlag('fi'), 'fi');
  assert.equal(coverLanguageFlag('ko'), 'kr');
  assert.equal(coverLanguageFlag('ja'), 'jp');
  assert.deepEqual(results('fr 7+'), [books[4]]);
  for (const [code, name, description] of [
    ['ja', '第一部　奴隷', 'ブリッジウォーターの医師'],
    ['ko', '제1부 노예', '브리지워터의 의사'],
    ['fi', 'Salainen metsä', 'Polku vie sinut metsään.'],
    ['ga', 'An Caisleán', 'Tá an doras dúnta.'],
    ['pt', 'Sombra dos Gigantes', 'Você não está sozinho nesta missão. Siga com seus aliados.'],
    ['de', 'Der Wald', 'Du wanderst durch den Wald und siehst deine Freunde.'],
    ['it', 'La torre', 'In questa torre anche il vento nasconde una voce.'],
    ['pl', 'Dunder albo kot z zaświatu', 'To czytelnik wybiera drogi, którymi kocur podąża, próbując wydostać się z kłopotów.'],
  ]) {
    const book = { name, description, language: code, age_rating: 7 };
    assert.ok(matchesCoverSearch(book, parseCoverSearch(code)));
    assert.ok(matchesCoverSearch(book, parseCoverSearch(`7+ ${code}`)));
    assert.ok(matchesCoverSearch(book, parseCoverSearch(`lang:${code} ${name}`)));
    assert.ok(!matchesCoverSearch(book, parseCoverSearch(`3+ ${code}`)));
  }
  assert.deepEqual(parseCoverSearch('Leave It Alone').terms, ['leave it alone']);
  assert.deepEqual(parseCoverSearch('Le Livre de la Nuit').terms, ['le livre de la nuit']);
});
