// Put compact-screen currencies above the library heading, below player progress.
let initialized = false;
export function initLibraryCurrencyLayout() {
  if (initialized) return;
  const header = document.querySelector('.books-header-right');
  const titleRow = document.querySelector('.books-header');
  if (!header || !titleRow) return;
  initialized = true;
  const query = matchMedia('(max-width: 1366px)');
  const place = () => {
    const currencies = document.querySelector('.books-currencies');
    if (!currencies) return;
    if (query.matches) titleRow.prepend(currencies);
    else header.prepend(currencies);
  };
  query.addEventListener('change', place);
  window.addEventListener('tracker-display-change', place);
  place();
}
