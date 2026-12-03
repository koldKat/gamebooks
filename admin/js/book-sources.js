import {
  _pageState, _tableData, api, emptyRow, getFiltered, mkEditBtn, naturalCompareByName,
  renderPaged, setRowFilter, setSearchFields, storeData, wireTableSearch,
} from './core.js';
import { editFields } from './editor.js';
import { liveReadingBadge } from '/js/covers/badges.js';
import { loadingHtml } from '/js/ui-helpers/loading.js';

const kindLabels = { buy: 'Buy', play: 'Play Online', download: 'Download' };
const readingLabels = { regular: 'Regular', external: 'Play at source', disabled: 'Disabled' };
const readingErrors = {
  invalid_play_url: 'Enter the full URL where this exact book can be played.',
  invalid_language: 'Use a language code such as bg or en.',
  invalid_message: 'Use a single line of up to 300 characters.',
  translated_message_required: 'Enter the reader message in the book’s language.',
};

async function saveReadingMode(book, data) {
  const res = await fetch(`/api/admin/books/${book.id}/reading-mode`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (res.ok) return;
  const failure = await res.json().catch(() => ({}));
  throw new Error(readingErrors[failure.error] || 'Could not save reading mode.');
}

function editExternalReader(book) {
  editFields({
    title: `Play at Source: ${book.name}`,
    fields: [
      { key: 'url', label: 'Play URL', type: 'url', required: true,
        value: book.externalUrl || (book.sourceBookId === book.id && book.kind === 'play' ? book.url : '') },
      { key: 'language', label: 'Message language', value: book.externalLanguage,
        hint: 'Use a language code such as bg, en, fr, or pt-BR.' },
      { key: 'message', label: 'Reader message', value: book.externalNotice, maxLength: 300,
        hint: 'One line. Leave it blank for the default Bulgarian or English message.' },
    ],
    save: values => saveReadingMode(book, { mode: 'external', ...values }),
    afterSave: refreshBookSources,
  });
}

function readingModeControl(book) {
  const control = document.createElement('select');
  control.className = 'book-sources-filter';
  control.setAttribute('aria-label', `Reading mode for ${book.name}`);
  for (const [value, label] of Object.entries(readingLabels)) control.add(new Option(label, value));
  control.value = book.readingMode;
  control.addEventListener('change', async () => {
    const mode = control.value;
    control.value = book.readingMode;
    if (mode === 'external') { editExternalReader(book); return; }
    control.disabled = true;
    try {
      await saveReadingMode(book, { mode });
      await refreshBookSources();
    } catch (error) {
      document.getElementById('book-sources-meta').textContent = error.message;
      control.disabled = false;
    }
  });
  return control;
}

function renderSource(cell, url) {
  if (!url) {
    cell.textContent = 'Missing';
    cell.classList.add('book-source-missing');
    return;
  }
  const source = document.createElement('a');
  source.href = url;
  source.textContent = url;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  cell.append(source);
}

function renderBookSources(books) {
  const body = document.getElementById('book-sources-body');
  body.replaceChildren();
  if (!books.length) {
    emptyRow(body, 5, 'No matching books.');
    return;
  }
  const rows = document.createDocumentFragment();
  for (const book of books) {
    const row = document.createElement('tr');
    const name = row.insertCell();
    name.textContent = book.name;
    if (book.hasLiveReading || book.readingMode === 'external' || book.readingMode === 'disabled') {
      name.insertAdjacentHTML('beforeend', liveReadingBadge(book.restrictedReadingBadge || book.readingMode === 'disabled'));
    }
    const id = document.createElement('small');
    id.textContent = ` #${book.id}`;
    name.append(id);
    if (book.sourceBookId !== book.id) {
      const anthology = document.createElement('small');
      anthology.className = 'book-source-owner';
      anthology.textContent = `${book.externalUrl ? 'Anthology' : 'Source'}: ${book.sourceBookName}`;
      name.append(anthology);
    }
    const author = row.insertCell();
    author.className = 'book-source-author';
    author.textContent = book.authors ?? '';
    const type = row.insertCell();
    type.className = 'book-source-type';
    type.textContent = kindLabels[book.kind] ?? '';
    const url = row.insertCell();
    url.className = 'book-source-url';
    renderSource(url, book.url);
    const actions = document.createElement('div');
    actions.className = 'book-source-actions';
    row.insertCell().append(actions);
    rows.append(row);
    if (book.readingMode) actions.append(readingModeControl(book));
    if (book.readingMode === 'external') {
      actions.append(mkEditBtn(() => editExternalReader(book)));
      continue;
    }
    actions.append(mkEditBtn(() => editFields({
      title: `Edit Source: ${book.sourceBookName}`,
      fields: [
        { key: 'url', label: 'Source URL', type: 'url', value: book.url },
        { key: 'kind', label: 'Source Type', options: Object.values(kindLabels),
          value: kindLabels[book.kind] ?? kindLabels.buy },
      ],
      async save({ url, kind }) {
        const sourceKind = Object.keys(kindLabels).find(key => kindLabels[key] === kind);
        await api('PUT', `/api/admin/books/${book.sourceBookId}/source`, { url, kind: sourceKind });
      },
      afterSave: refreshBookSources,
    })));
  }
  body.append(rows);
}

function renderCurrentPage() {
  const books = _tableData['book-sources'];
  const missing = books.filter(book => !book.url).length;
  document.getElementById('book-sources-meta').textContent =
    `${(books.length - missing).toLocaleString()} available · ${missing.toLocaleString()} missing`;
  renderPaged('book-sources', getFiltered('book-sources'), renderBookSources);
}

async function refreshBookSources() {
  const books = await api('GET', '/api/admin/book-sources');
  books.sort((a, b) => naturalCompareByName(a, b) || a.id - b.id);
  const page = _pageState['book-sources']?.page;
  storeData('book-sources', books);
  if (page != null) _pageState['book-sources'].page = page;
  renderCurrentPage();
}

export async function loadBookSources() {
  const body = document.getElementById('book-sources-body');
  body.replaceChildren();
  document.getElementById('book-sources-pagination').replaceChildren();
  const status = body.insertRow().insertCell();
  status.colSpan = 5;
  status.innerHTML = loadingHtml();
  try {
    await refreshBookSources();
  } catch (error) {
    body.replaceChildren();
    emptyRow(body, 5, error.message);
  }
}

setSearchFields('book-sources', ['name', 'authors', 'id', 'url', 'kind', 'sourceBookName']);
wireTableSearch('book-sources', 'book-sources-search', 'book-sources-search-clear', renderBookSources);
const filter = document.getElementById('book-sources-filter');
const kindFilter = document.getElementById('book-sources-kind');
const readingFilter = document.getElementById('book-sources-reading');

function matchesReadingFilter(book, value) {
  if (value === 'all') return true;
  if (value === 'external') return book.restrictedReadingBadge === 'external';
  if (!book.hasLiveReading) return false;
  return value === 'imported' || book.restrictedReadingBadge === (value === 'disabled');
}

setRowFilter('book-sources', book => {
  const matchesAvailability = filter.value === 'all' || Boolean(book.url) === (filter.value === 'available');
  return matchesAvailability && (kindFilter.value === 'all' || book.kind === kindFilter.value)
    && matchesReadingFilter(book, readingFilter.value);
});
function applyFilters() {
  if (!_tableData['book-sources']) return;
  _pageState['book-sources'].page = 0;
  renderCurrentPage();
}
filter.addEventListener('change', applyFilters);
kindFilter.addEventListener('change', applyFilters);
readingFilter.addEventListener('change', applyFilters);
