'use strict';

const BASE = 'https://barabadminton.com';
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
  'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTHS_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const $ = (id) => document.getElementById(id);
const els = {
  tiles: $('tiles'), prev: $('prevWeek'), next: $('nextWeek'), todayBtn: $('todayBtn'),
  selectedLabel: $('selectedLabel'), relativeLabel: $('relativeLabel'), dateInput: $('dateInput'),
  staffChips: $('staffChips'), staffPreview: $('staffPreview'),
  staffList: $('staffList'), staffNew: $('staffNew'), staffAdd: $('staffAdd'),
  merge: $('mergeSlots'),
  btn: $('generateBtn'), status: $('status'),
  result: $('resultCard'), summary: $('summary'), output: $('output'),
  copy: $('copyBtn'), toast: $('toast'),
  tabReport: $('tabReport'), tabLive: $('tabLive'), viewReport: $('viewReport'), viewLive: $('viewLive'),
  heroEyebrow: $('heroEyebrow'), heroTitle: $('heroTitle'), heroSub: $('heroSub'), refreshBtn: $('refreshBtn'),
  liveTime: $('liveTime'), liveDate: $('liveDate'), liveSummary: $('liveSummary'), liveUpdated: $('liveUpdated'),
  courtList: $('courtList'), liveStatus: $('liveStatus'),
  tabSettings: $('tabSettings'), viewSettings: $('viewSettings'),
  autoLogin: $('autoLogin'), loginUser: $('loginUser'), loginPass: $('loginPass'), pwToggle: $('pwToggle'),
  credState: $('credState'), credSave: $('credSave'), credClear: $('credClear'),
  payNumber: $('payNumber'), payName: $('payName'), payState: $('payState'),
  paySave: $('paySave'), payClear: $('payClear'),
  updateBanner: $('updateBanner'), updateBannerText: $('updateBannerText'), updateOpen: $('updateOpen'),
  updateCard: $('updateCard'), updateVersion: $('updateVersion'), updateState: $('updateState'),
  updateSteps: $('updateSteps'), updateList: $('updateList'), updateDownload: $('updateDownload'),
  updatePage: $('updatePage'), updateCheck: $('updateCheck'),
  waBtn: $('waBtn'), remindEnabled: $('remindEnabled'), remindMinutes: $('remindMinutes'),
  voiceEnabled: $('voiceEnabled'), badgeEnabled: $('badgeEnabled'),
  startEnabled: $('startEnabled'), startMinutes: $('startMinutes'),
  testVoiceEnd: $('testVoiceEnd'), testVoiceStart: $('testVoiceStart')
};

/* ---------- date helpers (local time only) ---------- */
const pad = (n) => String(n).padStart(2, '0');
const toIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfToday = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const reportLabel = (d) => longLabelId(d); // "Rabu, 16 Desember 2026"
const longLabelId = (d) => `${DAYS_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;

/* ---------- date picker state (defaults to today on every open) ---------- */
const state = { selected: startOfToday(), weekStart: startOfToday() };

function relativeText(d) {
  const diff = Math.round((d - startOfToday()) / 86400000);
  if (diff === 0) return 'Hari ini';
  if (diff === -1) return 'Kemarin';
  if (diff === 1) return 'Besok';
  return diff < 0 ? `${-diff} hari yang lalu` : `${diff} hari lagi`;
}

function renderDates() {
  const todayIso = toIso(startOfToday());
  const selIso = toIso(state.selected);
  els.tiles.textContent = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(state.weekStart, i);
    const iso = toIso(d);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile' + (iso === selIso ? ' active' : '') + (iso === todayIso ? ' is-today' : '');
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', String(iso === selIso));
    b.title = longLabelId(d);
    b.innerHTML = `<span class="d">${DAYS_SHORT[d.getDay()]}</span><span class="n">${d.getDate()}</span><span class="m">${MONTHS_ID_SHORT[d.getMonth()]}</span>`;
    b.addEventListener('click', () => selectDate(d, false));
    els.tiles.appendChild(b);
  }
  els.selectedLabel.textContent = longLabelId(state.selected);
  els.relativeLabel.textContent = relativeText(state.selected);
  els.dateInput.value = selIso;
}

function selectDate(d, moveWeek) {
  state.selected = d;
  if (moveWeek) state.weekStart = d;
  renderDates();
  if (typeof fetchFor === 'function' && els.merge) fetchFor(d);
}

/* ---------- preferences ---------- */
async function loadPrefs() {
  const p = await chrome.storage.local.get(['mergeSlots']);
  els.merge.checked = p.mergeSlots ?? true;
  await loadStaff();
}
function savePrefs() {
  chrome.storage.local.set({
    mergeSlots: els.merge.checked
  });
}

/* ---------- Petugas: JSON list (seeded from petugas.json) + multi-select in pick order ---------- */
const staff = { list: [], selected: [] };
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function loadStaff() {
  const st = await chrome.storage.local.get(['staffList', 'staffSelected', 'petugas1', 'petugas2']);
  let list = Array.isArray(st.staffList) ? st.staffList : null;
  if (!list) {
    try { list = (await (await fetch(chrome.runtime.getURL('petugas.json'))).json()).petugas || []; }
    catch { list = []; }
  }
  let selected = Array.isArray(st.staffSelected) ? st.staffSelected : null;
  if (!selected) { // migrate the old two text fields
    selected = [st.petugas1, st.petugas2].map((x) => (x || '').trim()).filter(Boolean);
    for (const n of selected) if (!list.some((x) => sameName(x, n))) list.push(n);
  }
  staff.list = list;
  staff.selected = selected.filter((n) => list.some((x) => sameName(x, n)));
  await saveStaff();
  renderStaff();
}
function saveStaff() {
  return chrome.storage.local.set({ staffList: staff.list, staffSelected: staff.selected });
}
const staffText = () => staff.selected.join(' x ');

function renderStaff() {
  // chips on the report tab
  els.staffChips.textContent = '';
  if (!staff.list.length) {
    const p = document.createElement('p');
    p.className = 'chips-empty';
    p.textContent = 'Belum ada nama. Tambahkan di tab Pengaturan.';
    els.staffChips.appendChild(p);
  }
  for (const name of staff.list) {
    const idx = staff.selected.findIndex((n) => sameName(n, name));
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (idx >= 0 ? ' on' : '');
    b.setAttribute('aria-pressed', String(idx >= 0));
    if (idx >= 0) {
      const o = document.createElement('span'); o.className = 'ord'; o.textContent = String(idx + 1);
      b.appendChild(o);
    }
    b.appendChild(document.createTextNode(name));
    b.addEventListener('click', () => toggleStaff(name));
    els.staffChips.appendChild(b);
  }
  els.staffPreview.innerHTML = staff.selected.length
    ? `Petugas: <b>${esc(staffText())}</b>`
    : 'Klik nama yang bertugas (urutan klik = urutan di laporan).';

  // list on the settings tab
  els.staffList.textContent = '';
  for (const name of staff.list) {
    const li = document.createElement('li');
    const span = document.createElement('span'); span.textContent = name;
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'del'; del.textContent = '×';
    del.title = `Hapus ${name}`; del.setAttribute('aria-label', `Hapus ${name}`);
    del.addEventListener('click', () => removeStaff(name));
    li.append(span, del);
    els.staffList.appendChild(li);
  }
}

async function toggleStaff(name) {
  const i = staff.selected.findIndex((n) => sameName(n, name));
  if (i >= 0) staff.selected.splice(i, 1); else staff.selected.push(name);
  await saveStaff();
  renderStaff();
  refreshReportStaffLine();
}
async function addStaff() {
  const name = els.staffNew.value.replace(/\s+/g, ' ').trim();
  if (!name) return;
  if (staff.list.some((x) => sameName(x, name))) { showToast(`${name} sudah ada`); return; }
  staff.list.push(name);
  els.staffNew.value = '';
  await saveStaff();
  renderStaff();
  showToast(`${name} ditambahkan`);
}
async function removeStaff(name) {
  staff.list = staff.list.filter((x) => !sameName(x, name));
  staff.selected = staff.selected.filter((x) => !sameName(x, name));
  await saveStaff();
  renderStaff();
  refreshReportStaffLine();
}
// Keep an already generated report in sync when petugas change
function refreshReportStaffLine() {
  if (els.result.hidden || !els.output.value) return;
  els.output.value = els.output.value.replace(/^Petugas:.*$/m, `Petugas: ${staffText()}`);
}

/* ---------- UI helpers ---------- */
function setStatus(msg, isError = false) {
  els.status.textContent = msg || '';
  els.status.classList.toggle('error', isError);
}
function setLoading(on) {
  els.btn.disabled = on;
  els.btn.classList.toggle('loading', on);
}
function showToast(text) {
  els.toast.textContent = text;
  els.toast.classList.add('show');
  setTimeout(() => els.toast.classList.remove('show'), 1400);
}

async function collectViaTab(targetIso) {
  // Fallback: run the same requests inside a logged-in admin tab
  let [tab] = await chrome.tabs.query({ url: BASE + '/admin/*' });
  let opened = false;
  if (!tab) {
    tab = await chrome.tabs.create({ url: BASE + '/admin/reservasi/cek-jadwal', active: false });
    opened = true;
    await new Promise((resolve) => {
      const done = (id, info) => { if (id === tab.id && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(done); resolve(); } };
      chrome.tabs.onUpdated.addListener(done);
      setTimeout(resolve, 15000);
    });
  }
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id }, func: collectBookings, args: [BASE, targetIso]
  });
  if (opened) chrome.tabs.remove(tab.id).catch(() => {});
  return result;
}

let preferTab = false; // remembers if direct requests didn't carry the session
async function collect(targetIso) {
  let r = await collectRaw(targetIso);
  if (r && r.error === 'LOGIN') {
    // Session expired → ask the background worker to log in automatically, then retry once
    const login = await chrome.runtime.sendMessage({ type: 'autoLogin' }).catch(() => null);
    if (login && login.ok) {
      preferTab = false;
      r = await collectRaw(targetIso);
    } else {
      r.loginReason = login ? login.reason : 'NOCRED';
    }
  }
  return r;
}

function loginErrorText(r) {
  switch (r.loginReason) {
    case 'FAILED':
    case 'COOLDOWN':
      return 'Login otomatis gagal. Periksa username/password di tab Pengaturan, lalu simpan ulang.';
    case 'NOFORM':
      return 'Form login tidak dikenali. Silakan login manual di barabadminton.com.';
    case 'OFF':
    case 'NOCRED':
    default:
      return 'Sesi admin habis. Isi login di tab Pengaturan agar bisa login otomatis, atau login manual.';
  }
}

async function collectRaw(targetIso) {
  if (!preferTab) {
    const r = await collectBookings(BASE, targetIso);
    if (!r.error) return r;
    if (r.error !== 'LOGIN' && r.error !== 'NETWORK') return r;
    preferTab = true;
  }
  return collectViaTab(targetIso);
}

/* Prefetch: start loading as soon as a date is chosen, so the button is instant */
const cache = new Map(); // key → { at, promise }
function fetchFor(date) {
  const key = toIso(date);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 60000) return hit.promise;
  const promise = collect(toIso(date)).catch((e) => ({ error: e.message || String(e) }));
  cache.set(key, { at: Date.now(), promise });
  promise.then((r) => { if (r && r.error) cache.delete(key); });
  return promise;
}

/* ---------- report building ---------- */
const fmtTime = (min) => `${pad(Math.floor(min / 60))}.${pad(min % 60)}`;

function buildBookings(slots, merge) {
  const sorted = [...slots].sort((a, b) => a.line - b.line || a.start - b.start);
  const out = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (merge && last && last.line === s.line && last.end === s.start &&
        last.name.toLowerCase() === s.name.toLowerCase()) {
      last.end = s.end;
    } else {
      out.push({ ...s });
    }
  }
  return out.sort((a, b) => a.start - b.start || a.line - b.line);
}

function buildReport(bookings, dateLabel) {
  const petugas = staffText();
  const lines = [
    `Petugas: ${petugas}`,
    'Format laporan harian:',
    '',
    `Hari/tgl: ${dateLabel}`,
    'Bookingan:',
    '',
    '👇👇👇',
    ''
  ];
  if (!bookings.length) {
    lines.push('Tidak ada bookingan.');
  } else {
    bookings.forEach((b, i) => {
      lines.push(`Nama: ${b.name}`);
      lines.push(`Jam: ${fmtTime(b.start)}-${fmtTime(b.end)}`);
      lines.push(`Line: ${b.line}`);
      if (i < bookings.length - 1) lines.push('');
    });
  }
  return lines.join('\n');
}


/* ---------- Live Lapangan: berlangsung & berikutnya per line ---------- */
const live = { data: null, fetchedAt: 0, tickTimer: null, pollTimer: null, loading: false };
const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
function fmtDuration(min) {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60), r = m % 60;
  if (h && r) return `${h} jam ${r} menit`;
  return h ? `${h} jam` : `${r} menit`;
}
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function loadLive(silent) {
  if (live.loading) return;
  live.loading = true;
  if (!silent) els.liveStatus.textContent = 'Mengambil jadwal hari ini…';
  els.liveStatus.classList.remove('error');
  const r = await collect(toIso(startOfToday())).catch((e) => ({ error: e.message || String(e) }));
  live.loading = false;
  if (r.error) {
    els.liveStatus.textContent = r.error === 'LOGIN'
      ? loginErrorText(r)
      : r.error === 'NETWORK' ? 'Tidak bisa terhubung ke barabadminton.com.' : r.error;
    els.liveStatus.classList.add('error');
    return;
  }
  live.data = r;
  live.fetchedAt = Date.now();
  els.liveStatus.textContent = '';
  renderLive();
}

function renderLive() {
  const now = new Date();
  els.liveTime.textContent = `${pad(now.getHours())}.${pad(now.getMinutes())}`;
  els.liveDate.textContent = longLabelId(now);
  if (!live.data) return;
  const t = nowMinutes();
  const blocks = buildBookings(live.data.slots, true); // always merge for live
  const lines = live.data.courts.length
    ? live.data.courts
    : [...new Set(blocks.map((b) => b.line))].sort((a, b) => a - b).map((line) => ({ line, kode: '', nama: '' }));

  let busy = 0;
  els.courtList.textContent = '';
  for (const c of lines) {
    const mine = blocks.filter((b) => b.line === c.line).sort((a, b) => a.start - b.start);
    const cur = mine.find((b) => b.start <= t && t < b.end);
    const next = mine.find((b) => b.start >= (cur ? cur.end : t)) || null;
    if (cur) busy++;

    let pillCls = 'free', pillTxt = 'Kosong';
    if (cur) { pillCls = 'busy'; pillTxt = 'Dipakai'; }
    else if (next && next.start - t <= remind.startMinutes) { pillCls = 'soon'; pillTxt = 'Segera dipakai'; }

    const card = document.createElement('article');
    card.className = 'court ' + (cur ? 'busy' : 'free');
    const sub = [c.kode, c.nama].filter(Boolean).join(' · ');
    let html = `<div class="court-head"><div><p class="court-name">Line ${c.line}</p>${sub ? `<p class="court-code">${esc(sub)}</p>` : ''}</div><span class="pill ${pillCls}">${pillTxt}</span></div>`;

    if (cur) {
      const pct = Math.min(100, Math.max(0, ((t - cur.start) / (cur.end - cur.start)) * 100));
      html += `<div class="slot now"><p class="slot-label">Sedang berlangsung</p>
        <div class="slot-row"><p class="slot-name">${esc(cur.name)}</p><span class="slot-time">${fmtTime(cur.start)}–${fmtTime(cur.end)}</span></div>
        <div class="progress"><span style="width:${pct.toFixed(1)}%"></span></div>
        <p class="slot-note">Sisa ${fmtDuration(cur.end - t)}</p></div>`;
    } else {
      html += `<div class="slot now"><p class="slot-label">Sedang berlangsung</p><p class="slot-empty">Tidak ada yang main.</p></div>`;
    }

    if (next) {
      const gap = next.start - t;
      const when = gap <= 0.5 ? 'Mulai sekarang'
        : !cur && gap <= remind.startMinutes ? `Lapangan akan dipakai ${fmtDuration(gap)} lagi`
        : `Mulai ${fmtDuration(gap)} lagi`;
      html += `<div class="slot"><p class="slot-label">Berikutnya</p>
        <div class="slot-row"><p class="slot-name">${esc(next.name)}</p><span class="slot-time">${fmtTime(next.start)}–${fmtTime(next.end)}</span></div>
        <p class="slot-note">${when}</p></div>`;
    } else {
      html += `<div class="slot"><p class="slot-label">Berikutnya</p><p class="slot-empty">Tidak ada booking lagi hari ini.</p></div>`;
    }
    card.innerHTML = html;
    els.courtList.appendChild(card);
  }
  els.liveSummary.textContent = `${busy} dari ${lines.length} line dipakai`;
  const ago = Math.round((Date.now() - live.fetchedAt) / 60000);
  els.liveUpdated.textContent = ago < 1 ? 'Diperbarui barusan' : `Diperbarui ${ago} menit lalu`;
}

function startLive() {
  renderLive();
  if (!live.data || Date.now() - live.fetchedAt > 60000) loadLive(!!live.data);
  clearInterval(live.tickTimer); clearInterval(live.pollTimer);
  live.tickTimer = setInterval(renderLive, 15000);          // countdowns & progress
  live.pollTimer = setInterval(() => loadLive(true), 60000); // fresh data every minute
}
function stopLive() { clearInterval(live.tickTimer); clearInterval(live.pollTimer); }

const HERO = {
  report: ['Reservasi', 'Laporan Bookingan', 'Teks laporan harian dari Cek Jadwal.'],
  live: ['Monitoring', 'Live Lapangan', 'Booking berlangsung & berikutnya tiap line.'],
  settings: ['Extension', 'Pengaturan', 'Petugas, login otomatis & pengingat.']
};
function switchView(view) {
  if (!HERO[view]) view = 'report';
  const tabs = { report: els.tabReport, live: els.tabLive, settings: els.tabSettings };
  const views = { report: els.viewReport, live: els.viewLive, settings: els.viewSettings };
  for (const k of Object.keys(tabs)) {
    tabs[k].classList.toggle('active', k === view);
    tabs[k].setAttribute('aria-selected', String(k === view));
    views[k].hidden = k !== view;
  }
  els.todayBtn.hidden = view !== 'report';
  els.refreshBtn.hidden = view !== 'live';
  [els.heroEyebrow.textContent, els.heroTitle.textContent, els.heroSub.textContent] = HERO[view];
  chrome.storage.local.set({ lastView: view });
  if (view === 'live') startLive(); else stopLive();
}

/* ---------- rekening untuk invoice (dipakai invoice-content.js) ---------- */
async function loadPay() {
  const info = await chrome.runtime.sendMessage({ type: 'accountInfo' }).catch(() => null);
  els.payNumber.value = '';
  els.payNumber.placeholder = info ? `${info.masked} (tersimpan)` : 'nomor rekening';
  els.payName.value = info ? info.name : '';
  els.payState.className = 'cred-state' + (info ? ' ok' : '');
  els.payState.textContent = info ? 'Tersimpan terenkripsi.' : 'Belum diisi. Invoice belum bisa dibuat.';
}
async function savePay() {
  const number = els.payNumber.value.replace(/[\s.-]/g, '');
  const name = els.payName.value.trim();
  const saved = els.payState.classList.contains('ok');
  if (!number && !saved) { showToast('Isi nomor rekening dulu'); return; }
  if (number && !/^\d{8,20}$/.test(number)) { showToast('Nomor rekening harus 8-20 angka'); return; }
  if (!name) { showToast('Isi nama pemilik dulu'); return; }
  const res = await chrome.runtime.sendMessage({ type: 'saveAccount', number, name });
  if (!res || !res.ok) { showToast('Rekening gagal disimpan'); return; }
  await loadPay();
  showToast('Rekening disimpan');
}
async function clearPay() {
  await chrome.runtime.sendMessage({ type: 'clearAccount' });
  await loadPay();
  showToast('Rekening dihapus');
}

/* ---------- auto-login credentials UI ---------- */
async function renderCredState() {
  const { cred } = await chrome.storage.local.get('cred');
  const { loginFail } = await chrome.storage.session.get('loginFail');
  els.loginPass.value = '';
  if (!cred) {
    els.loginUser.value = '';
    els.loginPass.placeholder = 'password admin';
    els.credState.className = 'cred-state';
    els.credState.textContent = 'Belum ada login tersimpan.';
    return;
  }
  els.loginUser.value = cred.username;
  els.loginPass.placeholder = '•••••••• (tersimpan)';
  if (loginFail && loginFail.savedAt === cred.savedAt) {
    els.credState.className = 'cred-state err';
    els.credState.textContent = 'Login terakhir gagal — perbaiki password lalu simpan ulang.';
  } else {
    els.credState.className = 'cred-state ok';
    els.credState.textContent = `Tersimpan terenkripsi untuk "${cred.username}".`;
  }
}
async function saveCred() {
  const u = els.loginUser.value.trim();
  const p = els.loginPass.value;
  const { cred } = await chrome.storage.local.get('cred');
  if (!u) { showToast('Isi username dulu'); return; }
  if (!p && !(cred && cred.username === u)) { showToast('Isi password dulu'); return; }
  if (p) await saveCredentials(u, p);
  else { // username unchanged, keep stored password but clear failure flag
    await chrome.storage.session.remove('loginFail');
  }
  await renderCredState();
  showToast('Login disimpan');
  chrome.runtime.sendMessage({ type: 'tick' }).catch(() => {});
}
async function clearCred() {
  await clearCredentials();
  await renderCredState();
  showToast('Login dihapus');
}

/* ---------- pembaruan (logika cek ada di update.js) ---------- */
let updateUrl = '';
async function renderUpdate(info) {
  const current = chrome.runtime.getManifest().version;
  const available = hasUpdate(info);
  els.updateVersion.textContent = `Versi ${current}`;
  els.updateBanner.hidden = !available;
  els.updateSteps.hidden = !available;
  els.updateState.className = 'cred-state' + (info.failed ? ' err' : available ? '' : ' ok');
  els.updateState.textContent = info.failed ? 'Tidak bisa mengecek versi baru. Periksa koneksi, lalu coba lagi.'
    : available ? `Versi ${info.latest} tersedia.` : 'Sudah versi terbaru.';
  if (!available) return;
  els.updateBannerText.textContent = `Versi ${info.latest} tersedia`;
  // "development" = Load unpacked. The manifest key fixes the ID, so any new folder replaces the old version
  const unpacked = (await chrome.management.getSelf()).installType === 'development';
  updateUrl = (unpacked ? info.zip : info.crx) || info.page;
  const steps = unpacked
    ? ['Unduh berkas .zip, lalu ekstrak ke folder tetap.', 'Klik Buka Extensions, lalu Load unpacked.', 'Pilih folder yang baru. Versi lama otomatis diganti.']
    : ['Klik Unduh.', 'Setujui pemasangan yang muncul.', 'Muat ulang tab admin yang masih terbuka.'];
  els.updateList.replaceChildren(...steps.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  els.updatePage.hidden = !unpacked;
}
async function checkUpdateNow() {
  els.updateCheck.disabled = true;
  els.updateState.className = 'cred-state';
  els.updateState.textContent = 'Mengecek versi baru…';
  try { await renderUpdate(await checkForUpdate(true)); } finally { els.updateCheck.disabled = false; }
}

/* ---------- main ---------- */
async function generate() {
  savePrefs();
  setLoading(true);
  const target = state.selected;
  setStatus(`Mengambil jadwal ${longLabelId(target)}…`);
  const t0 = performance.now();
  try {
    const result = await fetchFor(target);
    cache.delete(toIso(target)); // next press always gets fresh data
    if (!result) throw new Error('Tidak ada data yang terbaca.');
    if (result.error === 'LOGIN') throw new Error(loginErrorText(result));
    if (result.error === 'NETWORK') throw new Error('Tidak bisa terhubung ke barabadminton.com.');
    if (result.error) throw new Error(result.error);

    const bookings = buildBookings(result.slots, els.merge.checked);
    els.output.value = buildReport(bookings, reportLabel(target));
    const minutes = bookings.reduce((n, b) => n + (b.end - b.start), 0);
    const hours = Math.round((minutes / 60) * 10) / 10;
    els.summary.textContent = `${bookings.length} booking · ${hours} jam`;
    els.result.hidden = false;
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    const missingNote = result.slots.some((s) => s.waraNoNote);
    setStatus(missingNote
      ? 'Ada booking CV Wara Jaya tanpa catatan admin — nama asli dipakai.'
      : `Selesai dalam ${secs} detik.`);
    els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    setStatus(err.message || String(err), true);
  } finally {
    setLoading(false);
  }
}

/* ---------- WhatsApp: reuse an open WhatsApp Web tab WITHOUT reloading it ---------- */
async function sendToWhatsApp() {
  const text = els.output.value.trim();
  if (!text) return;
  try { await navigator.clipboard.writeText(text); } catch { /* clipboard is only a backup */ }
  const [tab] = await chrome.tabs.query({ url: 'https://web.whatsapp.com/*' });

  if (!tab) {
    // No WhatsApp tab yet → open one with WhatsApp's own chat picker and the text pre-filled
    await chrome.tabs.create({ url: 'https://web.whatsapp.com/send?text=' + encodeURIComponent(text), active: true });
    return;
  }

  // Existing tab → inject the picker panel first (popup closes once the tab gets focus), then focus it
  const { waLastChat = '' } = await chrome.storage.local.get('waLastChat');
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: baraWaCompose, args: [text, waLastChat] });
  } catch (e) {
    showToast('Izinkan akses ke WhatsApp Web di chrome://extensions, lalu coba lagi.');
    throw new Error('Tidak bisa membuka panel di tab WhatsApp. Teks sudah disalin — tempel manual dengan Ctrl+V.');
  }
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

/* ---------- reminder settings (used by background.js) ---------- */
const REMIND_DEFAULTS = {
  remindEnabled: true, remindMinutes: 10, startEnabled: true, startMinutes: 5, voiceEnabled: true, badgeEnabled: true
};
const remind = { ...REMIND_DEFAULTS };
function syncReminderDisabled() {
  els.remindMinutes.disabled = !els.remindEnabled.checked;
  els.startMinutes.disabled = !els.startEnabled.checked;
  els.voiceEnabled.disabled = !els.remindEnabled.checked && !els.startEnabled.checked;
}
async function loadReminderSettings() {
  Object.assign(remind, REMIND_DEFAULTS, await chrome.storage.local.get(Object.keys(REMIND_DEFAULTS)));
  els.remindEnabled.checked = remind.remindEnabled;
  els.remindMinutes.value = String(remind.remindMinutes);
  els.startEnabled.checked = remind.startEnabled;
  els.startMinutes.value = String(remind.startMinutes);
  els.voiceEnabled.checked = remind.voiceEnabled;
  els.badgeEnabled.checked = remind.badgeEnabled;
  syncReminderDisabled();
}
async function saveReminderSettings() {
  Object.assign(remind, {
    remindEnabled: els.remindEnabled.checked,
    remindMinutes: Number(els.remindMinutes.value),
    startEnabled: els.startEnabled.checked,
    startMinutes: Number(els.startMinutes.value),
    voiceEnabled: els.voiceEnabled.checked,
    badgeEnabled: els.badgeEnabled.checked
  });
  await chrome.storage.local.set(remind);
  syncReminderDisabled();
  if (!els.viewLive.hidden) renderLive();
  chrome.runtime.sendMessage({ type: 'tick' }).catch(() => {});
}

async function copyOutput() {
  try {
    await navigator.clipboard.writeText(els.output.value);
  } catch {
    els.output.select();
    document.execCommand('copy');
  }
  showToast('Laporan disalin');
}

document.addEventListener('DOMContentLoaded', async () => {
  renderDates();
  await loadPrefs();
  fetchFor(state.selected); // warm up today's data while the user fills in names
  els.staffAdd.addEventListener('click', () => addStaff());
  els.staffNew.addEventListener('keydown', (e) => { if (e.key === 'Enter') addStaff(); });
  els.merge.addEventListener('change', savePrefs);
  els.prev.addEventListener('click', () => { state.weekStart = addDays(state.weekStart, -7); renderDates(); });
  els.next.addEventListener('click', () => { state.weekStart = addDays(state.weekStart, 7); renderDates(); });
  els.todayBtn.addEventListener('click', () => selectDate(startOfToday(), true));
  els.dateInput.addEventListener('change', () => {
    if (els.dateInput.value) selectDate(fromIso(els.dateInput.value), true);
  });
  els.btn.addEventListener('click', generate);
  els.copy.addEventListener('click', copyOutput);
  els.waBtn.addEventListener('click', () => sendToWhatsApp().catch((e) => setStatus(e.message || String(e), true)));
  await loadReminderSettings();
  [els.remindEnabled, els.remindMinutes, els.startEnabled, els.startMinutes, els.voiceEnabled, els.badgeEnabled]
    .forEach((i) => i.addEventListener('change', saveReminderSettings));
  els.testVoiceEnd.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'testVoice', kind: 'end' }).catch(() => {});
    showToast('Memutar contoh: waktu habis…');
  });
  els.testVoiceStart.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'testVoice', kind: 'start' }).catch(() => {});
    showToast('Memutar contoh: akan dipakai…');
  });
  chrome.runtime.sendMessage({ type: 'tick' }).catch(() => {}); // refresh badge
  els.tabReport.addEventListener('click', () => switchView('report'));
  els.tabLive.addEventListener('click', () => switchView('live'));
  els.tabSettings.addEventListener('click', () => switchView('settings'));
  const { autoLogin = true } = await chrome.storage.local.get('autoLogin');
  els.autoLogin.checked = autoLogin;
  els.autoLogin.addEventListener('change', () => chrome.storage.local.set({ autoLogin: els.autoLogin.checked }));
  await loadPay();
  els.paySave.addEventListener('click', () => savePay().catch((e) => showToast(String(e.message || e))));
  els.payClear.addEventListener('click', () => clearPay().catch((e) => showToast(String(e.message || e))));
  await renderCredState();
  els.credSave.addEventListener('click', () => saveCred().catch((e) => showToast(String(e.message || e))));
  els.credClear.addEventListener('click', clearCred);
  els.pwToggle.addEventListener('click', () => {
    const show = els.loginPass.type === 'password';
    els.loginPass.type = show ? 'text' : 'password';
    els.pwToggle.textContent = show ? 'Tutup' : 'Lihat';
  });
  els.updateCheck.addEventListener('click', checkUpdateNow);
  els.updateDownload.addEventListener('click', () => chrome.tabs.create({ url: updateUrl }));
  els.updatePage.addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions' }));
  els.updateOpen.addEventListener('click', () => { switchView('settings'); els.updateCard.scrollIntoView({ block: 'start' }); });
  checkForUpdate().then(renderUpdate).catch(() => {});
  els.refreshBtn.addEventListener('click', () => loadLive(false));
  const { lastView } = await chrome.storage.local.get('lastView');
  if (lastView && lastView !== 'report') switchView(lastView);
});
