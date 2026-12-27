const MAP_FORM = 'form[data-reading-map-entry]';
let errorId = 0;

export function isReadingMapSection(data) {
  return /<form\b[^>]*\bdata-reading-map-entry(?:\s|=|>)/i.test(data.html || '');
}

export function readingChoices(data, existing = [], manualNavigation = false) {
  const choices = data.choices || [];
  if (!manualNavigation && !isReadingMapSection(data)) {
    // Imported links never supersede a player's recorded story ending.
    const endings = existing.filter(choice => choice === 0 || choice === -1 || choice === '0' || choice === '-1');
    const missingEndings = endings.map(Number).filter(ending => !choices.some(choice => String(choice) === String(ending)));
    return [...new Set([...choices, ...missingEndings])];
  }
  return [...new Set([...existing, ...choices])];
}

// A printed hint may open another episode without listing it as a choice.
export function bindReadingHintEntry(container, { canNavigate, onNavigate }) {
  for (const button of container.querySelectorAll('button[data-reading-hint-target]')) {
    const raw = button.dataset.readingHintTarget;
    const target = /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) : null;
    button.disabled = target === null || !canNavigate();
    button.addEventListener('click', () => {
      if (!button.disabled && canNavigate()) onNavigate(target);
    });
  }
}

// Looking up a printed reference leaves the run alone until a player takes an exit.
export function bindReadingReferenceLookup(container, { currentSection, canNavigate, onNavigate }) {
  for (const form of container.querySelectorAll('form[data-reading-reference-lookup]')) {
    const input = form.querySelector('input[name="episode"]');
    const output = form.querySelector('output');
    const missing = form.querySelector('template[data-reading-reference-missing]');
    const invalid = form.querySelector('template[data-reading-reference-invalid]');
    if (!input || !output || !missing?.content || !invalid?.content) continue;

    const max = Number(input.max);
    if (!Number.isSafeInteger(max) || max < 1) continue;
    const current = Number(currentSection);
    form.noValidate = true;
    if (Number.isSafeInteger(current) && current >= 1 && current <= max) input.value = String(current);
    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
      output.replaceChildren();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const raw = input.value.trim();
      const episode = Number(raw);
      if (!/^[1-9]\d{0,5}$/.test(raw) || episode > max) {
        input.setAttribute('aria-invalid', 'true');
        output.replaceChildren(invalid.content.cloneNode(true));
        return;
      }

      input.removeAttribute('aria-invalid');
      const match = form.querySelector(`template[data-reading-reference-episode="${episode}"]`) ?? missing;
      output.replaceChildren(match.content.cloneNode(true));
      bindReadingHintEntry(output, { canNavigate: () => episode === current && canNavigate(), onNavigate });
    });
  }
}

// Map edges are recorded only after the player chooses a printed marker.
// A numbered encounter can take several pages before movement resumes on the same board.
function nearbySectors(form, currentSection, path, max) {
  const width = Number(form.dataset.readingMapWidth);
  const prefix = form.dataset.readingMarkerPrefix;
  if (!Number.isSafeInteger(width) || width < 2 || width > 100 || !Number.isSafeInteger(max)
      || max < width || max % width !== 0 || !/^[a-z\u0400-\u04ff]$/i.test(prefix)) return [];
  function sector(id) {
    if (typeof id !== 'string' || !id.startsWith(prefix) || !/^[1-9]\d{0,5}$/.test(id.slice(1))) return false;
    return Number(id.slice(1)) <= max;
  }
  const origin = sector(currentSection) ? currentSection : path.findLast(sector);
  if (!origin) return [];
  const cell = Number(origin.slice(1)) - 1;
  const excluded = (form.dataset.readingMapExclude || '').split(',');
  const result = [];
  for (let y = -1; y <= 1; y++) {
    for (let x = -1; x <= 1; x++) {
      const col = cell % width + x;
      const next = cell + y * width + x;
      if (col < 0 || col >= width || next < 0 || next >= max || next === cell) continue;
      const marker = prefix + (next + 1);
      if (!excluded.includes(marker)) result.push(marker);
    }
  }
  return result;
}

function bindMapExits(form, input, currentSection, getPath, canNavigate, onNavigate) {
  if (!form.dataset?.readingMapWidth && !form.dataset?.readingMapExits) return false;
  const path = getPath() ?? [];
  let exits;
  if (form.dataset.readingMapWidth) {
    exits = nearbySectors(form, currentSection, path, Number(input.max));
  } else if (form.dataset.readingMapExits) {
    exits = form.dataset.readingMapExits.split(',');
    if (form.dataset.readingMapOnce) {
      const seen = new Set(path);
      seen.delete(form.dataset.readingMapRepeat);
      exits = exits.filter(id => id !== currentSection && !seen.has(id));
    }
  }
  if (!exits?.length || exits.length > 12
      || !exits.every(id => /^(?:[A-ZА-Я][1-9]\d{0,4}|[1-9]\d{0,4}[A-Z])$/.test(id))) return false;
  const label = form.querySelector('label')?.textContent?.trim();
  const buttons = exits.map(id => {
    const link = form.ownerDocument.createElement('button');
    link.type = 'button';
    link.textContent = id;
    if (label) link.setAttribute('aria-label', label + ' ' + id);
    link.disabled = !canNavigate();
    link.addEventListener('click', () => {
      if (canNavigate()) onNavigate(id);
    });
    return link;
  });
  form.replaceChildren(...buttons);
  return true;
}

export function bindReadingMapEntry(container, { currentSection, getPath = () => [], canNavigate, onNavigate }) {
  bindReadingReferenceLookup(container, { currentSection, canNavigate, onNavigate });
  for (const form of container.querySelectorAll(MAP_FORM)) {
    const input = form.querySelector('input[name="marker"]');
    const button = form.querySelector('button[type="submit"]');
    if (!input || !button) continue;
    if (bindMapExits(form, input, currentSection, getPath, canNavigate, onNavigate)) continue;
    form.noValidate = true;
    input.disabled = button.disabled = !canNavigate();
    let error;
    input.addEventListener('invalid', event => {
      event.preventDefault();
      if (!error) {
        error = form.ownerDocument.createElement('p');
        error.className = 'reading-map-error';
        error.id = `reading-map-error-${++errorId}`;
        error.setAttribute('role', 'alert');
        form.append(error);
        input.setAttribute('aria-errormessage', error.id);
      }
      error.textContent = input.validationMessage;
      input.setAttribute('aria-invalid', 'true');
    });
    input.addEventListener('input', () => {
      input.setCustomValidity('');
      input.removeAttribute('aria-invalid');
      if (error) error.textContent = '';
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!canNavigate() || !form.reportValidity()) return;
      const raw = input.value.trim();
      const encodedMarkers = form.dataset?.readingMarkerList;
      if (encodedMarkers !== undefined) {
        try {
          const markers = JSON.parse(encodedMarkers);
          const target = raw.toUpperCase();
          const markerPattern = /^(?:[A-Z]{3,40}|[A-Z]{1,8}[1-9]\d{0,5}|[1-9]\d{0,5}[A-Z]{1,8})$/;
          if (!Array.isArray(markers) || !markers.length
              || !markers.every(marker => typeof marker === 'string' && markerPattern.test(marker))) return;
          if (!markers.includes(target)) {
            input.setCustomValidity(form.dataset.readingMarkerError || '');
            form.reportValidity();
            return;
          }
          onNavigate(target);
        } catch {
          return;
        }
        return;
      }
      const encodedGrid = form.dataset?.readingMarkerGrid;
      if (encodedGrid !== undefined) {
        try {
          const grid = JSON.parse(encodedGrid);
          const coordinate = /^([1-9]\d{0,5})([A-Z])$/.exec(raw.toUpperCase());
          if (!grid || !Number.isSafeInteger(grid.rows) || grid.rows < 1 || grid.rows > 999999
              || typeof grid.columns !== 'string' || !/^[A-Z]{1,26}$/.test(grid.columns)
              || new Set(grid.columns).size !== grid.columns.length) return;
          if (!coordinate || Number(coordinate[1]) > grid.rows || !grid.columns.includes(coordinate[2])
              || (grid.markers !== undefined && (!Array.isArray(grid.markers)
                || !grid.markers.includes(`${coordinate[1]}${coordinate[2]}`)))) {
            input.setCustomValidity(form.dataset.readingMarkerError || '');
            form.reportValidity();
            return;
          }
          onNavigate(`${coordinate[1]}${coordinate[2]}`);
        } catch {
          return;
        }
        return;
      }
      const marker = Number(raw);
      const max = Number(input.max);
      const prefix = form.dataset?.readingMarkerPrefix ?? '';
      if (!/^\d+$/.test(raw) || !Number.isSafeInteger(marker) || marker < 1
          || !Number.isSafeInteger(max) || max < 1 || marker > max
          || (prefix !== '' && !/^[a-z\u0400-\u04ff]{1,8}$/i.test(prefix))) return;
      let target = marker;
      const encodedTargets = form.dataset?.readingMarkerTargets;
      if (encodedTargets !== undefined) {
        try {
          const targets = JSON.parse(encodedTargets);
          if (!targets || Array.isArray(targets) || !Object.hasOwn(targets, String(marker))) {
            input.setCustomValidity(form.dataset.readingMarkerError || '');
            form.reportValidity();
            return;
          }
          target = targets[String(marker)];
          if (!Number.isSafeInteger(target) || target < 1) return;
        } catch {
          return;
        }
      }
      onNavigate(prefix ? `${prefix}${target}` : target);
    });
  }
}
