'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { isNewerVersion, parseRelease } = require('../bara-helper/update.js');

test('membandingkan versi sebagai angka', () => {
  assert.equal(isNewerVersion('1.12.0', '1.9.0'), true);
  assert.equal(isNewerVersion('1.12.0', '1.12.0'), false);
  assert.equal(isNewerVersion('1.12', '1.12.0'), false);
  assert.equal(isNewerVersion('1.11.9', '1.12.0'), false);
  assert.equal(isNewerVersion('2.0.0', '1.99.99'), true);
});
test('hanya menerima tautan unduhan dari repo Bara Helper', () => {
  const base = 'https://github.com/heisyoga/bara-helper/releases/';
  const ok = parseRelease({ tag_name: 'v1.13.0', html_url: base + 'tag/v1.13.0', assets: [{ name: 'a.zip', browser_download_url: base + 'download/a.zip' }] });
  assert.deepEqual(ok, { latest: '1.13.0', page: base + 'tag/v1.13.0', zip: base + 'download/a.zip', crx: '' });
  const bad = parseRelease({ tag_name: 'v1.13.0', html_url: 'javascript:alert(1)', assets: [{ name: 'a.zip', browser_download_url: 'https://contoh.test/a.zip' }] });
  assert.equal(bad.zip, '');
  assert.equal(bad.page, base + 'latest');
  assert.equal(parseRelease({ message: 'Not Found' }), null);
  assert.equal(parseRelease({ tag_name: 'nightly' }), null);
});
