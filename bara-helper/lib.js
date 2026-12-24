'use strict';
/* Shared by popup.js and background.js. All requests are read-only GETs. */
const BARA_BASE = 'https://barabadminton.com';

/* ---------- data collection (read-only GET requests) ----------
   Self-contained so it can run either in the popup (direct) or inside
   an open admin tab via chrome.scripting (fallback). */
async function collectBookings(base, targetIso) {
  const isWara = (n) => /cv\.?\s*wara\s*jaya/i.test(n || '');
  const toMin = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };

  const url = new URL('/admin/reservasi/cek-jadwal/slots', base);
  url.searchParams.set('start', targetIso);
  url.searchParams.set('days', '1');
  url.searchParams.set('lapangan_id', 'ALL');

  let res;
  try {
    res = await fetch(url, {
      method: 'GET', credentials: 'include', cache: 'no-store',
      headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
    });
  } catch (e) { return { error: 'NETWORK' }; }
  const type = res.headers.get('content-type') || '';
  if (/\/admin\/login/.test(res.url) || res.status === 401 || res.status === 419 || !type.includes('json')) {
    return { error: 'LOGIN' };
  }
  if (!res.ok) return { error: `Server membalas ${res.status}.` };
  const j = await res.json();
  if (!j || j.success === false) return { error: 'Data jadwal tidak tersedia.' };

  // Lapangan id → Line number (LAP-01 → 1)
  const lineOf = new Map();
  (j.lapangan || []).forEach((l, i) => {
    const m = String(l.kode || l.nama || '').match(/(\d+)/);
    lineOf.set(String(l.id), m ? Number(m[1]) : Number(l.urutan) || i + 1);
  });

  const rows = [];
  for (const b of j.booked || []) {
    if (b.tanggal && b.tanggal !== targetIso) continue;
    if (/cancel/i.test(b.booking_status || '')) continue;
    rows.push(b);
  }
  // Slot HOLD sengaja tidak dibaca: bisa saja batal checkout.

  // cv wara jaya sport → "Catatan Admin": one request per unique booking, all in parallel
  const waraIds = [...new Set(rows.filter((r) => isWara(r.customer_nama) && r.booking_id).map((r) => String(r.booking_id)))];
  const notes = new Map();
  await Promise.all(waraIds.map(async (id) => {
    try {
      const r = await fetch(new URL('/admin/reservasi/detail/' + encodeURIComponent(id), base),
        { method: 'GET', credentials: 'include', cache: 'no-store' });
      if (!r.ok) return;
      const html = await r.text();
      let raw = '';
      if (typeof DOMParser !== 'undefined') {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const ta = doc.querySelector('#catatanAdmin') ||
          [...doc.querySelectorAll('textarea')].find((t) => /catatan/i.test(t.id + t.name + t.placeholder));
        raw = ta ? ta.value || ta.textContent : '';
      } else {
        const m = html.match(/<textarea[^>]*id=["']catatanAdmin["'][^>]*>([\s\S]*?)<\/textarea>/i);
        raw = m ? m[1].replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
          .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>').replace(/&amp;/g, '&') : '';
      }
      const note = raw.split(/\r?\n/).map((x) => x.trim()).find(Boolean);
      if (note) notes.set(id, note);
    } catch (e) { /* keep original name */ }
  }));

  const slots = rows.map((r) => {
    const note = isWara(r.customer_nama) ? notes.get(String(r.booking_id)) : null;
    return {
      start: toMin(r.jam_mulai),
      end: r.jam_selesai ? toMin(r.jam_selesai) : toMin(r.jam_mulai) + 60,
      line: lineOf.get(String(r.lapangan_id)) ?? Number(r.lapangan_id),
      name: (note || r.customer_nama || '(tanpa nama)').trim(),
      waraNoNote: isWara(r.customer_nama) && !note
    };
  });
  const courts = (j.lapangan || [])
    .filter((l) => String(l.is_active ?? '1') !== '0')
    .map((l) => ({ line: lineOf.get(String(l.id)), kode: l.kode || '', nama: l.nama || '' }))
    .sort((a, b) => a.line - b.line);
  return { slots, courts };
}


/* Merge consecutive hours on the same line with the same name into one block */
function mergeBlocks(slots) {
  const sorted = [...slots].sort((a, b) => a.line - b.line || a.start - b.start);
  const out = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && last.line === s.line && last.end === s.start &&
        last.name.toLowerCase() === s.name.toLowerCase()) {
      last.end = s.end;
    } else {
      out.push({ ...s });
    }
  }
  return out.sort((a, b) => a.start - b.start || a.line - b.line);
}

function localIsoDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function fmtClock(min) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(min / 60))}.${p(Math.round(min % 60))}`;
}

/* ---------- Credential vault ----------
   Password is encrypted with AES-GCM. The key is a NON-extractable CryptoKey kept in this
   extension's IndexedDB, so the raw key never exists as readable data. Ciphertext lives in
   chrome.storage.local. Protects against casual reading of storage files; anyone using this
   same Chrome profile can still trigger auto-login through the extension. */
function _openVault() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('bara-vault', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function _vaultKey() {
  const db = await _openVault();
  const get = () => new Promise((res, rej) => {
    const r = db.transaction('keys').objectStore('keys').get('main');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  let key = await get();
  if (!key) {
    key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await new Promise((res, rej) => {
      const tx = db.transaction('keys', 'readwrite');
      tx.objectStore('keys').put(key, 'main');
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }
  return key;
}
const _b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const _unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function saveCredentials(username, password) {
  const key = await _vaultKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(password));
  await chrome.storage.local.set({ cred: { username, iv: _b64(iv), data: _b64(data), savedAt: Date.now() } });
  await chrome.storage.session.remove('loginFail');
}
async function loadCredentials() {
  const { cred } = await chrome.storage.local.get('cred');
  if (!cred) return null;
  try {
    const key = await _vaultKey();
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: _unb64(cred.iv) }, key, _unb64(cred.data));
    return { username: cred.username, password: new TextDecoder().decode(plain), savedAt: cred.savedAt };
  } catch (e) {
    return null; // key lost (e.g. extension reinstalled) → user must re-enter
  }
}
async function clearCredentials() {
  await chrome.storage.local.remove('cred');
  await chrome.storage.session.remove('loginFail');
}

/* ---------- Rekening invoice ----------
   Number and holder are encrypted with the same vault key. Only background.js calls these,
   so the popup receives a masked number and the full one is used just for copying the invoice. */
const maskNumber = (n) => '*'.repeat(Math.max(0, n.length - 4)) + n.slice(-4);

async function saveAccount(number, name) {
  const key = await _vaultKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key,
    new TextEncoder().encode(JSON.stringify({ number, name })));
  await chrome.storage.local.set({ payAccount: { iv: _b64(iv), data: _b64(data) } });
  await chrome.storage.local.remove(['payNumber', 'payName']);
}
async function loadAccount() {
  const st = await chrome.storage.local.get(['payAccount', 'payNumber', 'payName']);
  if (!st.payAccount) {
    if (!st.payNumber || !st.payName) return null;
    await saveAccount(st.payNumber, st.payName); // unencrypted entry from an earlier build
    return { number: st.payNumber, name: st.payName };
  }
  try {
    const key = await _vaultKey();
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: _unb64(st.payAccount.iv) }, key, _unb64(st.payAccount.data));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch (e) {
    return null; // key lost → user must re-enter
  }
}
function clearAccount() {
  return chrome.storage.local.remove(['payAccount', 'payNumber', 'payName']);
}
