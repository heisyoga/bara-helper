'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createHash } = require('node:crypto');
const manifest = require('../bara-helper/manifest.json');

// The key fixes the extension ID. Without it (or with another key) every new folder becomes a second extension
// and staff lose their settings.
test('ID extension tetap sama di setiap versi', () => {
  const hash = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32);
  const id = [...hash].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  assert.equal(id, 'mbdojaaeilionlljmdinckfcknfdaiee');
});
