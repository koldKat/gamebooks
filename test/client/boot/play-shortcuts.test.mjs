import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function setup() {
  const listeners = [];
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        style: {}, disabled: false, clicks: 0, focusCount: 0, visible: true,
        classList: { contains: v => classes.has(v), add: v => classes.add(v), remove: v => classes.delete(v) },
        setAttribute(name, value) { this[name] = value; },
        click() { this.clicks++; },
        getClientRects() { return this.visible ? [1] : []; },
        focus() { this.focusCount++; },
      });
    }
    return elements.get(id);
  }
  const context = {
    currentBookId: 1,
    topDialog: null,
    document: { getElementById: element, addEventListener: (type, fn, capture) => listeners.push({ fn, capture }) },
    getTopDialog: () => context.topDialog,
    t: key => ({ 'party.btn': 'Party', 'ctrl.guide': 'Guide', 'notes.notebook_title': 'Notebook' })[key],
  };
  const source = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
  runInNewContext(source('../../../public/js/core/util.js') + '\n' + source('../../../public/js/boot/play-shortcuts.js') + '\ninitPlayShortcuts();', context);
  const press = (code, extra = {}) => {
    const event = { code, target: { tagName: 'DIV' }, preventDefault() { this.defaultPrevented = true; }, ...extra };
    listeners.forEach(({ fn }) => fn(event));
    return event;
  };
  return { context, element, press, listeners };
}

test('Space focuses the choices field without taking over other controls or dialogs', () => {
  const { context, element, press } = setup();
  const field = element('choices-input');
  const graph = { closest: selector => selector === '#main-screen' ? element('main-screen') : null };
  assert.equal(press('Space', { target: graph }).defaultPrevented, true);
  assert.equal(field.focusCount, 1);
  for (const extra of [
    { target: { closest: () => null } },
    { target: { closest: () => element('record-btn') } },
    { target: { ...graph, isContentEditable: true } },
    { isComposing: true }, { defaultPrevented: true }, { repeat: true }, { shiftKey: true },
  ]) press('Space', { target: graph, ...extra });
  context.topDialog = {};
  press('Space', { target: graph });
  context.topDialog = null;
  field.visible = false;
  assert.equal(press('Space', { target: graph }).defaultPrevented, undefined);
  assert.equal(field.focusCount, 1);
});

for (const [key, button, overlay, close] of [
  ['P', 'party-btn', 'party-modal-overlay', 'party-modal-close'],
  ['G', 'guide-btn', 'guide-modal-overlay', 'guide-modal-close'],
  ['N', 'notebook-btn', 'notebook-modal-overlay', 'notebook-modal-cancel'],
]) {
  test(`${key} uses the existing ${button} open and close actions`, () => {
    const { element, press, listeners } = setup();
    assert.ok(listeners.every(l => l.capture === true));
    assert.equal(element(button)['aria-keyshortcuts'], key);
    assert.ok(element(button).innerHTML.startsWith(`<span class="shortcut-hint-letter">${key}</span>`));
    element('eq-overlay').classList.add('active');
    assert.equal(press(`Key${key}`, { key: 'ж' }).defaultPrevented, true);
    assert.equal(element(button).clicks, 1);
    assert.equal(element('eq-overlay').classList.contains('active'), false);
    element(overlay).classList.add('active');
    press(`Key${key}`);
    assert.equal(element(close).clicks, 1);
  });

  test(`${key} respects typing, modifiers, repeats and play-screen visibility`, () => {
    const { context, element, press } = setup();
    for (const extra of [
      { target: { tagName: 'INPUT' } }, { target: { tagName: 'TEXTAREA' } },
      { target: { tagName: 'SELECT' } },
      { target: { tagName: 'DIV', isContentEditable: true } },
      { ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true },
    ]) press(`Key${key}`, extra);
    element('main-screen').style.display = 'none';
    press(`Key${key}`);
    element('main-screen').style.display = 'flex';
    context.currentBookId = null;
    press(`Key${key}`);
    context.currentBookId = 1;
    element(button).disabled = true;
    press(`Key${key}`);
    element(button).disabled = false;
    element(button).style.display = 'none';
    press(`Key${key}`);
    assert.equal(element(button).clicks, 0);
  });
}
