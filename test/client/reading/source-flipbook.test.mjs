import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindReadingSourceFlipbooks, copySourceFlipbook } from '../../../public/js/reading/source-flipbook.js';

function setup(frames) {
  const document = { createElement(tag) {
    return { tag, ownerDocument: document, attrs: {}, childNodes: [], listeners: {},
      get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); },
      getAttribute(name) { return this.attrs[name] ?? null; },
      setAttribute(name, value) { this.attrs[name] = value; },
      append(...nodes) { this.childNodes.push(...nodes); },
      replaceChildren(...nodes) { this.childNodes = nodes; },
      addEventListener(name, listener) { this.listeners[name] = listener; },
    };
  } };
  const node = document.createElement('figure');
  node.attrs = { class: 'reading-source-flipbook', 'data-reading-frames': JSON.stringify(frames) };
  const root = { ownerDocument: document, querySelectorAll: () => [node] };
  return { node, root, document };
}
const frames = ['a', 'b', 'c'].map((v, i) => ({ src: `/api/books/1525/reading-images/${v.repeat(64)}.png`, label: `Page ${315 + i}` }));

test('manual frames reuse one image and stay bounded without creating navigation', () => {
  const { node, root } = setup(frames);
  bindReadingSourceFlipbooks(root, 1525);
  const [image, controls] = node.childNodes;
  const [previous, position, next, label] = controls.childNodes;
  assert.equal(image.src, frames[2].src);
  assert.equal(next.disabled, true);
  previous.listeners.click({ stopPropagation() {} });
  assert.equal(image.src, frames[1].src);
  assert.equal(label.textContent, '2 / 3');
  position.value = '0'; position.listeners.input();
  assert.equal(previous.disabled, true);
  assert.equal(image.src, frames[0].src);
  assert.equal(node.childNodes[0], image);
  assert.equal(node.childNodes.length, 2);
  bindReadingSourceFlipbooks(root, 1525);
  assert.equal(node.childNodes[0], image);
  assert.equal(image.src, frames[0].src);
  assert.ok(controls.childNodes.every(n => n.tag !== 'a' && !n.attrs.href));
});

test('only this book’s protected frame URLs can be loaded', () => {
  for (const src of ['https://example.com/a.png', 'javascript:alert(1)', frames[0].src.replace('/1525/', '/1/')]) {
    const { node, root, document } = setup([{ ...frames[0], src }, frames[1]]);
    assert.throws(() => copySourceFlipbook(node, document, 1525));
    bindReadingSourceFlipbooks(root, 1525);
    assert.equal(node.childNodes.length, 0);
  }
  const { node, document } = setup(frames);
  node.attrs.onclick = 'bad()';
  assert.throws(() => copySourceFlipbook(node, document, 1525));
});

test('a named frame picker jumps to a printed page without loading the other frames', () => {
  const duel = frames.map((frame, i) => ({ ...frame, label: `Duel page ${[1, 31, 44][i]}` }));
  const { node, document } = setup(duel);
  node.attrs['data-reading-frame-picker'] = 'Duel picture view';
  const [image, controls] = copySourceFlipbook(node, document, 1525).childNodes;
  const picker = controls.childNodes[1];
  assert.equal(picker.tag, 'select');
  assert.equal(picker.attrs['aria-label'], 'Duel picture view');
  assert.deepEqual(picker.childNodes.map(o => o.textContent), duel.map(frame => frame.label));
  assert.equal(image.src, duel[0].src);
  picker.value = '2';
  picker.listeners.input();
  assert.equal(image.src, duel[2].src);
  assert.equal(controls.childNodes[2].disabled, true);
});

test('the Emerald Enchanter duel picker fits all 225 views and remains bounded', () => {
  const views = Array.from({ length: 225 }, (_, index) => ({
    src: `/api/books/2311/reading-images/${index.toString(16).padStart(64, '0')}.jpg`,
    label: `Duel page ${index + 1}`,
  }));
  const { node, document } = setup(views);
  assert.throws(() => copySourceFlipbook(node, document, 2311));
  node.attrs['data-reading-frame-picker'] = 'Duel picture view';
  const [image, controls] = copySourceFlipbook(node, document, 2311).childNodes;
  const picker = controls.childNodes[1];
  assert.equal(picker.childNodes.length, 225);
  assert.equal(image.src, views[0].src);
  picker.value = '224';
  picker.listeners.input();
  assert.equal(image.src, views[224].src);
  node.attrs['data-reading-frames'] = JSON.stringify([...views, ...views.slice(0, 32)]);
  assert.throws(() => copySourceFlipbook(node, document, 2311));
});
