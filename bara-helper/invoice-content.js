'use strict';
/* Reservation detail page: adds "Buat Invoice" next to the site's own "Ubah Jadwal" button.
   Read-only: only GET requests to barabadminton.com, nothing on the site is changed. */
(() => {
  const BUTTON_ID = 'bara-invoice-btn';
  const TERMS_URL = 'https://barabadminton.com/terms';
  if (document.getElementById(BUTTON_ID)) return;
  const editLink = document.querySelector('.admin-content a[href*="/admin/reservasi/edit-jadwal/"]');
  if (!editLink) return; // cancelled bookings have no schedule to invoice

  /* ---------- data ---------- */
  async function getPage(href) {
    const url = new URL(href, location.origin);
    if (url.origin !== location.origin) throw new Error('Alamat di luar barabadminton.com ditolak.');
    let res;
    try {
      res = await fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
    } catch (e) { throw new Error('Tidak bisa terhubung ke barabadminton.com.'); }
    if (/\/admin\/login/.test(res.url) || res.status === 401 || res.status === 419) {
      throw new Error('Sesi admin habis. Login ulang, lalu coba lagi.');
    }
    if (!res.ok) throw new Error(`Server membalas ${res.status}.`);
    return new DOMParser().parseFromString(await res.text(), 'text/html');
  }

  /* The page only ever shows the masked number; the full one is put back while copying */
  let secret = null;
  const fullText = (t) => (secret ? t.split(secret.masked).join(secret.number) : t);
  async function getAccount() {
    try {
      secret = await chrome.runtime.sendMessage({ type: 'getAccount' });
    } catch (e) { throw new Error('Extension baru diperbarui. Muat ulang halaman ini, lalu coba lagi.'); }
    return secret ? { number: secret.masked, name: secret.name } : null;
  }

  async function createInvoice() {
    const account = await getAccount();
    const here = await getPage(location.pathname);
    const group = BaraInvoice.groupUrl(here);
    if (!group) return BaraInvoice.build([BaraInvoice.parseDetail(here)], account);
    const urls = BaraInvoice.detailUrls(await getPage(group));
    if (!urls.length) throw new Error('Isi grup booking tidak terbaca.');
    // Any failure stops here: a partial group would give a wrong total
    const pages = await Promise.all(urls.map(getPage));
    return BaraInvoice.build(pages.map(BaraInvoice.parseDetail), account);
  }

  /* The logo's white lettering turned black, on white paper; without it the PDF shows the name as text */
  async function loadLogo() {
    try {
      const image = await createImageBitmap(await (await fetch(chrome.runtime.getURL('assets/lockup-dark.png'))).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, image.width, image.height);
      const { data } = pixels;
      for (let i = 0; i < data.length; i += 4) {
        const rgb = [data[i], data[i + 1], data[i + 2]];
        if (Math.max(...rgb) - Math.min(...rgb) < 60) data.fill(17, i, i + 3); // grey or white, not the red mark
      }
      ctx.putImageData(pixels, 0, 0);
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, image.width, image.height);
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
      return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: image.width, height: image.height };
    } catch (e) { return null; }
  }

  /* Terms are read from the website, so customers always get the current version */
  let terms = null;
  function loadTerms() {
    if (!terms) {
      terms = Promise.all([getPage(TERMS_URL), loadLogo()]).then(([doc, logo]) =>
        new Blob([BaraTermsPdf.build(BaraInvoice.parseTerms(doc), TERMS_URL, logo)], { type: 'application/pdf' }));
      terms.catch(() => { terms = null; }); // try again on the next click
    }
    return terms;
  }
  async function downloadTerms() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await loadTerms());
    link.download = 'Syarat dan Ketentuan Bara Badminton Hall.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  /* ---------- result dialog (shadow DOM, same look as the extension popup) ---------- */
  let dialog = null;
  function getDialog() {
    if (dialog) return dialog;
    const host = document.createElement('div');
    host.id = 'bara-invoice-host';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; }
        dialog {
          width: 440px; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px); padding: 0; border: 0;
          border-radius: 8px; overflow: auto; background: #fff; color: #0A0A0A;
          font: 400 14px/1.4 "Barlow", "Segoe UI", Arial, sans-serif; box-shadow: 0 18px 40px rgba(0,0,0,.28);
        }
        dialog::backdrop { background: rgba(10,10,10,.5); }
        .hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px;
                background: linear-gradient(115deg, #121212 0%, #161012 55%, #3A0B0E 100%); color: #fff; }
        .eyebrow { margin: 0; font-size: 10.5px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: rgba(255,255,255,.6); }
        h2 { margin: 2px 0 0; font: 900 24px/1.05 "Barlow Condensed", "Barlow", sans-serif; text-transform: uppercase; letter-spacing: .01em; }
        .close { width: 32px; height: 32px; flex: none; border: 1px solid rgba(255,255,255,.22); border-radius: 6px;
                 background: rgba(255,255,255,.04); color: rgba(255,255,255,.85); font-size: 18px; line-height: 1; cursor: pointer; }
        .close:hover { background: rgba(255,255,255,.1); }
        .body { padding: 14px; }
        .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
        .label { font: 800 15px/1.1 "Barlow Condensed", "Barlow", sans-serif; text-transform: uppercase; letter-spacing: .03em; }
        .badge { padding: 3px 8px; border-radius: 5px; border: 1px solid #4A9961; background: #E8F5EC; color: #3F8C55; font-size: 11.5px; font-weight: 600; }
        textarea { display: block; width: 100%; height: 340px; max-height: 50vh; resize: vertical; padding: 10px 12px;
                   border: 1px solid #D8DDE6; border-radius: 6px; outline: 0; background: #FAFBFC; color: #0A0A0A;
                   font: 400 13.5px/1.5 "Barlow", "Segoe UI", Arial, sans-serif; }
        textarea:focus { border-color: #ED1C24; box-shadow: 0 0 0 3px rgba(237,28,36,.12); }
        .note { margin: 8px 0 0; font-size: 12.5px; color: #6B7280; }
        .copy { width: 100%; height: 44px; margin-top: 14px; border: 0; border-radius: 6px; background: #ED1C24; color: #fff;
                font: 800 17px/1 "Barlow Condensed", "Barlow", sans-serif; text-transform: uppercase; letter-spacing: .06em;
                box-shadow: 0 10px 20px rgba(237,28,36,.22); cursor: pointer; }
        .copy:hover { background: #C8141B; }
        .copy.terms { margin-top: 8px; border: 1px solid #D8DDE6; background: #fff; color: #0A0A0A; box-shadow: none; }
        .copy.terms:hover { background: #F3F5F8; }
        button:focus-visible { outline: 2px solid #ED1C24; outline-offset: 2px; }
        .error { margin: 0; color: #C8141B; font-weight: 500; }
        [hidden] { display: none !important; }
      </style>
      <dialog aria-labelledby="title">
        <div class="hero">
          <div><p class="eyebrow">Reservasi</p><h2 id="title">Invoice</h2></div>
          <button class="close" type="button" aria-label="Tutup">×</button>
        </div>
        <div class="body">
          <p class="error" role="alert" hidden></p>
          <div class="result">
            <div class="head"><span class="label">Teks Invoice</span><span class="badge"></span></div>
            <textarea spellcheck="false" aria-label="Teks invoice"></textarea>
            <p class="note"></p>
            <button class="copy" type="button">Salin Teks</button>
            <button class="copy terms" type="button">Unduh S&amp;K (PDF)</button>
          </div>
        </div>
      </dialog>`;
    document.body.appendChild(host);
    const $ = (s) => root.querySelector(s);
    dialog = { el: $('dialog'), error: $('.error'), result: $('.result'), badge: $('.badge'), area: $('textarea'), note: $('.note'), copy: $('.copy'), terms: $('.terms') };
    $('.close').addEventListener('click', () => dialog.el.close());
    for (const type of ['copy', 'cut']) { // Cmd/Ctrl+C must carry the full number too
      dialog.area.addEventListener(type, (e) => {
        const { selectionStart: from, selectionEnd: to, value } = dialog.area;
        if (from === to) return;
        e.preventDefault();
        e.clipboardData.setData('text/plain', fullText(value.slice(from, to)));
        if (type === 'cut') dialog.area.setRangeText('', from, to, 'end');
      });
    }
    dialog.copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(fullText(dialog.area.value));
        dialog.copy.textContent = 'Tersalin';
      } catch (e) {
        dialog.area.select();
        dialog.copy.textContent = document.execCommand('copy') ? 'Tersalin' : 'Gagal menyalin';
      }
      setTimeout(() => { dialog.copy.textContent = 'Salin Teks'; }, 1400);
    });
    dialog.terms.addEventListener('click', async () => {
      dialog.terms.disabled = true;
      try {
        await downloadTerms();
        dialog.terms.textContent = 'S&K terunduh';
      } catch (e) {
        dialog.terms.textContent = 'Gagal, coba lagi';
      }
      dialog.terms.disabled = false;
      setTimeout(() => { dialog.terms.textContent = 'Unduh S&K (PDF)'; }, 1400);
    });
    return dialog;
  }

  function showInvoice(inv) {
    const d = getDialog();
    d.error.hidden = true;
    d.result.hidden = false;
    d.badge.textContent = `${inv.count} booking · ${inv.hours} jam`;
    d.area.value = inv.text;
    const notes = ['Isi nama di baris "Nama:". Nomor rekening lengkap ikut saat disalin.'];
    if (inv.paid) notes.push('Booking ini sudah berstatus LUNAS.');
    if (inv.cancelled) notes.push(`${inv.cancelled} booking yang dibatalkan tidak dihitung.`);
    d.note.textContent = notes.join(' ');
    loadTerms().catch(() => {}); // ready before the click; a failure shows on the button
    d.el.showModal();
    const caret = inv.text.indexOf('Nama: ') + 'Nama: '.length;
    d.area.focus();
    d.area.setSelectionRange(caret, caret);
    d.area.scrollTop = 0;
  }
  function showError(message) {
    const d = getDialog();
    d.result.hidden = true;
    d.error.hidden = false;
    d.error.textContent = message;
    d.el.showModal();
  }

  /* ---------- button: the site's own button classes, in black ---------- */
  const button = document.createElement('button');
  button.id = BUTTON_ID;
  button.type = 'button';
  button.className = editLink.className;
  // Black background, white text. Bootstrap reads these for the normal, hover, active, and disabled states
  const colors = { color: '#fff', bg: '#0A0A0A', 'border-color': '#0A0A0A' };
  for (const state of ['', 'hover-', 'active-', 'disabled-']) {
    for (const [name, value] of Object.entries(colors)) {
      const lighter = value !== '#fff' && (state === 'hover-' || state === 'active-');
      button.style.setProperty(`--bs-btn-${state}${name}`, lighter ? '#2B2B2B' : value);
    }
  }
  const icon = document.createElement('i');
  icon.className = 'bi bi-receipt me-1';
  const label = document.createElement('span');
  label.textContent = 'Buat Invoice';
  button.append(icon, label);

  const wrap = document.createElement('div');
  wrap.className = 'd-flex flex-wrap justify-content-end gap-2';
  editLink.replaceWith(wrap);
  wrap.append(editLink, button);

  button.addEventListener('click', async () => {
    button.disabled = true;
    label.textContent = 'Membuat…';
    try {
      showInvoice(await createInvoice());
    } catch (e) {
      showError(e.message || String(e));
    } finally {
      button.disabled = false;
      label.textContent = 'Buat Invoice';
    }
  });
})();
