'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = vm.createContext({
  module: { exports: {} },
  setInterval: () => 0,
  require(name) {
    return name.startsWith('./') ? {} : require(name);
  },
});
vm.runInContext(fs.readFileSync(require.resolve('../server/request-helpers'), 'utf8'), context);
const { getClientIp, isLocalhost, isLocalhostReal, requireLocalhost } = context.module.exports;

test('local privileges require both a loopback connection and a local proxy client', () => {
  const cases = [
    ['127.0.0.1', {}, true],
    ['::1', { 'x-real-ip': '::1' }, true],
    ['::ffff:127.0.0.1', { 'x-real-ip': '127.0.0.1' }, true],
    ['127.0.0.1', { 'x-real-ip': '192.0.2.1' }, false],
    ['192.0.2.1', {}, false],
  ];
  for (const [remoteAddress, headers, allowed] of cases) {
    const req = { socket: { remoteAddress }, headers };
    let status;
    const res = { writeHead: code => { status = code; }, end() {} };
    assert.equal(isLocalhost(req), allowed);
    assert.equal(isLocalhostReal(req), allowed);
    assert.equal(requireLocalhost(req, res), allowed);
    assert.equal(status, allowed ? undefined : 403);
  }
});

test('client attribution ignores forwarding headers outside the trusted loopback proxy', () => {
  const headers = { 'x-real-ip': '192.0.2.10', 'x-forwarded-for': '198.51.100.10, 192.0.2.10' };
  assert.equal(getClientIp({ socket: { remoteAddress: '127.0.0.1' }, headers }), '192.0.2.10');
  assert.equal(getClientIp({ socket: { remoteAddress: '203.0.113.10' }, headers }), '203.0.113.10');
  assert.equal(getClientIp({ socket: { remoteAddress: '::ffff:127.0.0.1' }, headers: {} }), '127.0.0.1');
});
