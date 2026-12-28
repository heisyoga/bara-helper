'use strict';
/* Background worker: badge "dipakai/total" + pengingat sisa waktu (notifikasi + suara Bahasa Indonesia).
   Read-only: only GET requests to barabadminton.com. */
importScripts('lib.js', 'update.js');

const DEFAULTS = {
  remindEnabled: true,   // pengingat sebelum waktu bermain habis
  remindMinutes: 10,     // ingatkan saat sisa N menit
  startEnabled: true,    // pengingat sebelum lapangan mulai dipakai
  startMinutes: 5,       // ingatkan N menit sebelum mulai
  voiceEnabled: true,    // suara Bahasa Indonesia
  badgeEnabled: true,    // angka di ikon
  autoLogin: true        // login otomatis bila sesi habis (butuh kredensial tersimpan)
};
const TICK = 'bara-tick';
const AT_PREFIX = 'bara-at|';

async function getSettings() {
  return { ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) };
}

/* ---------- data ---------- */
async function fetchToday() {
  const iso = localIsoDate();
  const direct = await collectBookings(BARA_BASE, iso).catch(() => ({ error: 'NETWORK' }));
  if (!direct.error) return direct;
  if (direct.error !== 'LOGIN' && direct.error !== 'NETWORK') return direct;
  // Fallback: an admin tab that is already open (never opens new tabs in the background)
  const [tab] = await chrome.tabs.query({ url: BARA_BASE + '/admin/*' });
  if (!tab) return direct;
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, func: collectBookings, args: [BARA_BASE, iso]
    });
    return result || direct;
  } catch (e) {
    return direct;
  }
}

/* ---------- badge ---------- */
async function setBadge(settings, text, color, title) {
  if (!settings.badgeEnabled) {
    await chrome.action.setBadgeText({ text: '' });
    await chrome.action.setTitle({ title: 'Bara Helper' });
    return;
  }
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
  await chrome.action.setTitle({ title });
}

/* ---------- voice: soft chime + polite Indonesian announcement ---------- */
let idVoiceName = null;
/* Google Bahasa Indonesia first, otherwise the system's Indonesian voice. The browser fills the voice list
   a moment after the worker starts, so wait for it: an early, empty list must not decide the voice. */
async function pickIndonesianVoice() {
  if (idVoiceName !== null) return idVoiceName;
  let id = [];
  for (let i = 0; i < 10; i++) {
    const voices = await new Promise((r) => chrome.tts.getVoices(r));
    id = voices.filter((v) => (v.lang || '').toLowerCase().startsWith('id'));
    const google = id.find((v) => /google/i.test(v.voiceName));
    if (google) return (idVoiceName = google.voiceName);
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!id.length) return ''; // still empty: look again next time
  return (idVoiceName = id[0].voiceName);
}
async function speak(text) {
  const voiceName = await pickIndonesianVoice();
  // slower and a little quieter = calmer, friendlier
  const opts = { lang: 'id-ID', rate: 0.88, pitch: 1.0, volume: 0.9, enqueue: true };
  if (!/google/i.test(voiceName)) {
    chrome.tts.speak(text, voiceName ? { ...opts, voiceName } : opts);
    return;
  }
  // The Google voice needs internet; if it fails, the system voice still announces
  const onEvent = (e) => { if (e.type === 'error') chrome.tts.speak(text, opts); };
  chrome.tts.speak(text, { ...opts, voiceName, onEvent });
}

/* Soft "ding-dong" before speaking (played from an offscreen page, service workers can't play audio) */
async function playChime() {
  try {
    const has = chrome.runtime.getContexts
      ? (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0
      : false;
    if (!has) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Bunyi lembut sebelum pengingat lapangan'
      });
    }
    await chrome.runtime.sendMessage({ type: 'bara-chime' });
  } catch (e) { /* chime is optional */ }
}

/* "PB SUKACITA" → "P B Sukacita" so it is read naturally */
function speakableName(name) {
  return String(name)
    .replace(/\b([A-Z])([A-Z]{3,})\b/g, (_, a, b) => a + b.toLowerCase()) // SUKACITA → Sukacita (not spelled out)
    .replace(/\b(pb|cv)\b/gi, (m) => m.toUpperCase().split('').join(' '));
}
const linesText = (ls) => (ls.length < 2 ? String(ls[0]) : `${ls.slice(0, -1).join(', ')} & ${ls[ls.length - 1]}`);
const linesSpoken = (ls) => (ls.length < 2 ? String(ls[0])
  : ls.length === 2 ? `${ls[0]} dan ${ls[1]}` : `${ls.slice(0, -1).join(', ')}, dan ${ls[ls.length - 1]}`);

function notifyGroup(g) {
  const L = linesText(g.lines);
  const isEnd = g.kind === 'end';
  chrome.notifications.create(`bara-${g.kind}-${Date.now()}-${g.lines.join('')}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: isEnd ? `Lapangan ${L} — sisa ${g.minutes} menit` : `Lapangan ${L} — dipakai ${g.minutes} menit lagi`,
    message: isEnd ? `${g.name} · selesai ${fmtClock(g.end)}` : `${g.name} · mulai ${fmtClock(g.start)}`,
    priority: 2
  });
}
function voiceLine(g) {
  const who = speakableName(g.name);
  const L = linesSpoken(g.lines);
  return g.kind === 'end'
    ? `Permisi, untuk pemain atas nama ${who} di lapangan ${L}, waktu bermain tersisa ${g.minutes} menit. Terima kasih.`
    : `Permisi, untuk pemain atas nama ${who}, lapangan ${L} akan siap digunakan dalam ${g.minutes} menit. Silakan bersiap. Terima kasih.`;
}

/* One notification per group; one chime, then each sentence in turn */
async function announceGroups(groups, settings) {
  if (!groups.length) return;
  groups.forEach(notifyGroup);
  if (!settings.voiceEnabled) return;
  await playChime();
  for (const g of groups) await speak(voiceLine(g));
}

/* Same name + same time (end or start) on several lines → ONE announcement */
function groupBlocks(items, kind, timeKey) {
  const map = new Map();
  for (const it of items) {
    const k = it.name.trim().toLowerCase() + '|' + it[timeKey];
    if (!map.has(k)) map.set(k, { kind, name: it.name, start: it.start, end: it.end, minutes: it.minutes, lines: [] });
    const g = map.get(k);
    g.lines.push(it.line);
    g.minutes = Math.min(g.minutes, it.minutes);
  }
  return [...map.values()].map((g) => ({ ...g, lines: [...new Set(g.lines)].sort((a, b) => a - b) }));
}


/* ---------- Auto login ----------
   Fills the site's own login form in a background tab and submits it, exactly like a manual login.
   Stops after a failed attempt until the credentials are changed, to avoid locking the account. */
const LOGIN_URL = BARA_BASE + '/admin/login';
const FAIL_COOLDOWN_MS = 10 * 60 * 1000;

function fillLoginForm(username, password) {
  const pass = document.querySelector('input[name="password"], input[type="password"]');
  const user = document.querySelector('input[name="username"], input[name="email"], input[type="text"]');
  if (!pass || !user) return 'NOFORM';
  const setVal = (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  setVal(user, username);
  setVal(pass, password);
  const form = pass.form;
  if (!form) return 'NOFORM';
  const btn = form.querySelector('button[type="submit"], input[type="submit"]');
  if (form.requestSubmit) form.requestSubmit(btn || undefined); else form.submit();
  return 'SUBMITTED';
}

function waitForLoad(tabId, timeoutMs = 20000, needNavigation = false) {
  return new Promise((resolve) => {
    let sawLoading = !needNavigation;
    const timer = setTimeout(() => { cleanup(); chrome.tabs.get(tabId).then(resolve, () => resolve(null)); }, timeoutMs);
    function onUpd(id, info, tab) {
      if (id !== tabId) return;
      if (info.status === 'loading') sawLoading = true;
      if (info.status === 'complete' && sawLoading && (tab.url || '').startsWith(BARA_BASE)) { cleanup(); resolve(tab); }
    }
    function onRemoved(id) { if (id === tabId) { cleanup(); resolve(null); } }
    function cleanup() {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpd);
      chrome.tabs.onRemoved.removeListener(onRemoved);
    }
    chrome.tabs.onUpdated.addListener(onUpd);
    chrome.tabs.onRemoved.addListener(onRemoved);
    if (!needNavigation) chrome.tabs.get(tabId).then((t) => {
      if (t.status === 'complete' && (t.url || '').startsWith(BARA_BASE)) { cleanup(); resolve(t); }
    }, () => {});
  });
}

const isLoginUrl = (u) => /\/admin\/login/.test(u || '');

async function doAutoLogin() {
  const settings = await getSettings();
  if (!settings.autoLogin) return { ok: false, reason: 'OFF' };
  const cred = await loadCredentials();
  if (!cred || !cred.username || !cred.password) return { ok: false, reason: 'NOCRED' };

  const { loginFail } = await chrome.storage.session.get('loginFail');
  if (loginFail && loginFail.savedAt === cred.savedAt && Date.now() - loginFail.at < FAIL_COOLDOWN_MS) {
    return { ok: false, reason: 'COOLDOWN' };
  }

  const tab = await chrome.tabs.create({ url: LOGIN_URL, active: false });
  try {
    let t = await waitForLoad(tab.id);
    if (!t) return { ok: false, reason: 'TAB' };
    if (!isLoginUrl(t.url)) return { ok: true, reason: 'ALREADY' }; // session was already valid

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, func: fillLoginForm, args: [cred.username, cred.password]
    });
    if (result !== 'SUBMITTED') return { ok: false, reason: 'NOFORM' };

    t = await waitForLoad(tab.id, 20000, true);
    if (t && !isLoginUrl(t.url)) {
      await chrome.storage.session.remove('loginFail');
      return { ok: true };
    }
    await chrome.storage.session.set({ loginFail: { at: Date.now(), savedAt: cred.savedAt } });
    chrome.notifications.create('bara-login-fail', {
      type: 'basic', iconUrl: 'icons/icon128.png', priority: 2,
      title: 'Login otomatis gagal',
      message: 'Periksa username/password di Pengaturan extension, lalu simpan ulang.'
    });
    return { ok: false, reason: 'FAILED' };
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

let loginInFlight = null;
function autoLogin() {
  if (!loginInFlight) loginInFlight = doAutoLogin().catch((e) => ({ ok: false, reason: String(e) }))
    .finally(() => { loginInFlight = null; });
  return loginInFlight;
}

/* ---------- main tick ---------- */
async function tick() {
  const settings = await getSettings();
  let r = await fetchToday();
  if (r.error === 'LOGIN' && settings.autoLogin) {
    const login = await autoLogin();
    if (login.ok) r = await fetchToday();
  }
  if (r.error) {
    const msg = r.error === 'LOGIN' ? 'Sesi admin habis — login dulu di barabadminton.com' : 'Tidak bisa mengambil jadwal';
    await setBadge(settings, '!', '#6B7280', msg);
    return;
  }

  const now = new Date();
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const blocks = mergeBlocks(r.slots);
  const lines = r.courts.length ? r.courts.map((c) => c.line) : [...new Set(blocks.map((b) => b.line))];
  const current = lines.map((line) => blocks.find((b) => b.line === line && b.start <= t && t < b.end)).filter(Boolean);

  await setBadge(settings, `${current.length}/${lines.length}`,
    current.length ? '#ED1C24' : '#4B5563',
    `${current.length} dari ${lines.length} lapangan dipakai`);

  const iso = localIsoDate(now);
  const { announced = [] } = await chrome.storage.session.get('announced');
  const seen = new Set(announced.filter((k) => k.startsWith(iso)));
  const EPS = 0.05;

  // 1) Waktu bermain hampir habis
  const endDue = [];
  if (settings.remindEnabled) {
    for (const b of current) {
      const left = b.end - t;
      const key = `${iso}|E|${b.line}|${b.end}|${b.name.toLowerCase()}`;
      if (left > 0 && left <= settings.remindMinutes + EPS && !seen.has(key)) {
        seen.add(key);
        endDue.push({ ...b, minutes: Math.max(1, Math.ceil(left - EPS)) });
      }
    }
  }
  // 2) Lapangan akan dipakai
  const startDue = [];
  if (settings.startEnabled) {
    for (const b of blocks) {
      const until = b.start - t;
      const key = `${iso}|S|${b.line}|${b.start}|${b.name.toLowerCase()}`;
      if (until > 0 && until <= settings.startMinutes + EPS && !seen.has(key)) {
        seen.add(key);
        startDue.push({ ...b, minutes: Math.max(1, Math.ceil(until - EPS)) });
      }
    }
  }
  await chrome.storage.session.set({ announced: [...seen] });
  await announceGroups([...groupBlocks(endDue, 'end', 'end'), ...groupBlocks(startDue, 'start', 'start')], settings);

  // Exact alarms so reminders land on time (the 1-minute tick is the safety net)
  await clearExactAlarms();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const times = new Set();
  for (const b of blocks) {
    if (settings.remindEnabled) times.add(b.end - settings.remindMinutes);
    if (settings.startEnabled) times.add(b.start - settings.startMinutes);
  }
  for (const m of times) {
    const at = midnight + m * 60000 + 1000;
    if (at > Date.now()) chrome.alarms.create(`${AT_PREFIX}${m}`, { when: at });
  }
}

async function clearExactAlarms() {
  const all = await chrome.alarms.getAll();
  await Promise.all(all.filter((a) => a.name.startsWith(AT_PREFIX)).map((a) => chrome.alarms.clear(a.name)));
}

let running = null;
function runTick() {
  if (!running) running = tick().catch((e) => console.warn('Bara tick', e)).finally(() => { running = null; });
  return running;
}

function ensureAlarm() {
  chrome.alarms.get(TICK, (a) => { if (!a) chrome.alarms.create(TICK, { periodInMinutes: 1, delayInMinutes: 0.1 }); });
  chrome.alarms.get(UPDATE_ALARM, (a) => { if (!a) chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 360, delayInMinutes: 1 }); });
}

/* ---------- versi baru: cek tiap 6 jam, satu notifikasi per versi ---------- */
const UPDATE_ALARM = 'bara-update';
const UPDATE_NOTE = 'bara-update';
async function announceUpdate() {
  const info = await checkForUpdate();
  if (!hasUpdate(info)) return;
  const { updateNotified } = await chrome.storage.local.get('updateNotified');
  if (updateNotified === info.latest) return;
  await chrome.storage.local.set({ updateNotified: info.latest });
  chrome.notifications.create(UPDATE_NOTE, {
    type: 'basic', iconUrl: 'icons/icon128.png', priority: 1,
    title: `Bara Helper ${info.latest} tersedia`,
    message: 'Klik ikon Bara Helper, lalu buka Pengaturan > Pembaruan.'
  });
}
chrome.notifications.onClicked.addListener(async (id) => {
  if (id !== UPDATE_NOTE) return;
  chrome.notifications.clear(id);
  const { updateInfo } = await chrome.storage.local.get('updateInfo');
  if (updateInfo && updateInfo.page) chrome.tabs.create({ url: updateInfo.page });
});

chrome.runtime.onInstalled.addListener(() => { ensureAlarm(); runTick(); });
chrome.runtime.onStartup.addListener(() => { ensureAlarm(); runTick(); });
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === TICK || a.name.startsWith(AT_PREFIX)) runTick();
  if (a.name === UPDATE_ALARM) announceUpdate().catch((e) => console.warn('Bara update', e));
});
/* S&K for the PDF: the public terms page plus the logo; content scripts on WhatsApp cannot load either */
async function termsSource() {
  const url = `${BARA_BASE}/terms`;
  const [page, logo] = await Promise.all([
    fetch(url, { method: 'GET', credentials: 'omit', cache: 'no-store' }),
    fetch(chrome.runtime.getURL('assets/lockup-dark.png')).then((r) => r.arrayBuffer())
  ]);
  if (!page.ok) return null;
  return { url, html: await page.text(), logo: _b64(logo) };
}
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'tick') { ensureAlarm(); runTick().then(() => sendResponse({ ok: true })); return true; }
  if (msg && msg.type === 'autoLogin') { autoLogin().then(sendResponse); return true; }
  if (msg && msg.type === 'accountInfo') { // popup: masked number only
    loadAccount().then((a) => sendResponse(a ? { masked: maskNumber(a.number), name: a.name } : null), () => sendResponse(null));
    return true;
  }
  if (msg && msg.type === 'getAccount') { // invoice-content.js
    loadAccount().then((a) => sendResponse(a ? { ...a, masked: maskNumber(a.number) } : null), () => sendResponse(null));
    return true;
  }
  if (msg && msg.type === 'getTerms') { // terms-file.js
    termsSource().then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (msg && msg.type === 'saveAccount') {
    (async () => {
      const number = msg.number || ((await loadAccount()) || {}).number;
      if (!number || !msg.name) return { ok: false };
      await saveAccount(number, msg.name);
      return { ok: true };
    })().then(sendResponse, () => sendResponse({ ok: false }));
    return true;
  }
  if (msg && msg.type === 'clearAccount') { clearAccount().then(() => sendResponse({ ok: true })); return true; }
  if (msg && msg.type === 'testVoice') {
    getSettings().then((s) => {
      const demo = msg.kind === 'start'
        ? { kind: 'start', name: 'PB SUKACITA', lines: [2], minutes: s.startMinutes, start: 19 * 60, end: 21 * 60 }
        : { kind: 'end', name: 'Agus', lines: [1, 3], minutes: s.remindMinutes, start: 10 * 60, end: 12 * 60 };
      return announceGroups([demo], { ...s, voiceEnabled: true });
    });
    sendResponse({ ok: true });
  }
  return false;
});
ensureAlarm();
