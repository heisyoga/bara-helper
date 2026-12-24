'use strict';
/* Pengecek versi baru. Shared by popup.js and background.js.
   Reads the latest GitHub release (public, no login, no user data sent). It never installs anything:
   browsers do not let an extension replace its own files. */
const UPDATE_API = 'https://api.github.com/repos/heisyoga/bara-helper/releases/latest';
const UPDATE_PREFIX = 'https://github.com/heisyoga/bara-helper/releases/';
const UPDATE_EVERY_MS = 6 * 60 * 60 * 1000;

function isNewerVersion(candidate, current) {
  const a = String(candidate).split('.').map(Number);
  const b = String(current).split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

/* GitHub release JSON → { latest, page, zip, crx }, or null when it is not a usable release */
function parseRelease(rel) {
  const m = rel && String(rel.tag_name || '').match(/^v?(\d+(?:\.\d+){1,3})$/);
  if (!m) return null;
  const safe = (u) => (typeof u === 'string' && u.startsWith(UPDATE_PREFIX) ? u : '');
  const asset = (ext) => safe(((rel.assets || []).find((a) => String(a.name).endsWith(ext)) || {}).browser_download_url);
  return { latest: m[1], page: safe(rel.html_url) || UPDATE_PREFIX + 'latest', zip: asset('.zip'), crx: asset('.crx') };
}

/* Returns the cached result unless it is older than 6 hours or force is set */
async function checkForUpdate(force = false) {
  const { updateInfo = null } = await chrome.storage.local.get('updateInfo');
  if (!force && updateInfo && Date.now() - updateInfo.checkedAt < UPDATE_EVERY_MS) return updateInfo;
  try {
    const res = await fetch(UPDATE_API, { cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(`GitHub membalas ${res.status}`);
    const parsed = parseRelease(await res.json());
    if (!parsed) throw new Error('Rilis tidak dikenali');
    const info = { ...parsed, checkedAt: Date.now() };
    await chrome.storage.local.set({ updateInfo: info });
    return info;
  } catch (e) {
    return { ...(updateInfo || {}), failed: true };
  }
}
const hasUpdate = (info) => !!(info && info.latest && isNewerVersion(info.latest, chrome.runtime.getManifest().version));

if (typeof module !== 'undefined') module.exports = { isNewerVersion, parseRelease };
