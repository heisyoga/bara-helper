'use strict';
/* WhatsApp Web: typing /snk in an empty message box attaches the S&K PDF to that chat.
   It NEVER presses send, and it only looks at the message box, not at any conversation. */
(() => {
  const COMMAND = '/snk';
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const composeBox = () =>
    document.querySelector('#main footer div[contenteditable="true"]') ||
    document.querySelector('#main div[contenteditable="true"][role="textbox"]');
  const content = (box) => box.textContent.replace(/[\u200B\uFEFF]/g, '').trim().toLowerCase();
  const chatTitle = () => {
    const el = document.querySelector('#main header span[title], #main header span[dir="auto"]');
    return el ? el.getAttribute('title') || el.textContent : '';
  };

  /* ---------- small notice (shadow DOM so WhatsApp's CSS can't touch it) ---------- */
  let notice = null;
  let noticeTimer = 0;
  function show(message, { error = false, download = false, hideAfter = 0 } = {}) {
    if (!notice || !notice.host.isConnected) {
      const host = document.createElement('div');
      host.id = 'bara-snk-notice';
      host.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;';
      const root = host.attachShadow({ mode: 'open' });
      root.innerHTML = `
        <style>
          .box { display: flex; align-items: center; gap: 12px; max-width: 460px; padding: 10px 14px; border-radius: 8px;
                 border-left: 4px solid #ED1C24; background: #121212; color: #fff; box-shadow: 0 18px 40px rgba(0,0,0,.28);
                 font: 500 14px/1.4 "Barlow", "Segoe UI", system-ui, sans-serif; }
          button { flex: none; height: 32px; padding: 0 12px; border: 1px solid rgba(255,255,255,.35); border-radius: 6px;
                   background: transparent; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
          button:hover { background: rgba(255,255,255,.12); }
          [hidden] { display: none; }
        </style>
        <div class="box"><span></span><button type="button">Unduh PDF</button></div>`;
      const button = root.querySelector('button');
      button.addEventListener('click', () => {
        BaraTermsFile.download().then(() => show('PDF S&K terunduh. Lampirkan berkasnya ke chat.', { hideAfter: 6000 }),
          (e) => show(e.message, { error: true, hideAfter: 8000 }));
      });
      notice = { host, text: root.querySelector('span'), button, box: root.querySelector('.box') };
      document.documentElement.appendChild(host);
    }
    notice.box.setAttribute('role', error ? 'alert' : 'status');
    notice.text.textContent = message;
    notice.button.hidden = !download;
    clearTimeout(noticeTimer);
    if (hideAfter) noticeTimer = setTimeout(() => notice.host.remove(), hideAfter);
  }

  /* ---------- message box ---------- */
  async function clear(box) {
    box.focus();
    const range = document.createRange();
    range.selectNodeContents(box);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    await wait(60); // the editor reads the selection a moment later
    if (content(box) !== COMMAND) return false; // the user kept typing
    document.execCommand('insertText', false, ''); // WhatsApp's editor ignores execCommand('delete')
    await wait(120);
    if (content(box) === COMMAND) {
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', code: 'Backspace', keyCode: 8, bubbles: true, cancelable: true }));
      await wait(120);
    }
    return content(box) === '';
  }
  /* WhatsApp accepts pasted or dropped files and opens its own preview; true when it took the file */
  function attach(box, file) {
    const transfer = () => { const data = new DataTransfer(); data.items.add(file); return data; };
    const taken = (target, event) => !target.dispatchEvent(event);
    if (taken(box, new ClipboardEvent('paste', { clipboardData: transfer(), bubbles: true, cancelable: true }))) return true;
    const pane = document.querySelector('#main');
    const dataTransfer = transfer();
    for (const type of ['dragenter', 'dragover']) pane.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
    return taken(pane, new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
  }

  let busy = false;
  async function run(box) {
    busy = true;
    const chat = chatTitle();
    try {
      show('Menyiapkan S&K…');
      const file = await BaraTermsFile.load();
      // Another chat was opened, or the text was changed, while the PDF was loading
      if (!box.isConnected || box !== composeBox() || chatTitle() !== chat || content(box) !== COMMAND) {
        show('Dibatalkan karena chat atau teksnya berubah. Ketik /snk lagi.', { hideAfter: 5000 });
        return;
      }
      if (!await clear(box) || chatTitle() !== chat || !attach(box, file)) {
        show('PDF tidak bisa dilampirkan otomatis.', { error: true, download: true, hideAfter: 20000 });
        return;
      }
      show('S&K dilampirkan. Periksa, lalu tekan kirim. Belum muncul?', { download: true, hideAfter: 8000 });
    } catch (e) {
      show(e.message || String(e), { error: true, hideAfter: 8000 });
    } finally {
      busy = false;
    }
  }

  document.addEventListener('input', () => {
    if (busy) return;
    const box = composeBox();
    if (box && content(box) === COMMAND) run(box);
  }, true);
})();
