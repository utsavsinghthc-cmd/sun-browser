const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { isAllowedNavigation, isHttpUrl, normalizeUrl } = require('../src/navigation');

const homeUrl = pathToFileURL(path.resolve(__dirname, '../src/home.html')).href;

test('normalizes web addresses and bare local hosts', () => {
  assert.equal(normalizeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(normalizeUrl('example.com'), 'https://example.com/');
  assert.equal(normalizeUrl('localhost:8080'), 'http://localhost:8080/');
});

test('sends search terms to the independent default search provider', () => {
  assert.equal(normalizeUrl('sun browser'), 'https://duckduckgo.com/?q=sun%20browser');
  assert.equal(normalizeUrl(''), 'https://duckduckgo.com/');
});

test('rejects invalid addresses and remote file URLs', () => {
  assert.throws(() => normalizeUrl(null), TypeError);
  assert.throws(() => normalizeUrl('x'.repeat(2049)), RangeError);
  assert.throws(() => normalizeUrl('file://remote-host/share/file.html'), /Network file addresses/);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
});

test('allows remote web pages and the app homepage, but not arbitrary local files', () => {
  assert.equal(isAllowedNavigation('https://example.com/', homeUrl), true);
  assert.equal(isAllowedNavigation(homeUrl, homeUrl), true);
  assert.equal(isAllowedNavigation('file:///C:/Users/Public/secret.txt', homeUrl), false);
  assert.equal(isAllowedNavigation('data:text/html,hi', homeUrl), false);
});
