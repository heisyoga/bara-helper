'use strict';
/* Cek Jadwal page: bookings under "CV Wara Jaya Sport" show the first line of their Catatan Admin.
   Display only: GET requests to the site's own detail pages, nothing on the site is changed. */
(() => {
  const grid = document.getElementById('scheduleGrid');
  if (!grid) return;

  const isWara = (name) => /cv\.?\s*wara\s*jaya/i.test(name);
  const notes = new Map(); // booking URL → Promise of the note ('' when empty)
  const originals = new Map(); // changed link → what the site wrote

  async function fetchNote(href) {
    const res = await fetch(href, { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const field = new DOMParser().parseFromString(await res.text(), 'text/html').querySelector('#catatanAdmin');
    if (!field) throw new Error('Catatan Admin tidak ditemukan'); // e.g. the login page
    return field.value.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || '';
  }
  function getNote(href) {
    if (!notes.has(href)) {
      const note = fetchNote(href);
      note.catch(() => notes.delete(href)); // try again on the next redraw
      notes.set(href, note);
    }
    return notes.get(href);
  }

  async function rename(link) {
    const detail = link.querySelector('.slot-detail');
    const text = detail ? detail.textContent : '';
    const cut = text.lastIndexOf(' - '); // "<customer> - <booking type>"
    const name = cut < 0 ? text : text.slice(0, cut);
    if (!isWara(name) || new URL(link.href).origin !== location.origin) return;
    let note = '';
    try { note = await getNote(link.href); } catch (e) { /* keep the site's name */ }
    if (!note || !link.isConnected || detail.textContent !== text) return;
    originals.set(link, { detail, text, title: link.title });
    detail.textContent = note + text.slice(name.length);
    if (link.title.endsWith(name)) link.title = link.title.slice(0, -name.length) + note;
  }

  function apply() {
    for (const link of originals.keys()) if (!link.isConnected) originals.delete(link);
    grid.querySelectorAll('a.slot-box.booked').forEach(rename);
  }

  // The site redraws the whole grid for every date or slot click; only its direct children are watched
  new MutationObserver(apply).observe(grid, { childList: true });
  // Back button may restore this page from memory: read the notes again, they may have been edited
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    notes.clear();
    for (const [link, was] of originals) { was.detail.textContent = was.text; link.title = was.title; }
    apply();
  });
  apply();
})();
