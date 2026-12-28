'use strict';
const test = require('node:test');
const assert = require('node:assert');
const invoice = require('../bara-helper/invoice.js');

const account = { number: '1234567890', name: 'PEMILIK CONTOH' };
const build = (bookings) => invoice.build(bookings, account);

const hours = (date, line, from, to) => Array.from({ length: to - from }, (_, i) =>
  ({ date, line, start: (from + i) * 60, end: (from + i + 1) * 60 }));
const booking = (total, ...s) => ({ code: 'BK', cancelled: false, paid: false, total, sessions: s.flat() });
const body = (inv) => inv.text.split('Nama: \n')[1].split('\n\nJika')[0];

test('multi tanggal: 17 jam, 680.000', () => {
  const inv = build([booking(680000,
    hours('2026-12-02', 1, 19, 21), hours('2026-12-02', 2, 19, 21),
    hours('2026-12-09', 1, 19, 21), hours('2026-12-09', 2, 19, 21),
    hours('2026-12-16', 2, 19, 21), hours('2026-12-16', 1, 20, 21),
    hours('2026-12-23', 2, 19, 21), hours('2026-12-23', 1, 20, 21),
    hours('2026-12-30', 1, 19, 21), hours('2026-12-30', 2, 20, 21))]);
  assert.equal(inv.text, `Terima kasih Sahabat Bara sudah booking lapangan di Bara Badminton Hall
Untuk pembayaran bisa melalui transfer ke rek:
Rek BCA: 1234567890
Atas nama: PEMILIK CONTOH

Bookingan atas nama:
Nama: 
Total jam bermain: 17 jam

Tanggal: Rabu, 2 dan 9 Desember 2026
Jam: 19.00-21.00
Line: 1 dan 2

Tanggal: Rabu, 16 dan 23 Desember 2026
Jam: 19.00-21.00 dan 20.00-21.00
Line: 2 dan 1

Tanggal: Rabu, 30 Desember 2026
Jam: 19.00-21.00 dan 20.00-21.00
Line: 1 dan 2

Total pembayaran: 680.000

Jika sudah transfer, mohon dikirim buktinya.

Terima kasih.`);
});

test('dua kode, satu grup, jam berurutan', () => {
  const inv = build([booking(65000, hours('2026-12-21', 1, 20, 21)), booking(65000, hours('2026-12-21', 1, 21, 22))]);
  assert.equal(body(inv), 'Tanggal: Senin, 21 Desember 2026\nTotal jam bermain: 2 jam\nJam: 20.00-22.00\nLine: 1\nTotal pembayaran: 130.000');
  assert.equal(inv.count, 2);
});

test('satu bulan penuh ditulis "Setiap hari"', () => {
  const inv = build([booking(1, ...['02', '09', '16', '23', '30'].map((d) => hours(`2026-12-${d}`, 1, 19, 21)))]);
  assert.match(inv.text, /^Tanggal: Setiap hari Rabu, Desember 2026$/m);
});

test('bulan tidak penuh tetap ditulis per tanggal', () => {
  const inv = build([booking(1, ...['07', '21', '28'].map((d) => hours(`2027-01-${d}`, 1, 19, 21)))]);
  assert.match(inv.text, /^Tanggal: Kamis, 7, 21, dan 28 Januari 2027$/m);
});

test('hari Minggu yang sama, satu tanggal berbeda jadwal', () => {
  const inv = build([booking(1000000,
    ...['03', '17', '24', '31'].flatMap((d) => [1, 2].map((l) => hours(`2027-01-${d}`, l, 19, 21))),
    ...[1, 2, 3].map((l) => hours('2027-01-10', l, 18, 21)))]);
  assert.equal(body(inv), `Total jam bermain: 25 jam

Tanggal: Minggu, 3, 17, 24, dan 31 Januari 2027
Jam: 19.00-21.00
Line: 1 dan 2

Tanggal: Minggu, 10 Januari 2027
Jam: 18.00-21.00
Line: 1, 2, dan 3

Total pembayaran: 1.000.000`);
});

test('tanggal lintas bulan, lintas tahun, dan beda hari', () => {
  const label = (...dates) => build([booking(1, ...dates.map((d) => hours(d, 1, 19, 20)))]).text.match(/^Tanggal: (.*)$/m)[1];
  assert.equal(label('2027-01-24', '2027-01-31', '2027-02-07'), 'Minggu, 24 dan 31 Januari, 7 Februari 2027');
  assert.equal(label('2027-01-31', '2027-02-07'), 'Minggu, 31 Januari dan 7 Februari 2027');
  assert.equal(label('2026-12-27', '2027-01-03'), 'Minggu, 27 Desember 2026 dan 3 Januari 2027');
  assert.equal(label('2027-01-02', '2027-01-03'), 'Sabtu, 2 dan Minggu, 3 Januari 2027');
  assert.equal(label('2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30', '2027-01-06'),
    'Setiap hari Rabu, Desember 2026 dan Rabu, 6 Januari 2027');
});

test('jam berbeda dengan beberapa line tidak ambigu', () => {
  const inv = build([booking(455000, hours('2026-12-03', 1, 18, 20), hours('2026-12-03', 2, 15, 16),
    hours('2026-12-03', 2, 18, 20), hours('2026-12-03', 3, 18, 20))]);
  assert.match(inv.text, /Jam: 15\.00-16\.00\nLine: 2\nJam: 18\.00-20\.00\nLine: 1, 2, dan 3\n/);
});

test('booking batal tidak dihitung; semua batal = error', () => {
  const cancelled = { cancelled: true, total: 0, sessions: [] };
  const inv = build([booking(65000, hours('2026-12-21', 1, 20, 21)), cancelled]);
  assert.match(inv.text, /Total pembayaran: 65\.000/);
  assert.equal(inv.cancelled, 1);
  assert.throws(() => build([cancelled]), /dibatalkan/);
});

test('rekening kosong = error, bukan invoice tanpa rekening', () => {
  const b = [booking(65000, hours('2026-12-21', 1, 20, 21))];
  assert.throws(() => invoice.build(b, { number: '', name: '' }), /Rekening belum diisi/);
  assert.throws(() => invoice.build(b), /Rekening belum diisi/);
});

test('S&K: judul tebal, daftar, dan kata-kata tidak diubah', () => {
  const items = [{ tag: 'h2', text: 'S&K' }, { tag: 'p', text: 'Pembuka:' }, { tag: 'h3', text: '1. Booking' },
    { tag: 'li', text: 'Refund: Tidak ada' }, { tag: 'li', text: 'Hangus' }, { tag: 'h3', text: '2. Lain' }, { tag: 'p', text: 'Isi.' },
    { tag: 'p', text: 'Maret 2026' }];
  assert.equal(invoice.buildTerms(items, 'https://contoh/terms'),
    '*S&K*\nPembuka:\n\n*1. Booking*\n- Refund: Tidak ada\n- Hangus\n\n*2. Lain*\nIsi.\n\nMaret 2026\n\nS&K di website: https://contoh/terms');
  assert.throws(() => invoice.buildTerms([{ tag: 'h2', text: 'S&K' }], ''), /tidak terbaca/);
});
