'use strict';
const test = require('node:test');
const assert = require('node:assert');
const pdf = require('../bara-helper/terms-pdf.js');

const raw = (items, logo) => Buffer.from(pdf.build(items, 'https://contoh/terms', logo)).toString('latin1');
const items = (n) => [{ tag: 'h2', text: 'S&K' }, ...Array.from({ length: n }, (_, i) => ({ tag: 'li', label: 'Refund:', text: `Refund: butir (${i}) tidak ada` }))];

test('PDF S&K: struktur valid dan setiap offset menunjuk objeknya', () => {
  const s = raw(items(3), { jpeg: Uint8Array.of(255, 216, 0, 255, 217), width: 2, height: 1 });
  assert.match(s, /^%PDF-1\.4/);
  const xref = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.ok(s.startsWith('xref', xref));
  const offsets = [...s.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
  offsets.forEach((at, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, at)));
  for (const m of s.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
    assert.ok(s.startsWith('\nendstream', m.index + m[0].length + Number(m[1])));
  }
});

test('PDF S&K: label tebal, tanda kurung aman, teks panjang pindah halaman', () => {
  const s = raw(items(120));
  assert.match(s, /\/F2 9\.2 Tf [^\n]* \(Refund:\) Tj/);
  assert.match(s, /\(butir \\\(119\\\) tidak ada\) Tj/);
  const count = Number(s.match(/\/Count (\d+)/)[1]);
  assert.ok(count > 1);
  assert.ok(s.includes(`(Halaman ${count} dari ${count})`));
});

test('PDF S&K: halaman tanpa isi = error, bukan PDF kosong', () => {
  assert.throws(() => pdf.build([], ''), /tidak terbaca/);
  assert.throws(() => pdf.build([{ tag: 'h2', text: 'S&K' }], ''), /tidak terbaca/);
});

test('PDF S&K: tidak ada teks yang melewati batas kolom atau halaman', () => {
  const long = 'Pembayaran harus dilakukan sesuai dengan metode yang tersedia '.repeat(90).trim();
  const s = raw([...items(2), { tag: 'h3', text: 'Judul bagian yang sangat panjang sekali sampai harus turun ke baris berikutnya' },
    { tag: 'li', text: long }, { tag: 'p', text: long }]);
  let words = 0;
  for (const m of s.matchAll(/BT \/(F\d) ([\d.]+) Tf [\d. ]+ rg ([\d.]+) ([\d.]+) Td \((.*)\) Tj/g)) {
    const [, font, size, x, y, text] = m;
    const right = Number(x) + pdf.width(text, font, Number(size));
    if (Number(size) < 11 && Number(size) !== 8.5) assert.ok(right <= (Number(x) < 297 ? 286.6 : 555.1), text);
    assert.ok(Number(y) > 25 && Number(y) < 842);
    words += (text.match(/Pembayaran/g) || []).length;
  }
  assert.equal(words, 180);
});
