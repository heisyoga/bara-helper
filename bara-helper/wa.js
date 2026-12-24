'use strict';
/* Injected into an already-open WhatsApp Web tab (no reload).
   Shows a small panel; the user picks a group/chat with WhatsApp's own list or search,
   and the report is pasted into that chat's message box. It NEVER presses send. */
function baraWaCompose(text, lastChat) {
  const TIMEOUT_MS = 3 * 60 * 1000;

  // Re-use a panel that is already open (button pressed twice)
  if (window.__baraWa && window.__baraWa.update) { window.__baraWa.update(text, lastChat); return 'UPDATED'; }

  /* ---------- WhatsApp DOM helpers (several fallbacks; WhatsApp changes its markup) ---------- */
  const q = (sel, root = document) => root.querySelector(sel);
  const composeBox = () =>
    q('#main footer div[contenteditable="true"]') ||
    q('#main div[contenteditable="true"][role="textbox"]') ||
    q('footer div[contenteditable="true"][data-tab]');
  const mainPane = () => q('#main');
  const chatTitle = () => {
    const header = q('#main header');
    if (!header) return '';
    const el = header.querySelector('span[title]') || header.querySelector('span[dir="auto"]') || header.querySelector('[title]');
    return (el ? el.getAttribute('title') || el.textContent : '').trim();
  };
  const searchBox = () =>
    q('#side div[contenteditable="true"]') ||
    q('#side input[type="text"]') || q('#side input[type="search"]') ||
    q('[aria-label="Search input textbox"], [aria-label*="Cari" i][contenteditable="true"], input[aria-label*="Cari" i], input[aria-label*="Search" i]');

  /* Paste ONCE. WhatsApp (Lexical editor) handles the paste event itself and cancels it,
     but updates the DOM a moment later — so we must not judge success synchronously.
     The execCommand fallback is used only when nobody handled the paste event. */
  function pasteInto(box, value) {
    box.focus();
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(box);
    range.collapse(false); // caret at end, keeps any draft that is already there
    sel.removeAllRanges();
    sel.addRange(range);
    let handled = false;
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', value);
      const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      handled = !box.dispatchEvent(ev) || ev.defaultPrevented;
    } catch (e) { handled = false; }
    if (!handled) document.execCommand('insertText', false, value);
    return true;
  }

  /* ---------- panel (shadow DOM so WhatsApp's CSS can't touch it) ---------- */
  const host = document.createElement('div');
  host.id = 'bara-wa-panel';
  host.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .box { width: 380px; font: 14px/1.4 "Barlow", "Segoe UI", system-ui, sans-serif; color: #0A0A0A;
             background: #fff; border-radius: 10px; overflow: hidden;
             box-shadow: 0 18px 40px rgba(0,0,0,.28), 0 0 0 1px rgba(0,0,0,.06); }
      .head { display: flex; align-items: center; justify-content: space-between; gap: 8px;
              padding: 10px 14px; background: linear-gradient(115deg,#121212,#3A0B0E); color: #fff; }
      .title { font-weight: 800; letter-spacing: .04em; text-transform: uppercase; font-size: 13px; }
      .title b { color: #ED1C24; }
      .x { border: 0; background: transparent; color: rgba(255,255,255,.7); font-size: 18px; cursor: pointer; line-height: 1; }
      .body { padding: 12px 14px 14px; }
      .msg { margin: 0 0 10px; color: #1F2937; }
      .msg.ok { color: #3F8C55; font-weight: 600; }
      .msg.err { color: #ED1C24; font-weight: 600; }
      .row { display: flex; gap: 8px; flex-wrap: wrap; }
      button.b { flex: 1; min-width: 120px; height: 34px; border-radius: 6px; font: 600 13px inherit; cursor: pointer;
                 font-family: inherit; }
      .primary { border: 0; background: #ED1C24; color: #fff; }
      .ghost { border: 1px solid #D8DDE6; background: #fff; color: #1F2937; }
      .hint { margin: 10px 0 0; font-size: 12px; color: #6B7280; }
    </style>
    <div class="box" role="dialog" aria-label="Kirim laporan Bara">
      <div class="head"><span class="title"><b>●</b> Laporan Bara</span><button class="x" title="Tutup">×</button></div>
      <div class="body">
        <p class="msg"></p>
        <div class="row"></div>
        <p class="hint">Teks hanya ditempel ke kolom pesan — Anda yang menekan kirim.</p>
      </div>
    </div>`;
  const $msg = root.querySelector('.msg');
  const $row = root.querySelector('.row');
  document.documentElement.appendChild(host);

  let payload = text;
  let fav = lastChat || '';
  let startTitle = chatTitle();
  let startMain = mainPane();
  let done = false;
  let busy = false;
  let scheduled = false;

  function button(label, cls, onClick) {
    const b = document.createElement('button');
    b.className = 'b ' + cls; b.type = 'button'; b.textContent = label;
    b.addEventListener('click', onClick);
    $row.appendChild(b);
  }

  function renderWaiting() {
    $msg.className = 'msg';
    $msg.textContent = 'Klik grup atau chat tujuan di daftar WhatsApp. Laporan akan otomatis ditempel ke kolom pesannya.';
    $row.textContent = '';
    const cur = composeBox() && chatTitle();
    if (cur) button(`Tempel ke "${cur.length > 22 ? cur.slice(0, 21) + '…' : cur}"`, 'primary', () => finish(composeBox(), chatTitle()));
    if (fav && fav !== cur) button(`Cari "${fav.length > 18 ? fav.slice(0, 17) + '…' : fav}"`, 'ghost', () => searchFor(fav));
    button('Batal', 'ghost', close);
  }

  function searchFor(name) {
    const box = searchBox();
    if (!box) { $msg.className = 'msg err'; $msg.textContent = 'Kolom cari WhatsApp tidak ditemukan — cari grupnya secara manual.'; return; }
    box.focus();
    if (box.isContentEditable) {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, name);
    } else {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(box, name);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
    $msg.className = 'msg';
    $msg.textContent = `Hasil pencarian "${name}" ada di daftar kiri — klik grupnya.`;
  }

  function finish(box, title) {
    if (done || busy || !box) return;
    busy = true;
    done = true; // lock first: one button press = one paste, no automatic retries
    const before = box.textContent;
    pasteInto(box, payload);
    setTimeout(() => {
      busy = false;
      if (box.isConnected && box.textContent === before) {
        $msg.className = 'msg err';
        $msg.textContent = 'Gagal menempel otomatis. Teks sudah ada di clipboard — klik kolom pesan lalu tekan Ctrl+V.';
        $row.textContent = '';
        button('Tutup', 'ghost', close);
      }
    }, 900);
    if (title) { try { chrome.storage.local.set({ waLastChat: title }); } catch (e) { /* optional */ } }
    $msg.className = 'msg ok';
    $msg.textContent = `Laporan ditempel ke "${title || 'chat ini'}". Periksa, lalu tekan Enter / Kirim.`;
    $row.textContent = '';
    button('Tutup', 'ghost', close);
    setTimeout(close, 6000);
  }

  // Watch for the user opening a (different) chat
  let pending = false;
  const observer = new MutationObserver(() => {
    if (done || pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const box = composeBox();
      const title = chatTitle();
      const main = mainPane();
      if (box && title && title !== startTitle && !scheduled) {
        scheduled = true;
        startTitle = title; startMain = main;
        // let WhatsApp finish mounting the editor, then paste exactly once
        setTimeout(() => { const b = composeBox(); if (b && !done) finish(b, chatTitle()); }, 400);
      } else if (!done && !scheduled) {
        renderWaitingIfChanged();
      }
    });
  });
  let lastRenderKey = '';
  function renderWaitingIfChanged() {
    const key = (composeBox() ? chatTitle() : '') + '|' + fav;
    if (key !== lastRenderKey) { lastRenderKey = key; renderWaiting(); }
  }
  observer.observe(document.body, { childList: true, subtree: true });

  const timer = setTimeout(close, TIMEOUT_MS);
  function close() {
    observer.disconnect(); clearTimeout(timer);
    host.remove(); window.__baraWa = null;
  }
  root.querySelector('.x').addEventListener('click', close);
  document.addEventListener('keydown', function esc(e) {
    if (e.key === 'Escape' && !done && document.getElementById('bara-wa-panel')) { close(); document.removeEventListener('keydown', esc); }
  });

  window.__baraWa = {
    update(t, l) {
      if (busy) { setTimeout(() => window.__baraWa && window.__baraWa.update(t, l), 1000); return; }
      payload = t; fav = l || fav; done = false; scheduled = false;
      startTitle = chatTitle(); startMain = mainPane();
      lastRenderKey = ''; renderWaitingIfChanged();
    }
  };
  renderWaitingIfChanged();
  return 'SHOWN';
}
