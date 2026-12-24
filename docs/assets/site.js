'use strict';
const en = document.documentElement.lang === 'en';

/* Tautan unduhan langsung ke .zip dan .crx rilis terbaru. Tanpa jaringan, tautan tetap menuju halaman Releases. */
fetch('https://api.github.com/repos/heisyoga/bara-helper/releases/latest').then((r) => (r.ok ? r.json() : null)).then((rel) => {
  if (!rel) return;
  for (const type of ['zip', 'crx']) {
    const file = (rel.assets || []).find((a) => a.name.endsWith(`.${type}`));
    if (!file || !file.browser_download_url.startsWith('https://github.com/heisyoga/bara-helper/')) continue;
    document.querySelectorAll(`[data-${type}]`).forEach((a) => { a.href = file.browser_download_url; });
  }
  document.querySelectorAll('[data-version]').forEach((p) => { p.textContent = `${en ? 'Version' : 'Versi'} ${rel.tag_name.replace(/^v/, '')}`; });
}).catch(() => {});

/* Tiga lapangan di halaman utama: merah menyusut sesuai sisa waktu main. Jadwal contoh, dalam menit. */
const clock = document.getElementById('clock');
if (clock) {
  const plan = [
    [[1080, 1200, 'PB Contoh'], [1200, 1320, 'Tim Garuda']],
    [[1140, 1260, 'Budi']],
    [[1080, 1140, 'Sari'], [1260, 1320, 'Rina']]
  ];
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`;
  const span = (m) => [m >= 60 ? `${Math.floor(m / 60)} ${en ? 'hr' : 'jam'}` : '', m % 60 ? `${m % 60} ${en ? 'min' : 'menit'}` : ''].filter(Boolean).join(' ');
  const courts = [...document.querySelectorAll('.court')];
  const draw = () => {
    const now = Number(clock.value);
    let busy = 0;
    courts.forEach((el, i) => {
      const cur = plan[i].find(([s, e]) => now >= s && now < e);
      const next = plan[i].find(([s]) => s > now);
      const part = cur ? (cur[1] - now) / (cur[1] - cur[0]) : 0;
      if (cur) busy++;
      const left = el.querySelector('.left');
      left.setAttribute('height', 13.4 * part);
      left.setAttribute('y', 13.4 * (1 - part));
      const [who, info] = el.querySelectorAll('p');
      who.textContent = cur ? cur[2] : en ? 'Free' : 'Kosong';
      info.textContent = cur ? (en ? `${span(cur[1] - now)} left` : `Sisa ${span(cur[1] - now)}`)
        : next ? `${en ? 'Next' : 'Berikutnya'} ${hm(next[0])}` : en ? 'No more bookings' : 'Tidak ada booking lagi';
    });
    document.getElementById('now').textContent = hm(now);
    clock.setAttribute('aria-valuetext', hm(now));
    document.getElementById('busy').textContent = `${busy}/3`;
  };
  clock.addEventListener('input', draw);
  draw();
}

/* Panduan: tandai bagian yang sedang dibaca */
const links = [...document.querySelectorAll('.toc a')];
if (links.length) {
  const heads = links.map((a) => document.querySelector(a.hash));
  const mark = () => {
    let i = heads.findLastIndex((h) => h.getBoundingClientRect().top < 160);
    if (innerHeight + scrollY >= document.body.scrollHeight - 4) i = heads.length - 1;
    links.forEach((a, n) => { a.classList.toggle('on', n === i); });
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
  const menu = document.querySelector('.toc-m');
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.open = false; });
}
