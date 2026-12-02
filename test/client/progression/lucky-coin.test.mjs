import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

function setup() {
  const nodes = new Map(), requests = [], documentHandlers = {};
  function element() {
    const classes = new Set();
    return { disabled: false, dataset: {}, handlers: {},
      classList: { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); }, contains: name => classes.has(name) },
      addEventListener(name, fn) { this.handlers[name] = fn; },
    };
  }
  const get = id => { if (!nodes.has(id)) nodes.set(id, element()); return nodes.get(id); };
  const c = createContext({
    document: { getElementById: get, addEventListener(name, fn) { documentHandlers[name] = fn; } },
    window: { dispatchEvent() {} }, CustomEvent: class {}, getToken: () => 'token',
    t: key => key, COIN_SVG: '<svg></svg>', DIAMOND_SVG: '<svg></svg>',
    initBlackMarket() {}, updateBlackMarketSnapshot() {}, loadingHtml: label => '<div class="app-loading">'+label+'</div>',
    apiFetch(url, options) { return new Promise(resolve => requests.push({ url, options, resolve })); },
  });
  const source = readFileSync(new URL('../../../public/js/progression/shop.js', import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '').replace(/^export \{.*\};$/gm, '').replace(/^export /gm, '');
  runInContext(source, c);
  runInContext('_shopData = { pendingBonusGc: true };', c);
  c.initShop();
  const clickCoin = () => documentHandlers.click({ target: {
    closest: selector => selector === '#bonus-gc-btn:not(:disabled)' && !get('bonus-gc-btn').disabled
      ? get('bonus-gc-btn') : null,
  } });
  return { c, get, requests, nodes, clickCoin };
}

test('normal coin button claims a pending lucky coin once and returns to its inactive state', async () => {
  const h = setup(), button = h.get('bonus-gc-btn');
  h.c.updateBonusGcIndicator(false);
  assert.equal(button.disabled, true);
  h.c.updateBonusGcIndicator(true);
  assert.equal(button.disabled, false);
  assert.equal(button.dataset.tooltip, 'bonus_gc.tooltip_ready');
  assert.equal(h.nodes.has('brand-coin-btn'), false, 'wordmark is not part of claiming');
  h.clickCoin();
  assert.equal(button.disabled, true);
  h.clickCoin();
  assert.equal(h.requests.length, 1, 'repeated clicks cannot duplicate a claim');
  assert.equal(h.requests[0].url, '/api/shop/claim-gc');
  assert.equal(h.requests[0].options.method, 'POST');
  h.requests[0].resolve({ ok: true, json: async () => ({ pendingBonusGc: false, coinsBalance: 1,
    level: 1, xpBoostPurchased: 0, bonusHeartbeatXp: 0, bonusGcChancePurchased: 0,
    bonusGcMintPurchased: 0, bonusUndos: 0, bonusFastTravels: 0 }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(button.disabled, true);
  assert.equal(button.classList.contains('bonus-gc-btn--ready'), false);
  assert.ok(h.get('coins-display').innerHTML.includes('1'));
});

test('failed normal coin claims keep the pending coin available for retry', async () => {
  const h = setup(), button = h.get('bonus-gc-btn');
  h.c.updateBonusGcIndicator(true);
  h.clickCoin();
  h.requests[0].resolve({ ok: false });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(button.disabled, false);
  assert.equal(button.classList.contains('bonus-gc-btn--ready'), true);
});
