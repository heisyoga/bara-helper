'use strict';
/* The S&K PDF as a file, shared by the invoice window and the /snk command in WhatsApp Web.
   background.js reads the terms page, so this works on both websites. */
const BaraTermsFile = (() => {
  const NAME = 'Syarat dan Ketentuan Bara Badminton Hall.pdf';
  const FRESH_MS = 5 * 60 * 1000; // WhatsApp stays open all day; changes on the website must still arrive

  /* The logo's white lettering turned black, on white paper; without it the PDF shows the name as text */
  async function blackLogo(base64) {
    try {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]));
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

  async function create() {
    let source;
    try {
      source = await chrome.runtime.sendMessage({ type: 'getTerms' });
    } catch (e) { throw new Error('Extension baru diperbarui. Muat ulang halaman ini, lalu coba lagi.'); }
    if (!source || !source.html) throw new Error('Halaman S&K di website tidak bisa dibuka. Coba lagi.');
    const items = BaraInvoice.parseTerms(new DOMParser().parseFromString(source.html, 'text/html'));
    const pdf = BaraTermsPdf.build(items, source.url, await blackLogo(source.logo));
    return new File([pdf], NAME, { type: 'application/pdf' });
  }

  let file = null;
  let loadedAt = 0;
  function load() {
    if (!file || Date.now() - loadedAt > FRESH_MS) {
      loadedAt = Date.now();
      const current = create();
      file = current;
      current.catch(() => { if (file === current) file = null; }); // try again next time
    }
    return file;
  }
  async function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await load());
    link.download = NAME;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  return { load, download };
})();
