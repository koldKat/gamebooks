// Display original page frames on demand without navigating or changing player state.
const bound = new WeakSet();
const maxPickerFrames = 256;
const maxSliderFrames = 200;

function framesFor(node, bookId) {
  const names = ['class', 'data-reading-frames', 'data-reading-frame-picker'];
  const pickerLabel = node.getAttribute('data-reading-frame-picker');
  if ([...node.attributes].some(a => !names.includes(a.name))
      || (pickerLabel !== null && (!pickerLabel.trim() || pickerLabel.length > 80))) throw new Error('Invalid flipbook attributes');
  const frames = JSON.parse(node.getAttribute('data-reading-frames'));
  const imagePath = new RegExp(`^/api/books/${Number(bookId)}/reading-images/[a-f0-9]{64}\\.(?:png|jpg|gif|webp)$`);
  const maxFrames = pickerLabel ? maxPickerFrames : maxSliderFrames;
  if (!Array.isArray(frames) || frames.length < 2 || frames.length > maxFrames
      || frames.some(f => !f || Object.keys(f).sort().join(',') !== 'label,src'
        || typeof f.src !== 'string' || !imagePath.test(f.src)
        || typeof f.label !== 'string' || f.label.length > 80)) throw new Error('Invalid flipbook frames');
  return { frames, pickerLabel };
}

function activate(node, document, { frames, pickerLabel }) {
  const image = document.createElement('img');
  image.alt = '';
  const controls = document.createElement('figcaption');
  const previous = document.createElement('button');
  const next = document.createElement('button');
  const position = document.createElement(pickerLabel ? 'select' : 'input');
  const label = pickerLabel ? null : document.createElement('span');
  previous.type = next.type = 'button';
  previous.textContent = '‹'; next.textContent = '›';
  previous.setAttribute('aria-label', 'Previous frame');
  next.setAttribute('aria-label', 'Next frame');
  if (pickerLabel) {
    for (const [index, frame] of frames.entries()) {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = frame.label;
      position.append(option);
    }
  } else {
    position.type = 'range';
    position.min = '0';
    position.max = String(frames.length - 1);
    position.step = '1';
  }
  position.setAttribute('aria-label', pickerLabel || 'Original page frame');
  label?.setAttribute('aria-live', 'polite');
  let index = pickerLabel ? 0 : frames.length - 1;
  const show = value => {
    index = Math.max(0, Math.min(frames.length - 1, value));
    image.src = frames[index].src;
    image.alt = frames[index].label;
    if (label) label.textContent = `${index + 1} / ${frames.length}`;
    position.value = String(index);
    previous.disabled = index === 0; next.disabled = index === frames.length - 1;
  };
  previous.addEventListener('click', event => { event.stopPropagation(); show(index - 1); });
  next.addEventListener('click', event => { event.stopPropagation(); show(index + 1); });
  position.addEventListener('input', () => {
    const value = Number(position.value);
    if (Number.isInteger(value)) show(value);
  });
  controls.append(previous, position, next);
  if (label) controls.append(label);
  node.replaceChildren(image, controls);
  bound.add(node);
  show(index);
  return node;
}

export function copySourceFlipbook(node, document, bookId) {
  const frames = framesFor(node, bookId);
  if (node.childNodes.length) throw new Error('Invalid flipbook content');
  const target = document.createElement('figure');
  target.className = 'reading-source-flipbook';
  return activate(target, document, frames);
}

export function bindReadingSourceFlipbooks(root, bookId) {
  for (const node of root.querySelectorAll('figure.reading-source-flipbook')) {
    if (bound.has(node)) continue;
    try {
      const frames = framesFor(node, bookId);
      if (node.childNodes.length) continue;
      activate(node, root.ownerDocument, frames);
    } catch {
      // Invalid imported controls stay inert and never load an external image.
    }
  }
}
