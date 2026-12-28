'use strict';
/* Invoice: pure logic (parsing + text). No network and no page changes here.
   Used by invoice-content.js on the reservation detail page. */
const BaraInvoice = (() => {
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
    'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  // The site prints English short months ("21 Dec 2026"); Indonesian ones are accepted too
  const MONTH_INDEX = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, mei: 4, jun: 5, jul: 6, aug: 7, agu: 7,
    sep: 8, oct: 9, okt: 9, nov: 10, dec: 11, des: 11
  };
  const pad = (n) => String(n).padStart(2, '0');
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

  /* ---------- parsing ---------- */
  function parseDate(s) {
    const m = String(s).trim().match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{4})$/i);
    const month = m ? MONTH_INDEX[m[2].toLowerCase()] : undefined;
    if (month === undefined) throw new Error(`Tanggal tidak dikenali: "${s}"`);
    return `${m[3]}-${pad(month + 1)}-${pad(m[1])}`;
  }
  function parseTime(s) {
    const m = String(s).trim().match(/^(\d{1,2})[:.](\d{2})/);
    if (!m) throw new Error(`Jam tidak dikenali: "${s}"`);
    return Number(m[1]) * 60 + Number(m[2]);
  }
  function parseRupiah(s) {
    const m = String(s).match(/Rp\s*([\d.]+)/i);
    if (!m) throw new Error('Total pembayaran tidak terbaca.');
    return Number(m[1].replace(/\./g, ''));
  }
  function parseLine(s) {
    const m = String(s).match(/(\d+)/);
    if (!m) throw new Error(`Lapangan tidak dikenali: "${s}"`);
    return Number(m[1]);
  }

  /* Reservation detail page → { code, cancelled, paid, total, sessions } */
  function parseDetail(doc) {
    const badges = [...doc.querySelectorAll('.badge.fs-6')].map(text);
    const code = (text(doc.querySelector('.admin-content')).match(/BK-\d+-\d+/) || [''])[0];
    if (!code || !badges.length) throw new Error('Halaman detail booking tidak dikenali.');
    const cancelled = /cancel/i.test(badges[0]);
    const result = { code, cancelled, paid: /^lunas$/i.test(badges[1] || ''), total: 0, sessions: [] };
    if (cancelled) return result;

    const totalRow = [...doc.querySelectorAll('.d-flex')].find((row) =>
      row.children.length === 2 && /^total$/i.test(text(row.children[0])));
    result.total = parseRupiah(text(totalRow));

    const table = [...doc.querySelectorAll('table')].find((t) => /jam mulai/i.test(text(t.querySelector('thead'))));
    if (!table) throw new Error(`Jadwal sesi ${code} tidak ditemukan.`);
    const head = [...table.querySelectorAll('thead th')].map((th) => text(th).toLowerCase());
    const col = (name) => {
      const i = head.indexOf(name);
      if (i < 0) throw new Error(`Kolom "${name}" tidak ditemukan.`);
      return i;
    };
    const c = { line: col('lapangan'), date: col('tanggal'), start: col('jam mulai'), end: col('jam selesai'), status: col('status') };
    for (const tr of table.querySelectorAll('tbody tr')) {
      if (tr.cells.length < head.length) continue; // "no data" row
      if (/cancel|batal/i.test(text(tr.cells[c.status]))) continue;
      const start = parseTime(text(tr.cells[c.start]));
      let end = parseTime(text(tr.cells[c.end]));
      if (end <= start) end += 1440; // ends at midnight
      result.sessions.push({ date: parseDate(text(tr.cells[c.date])), line: parseLine(text(tr.cells[c.line])), start, end });
    }
    if (!result.sessions.length) throw new Error(`Booking ${code} tidak punya jadwal sesi.`);
    return result;
  }

  const groupUrl = (doc) => {
    const a = doc.querySelector('.admin-content a[href*="/admin/reservasi/group/"]');
    return a ? a.getAttribute('href') : null;
  };
  /* Group page → unique detail URLs, one per booking code */
  const detailUrls = (doc) => [...new Set(
    [...doc.querySelectorAll('.admin-content table a[href*="/admin/reservasi/detail/"]')].map((a) => a.getAttribute('href'))
  )];

  /* Public terms page → [{ tag, text }] in page order */
  function parseTerms(doc) {
    const title = [...doc.querySelectorAll('h1, h2')].find((h) => /syarat\s*(&|dan)\s*ketentuan/i.test(text(h)));
    const section = title && title.closest('section');
    if (!section) return [];
    return [...section.querySelectorAll('h2, h3, h4, p, li')]
      .filter((el) => !(el.tagName === 'P' && el.closest('li')))
      .map((el) => ({ tag: el.tagName.toLowerCase(), text: text(el) }))
      .filter((item) => item.text);
  }

  /* ---------- text ---------- */
  // [1] → "1", [1, 2] → "1 dan 2", [1, 2, 3] → "1, 2, dan 3"
  const joinDan = (a) => (a.length < 3 ? a.join(' dan ') : `${a.slice(0, -1).join(', ')}, dan ${a[a.length - 1]}`);
  const fmtTime = (min) => `${pad(Math.floor(min / 60))}.${pad(min % 60)}`;
  const fmtRange = (r) => `${fmtTime(r.start)}-${fmtTime(r.end)}`;
  const fmtNumber = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
  const fmtHours = (min) => String(Math.round((min / 60) * 100) / 100).replace('.', ',');
  const toDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

  /* One day → [{ start, end, lines }]: joins consecutive hours, then lines that share the same hours */
  function dayRanges(sessions) {
    const blocks = [];
    for (const s of [...sessions].sort((a, b) => a.line - b.line || a.start - b.start)) {
      const last = blocks[blocks.length - 1];
      if (last && last.line === s.line && s.start <= last.end) last.end = Math.max(last.end, s.end);
      else blocks.push({ ...s });
    }
    const ranges = new Map();
    for (const b of blocks) {
      const key = `${b.start}-${b.end}`;
      if (!ranges.has(key)) ranges.set(key, { start: b.start, end: b.end, lines: [] });
      ranges.get(key).lines.push(b.line);
    }
    return [...ranges.values()].sort((a, b) => a.start - b.start || a.end - b.end);
  }

  /* Writes the month once per month and the year once per year. The weekday is written once when
     every date shares it, otherwise per date:
     "Minggu, 24 dan 31 Januari, 7 Februari 2027", "Sabtu, 2 dan Minggu, 3 Januari 2027" */
  function compactDates(dates) {
    const dayName = (iso) => DAYS[toDate(iso).getDay()];
    const sameDay = dates.every((iso) => dayName(iso) === dayName(dates[0]));
    const months = [];
    for (const iso of dates) {
      const last = months[months.length - 1];
      if (last && last.key === iso.slice(0, 7)) last.dates.push(iso);
      else months.push({ key: iso.slice(0, 7), dates: [iso] });
    }
    const labels = months.map((m, i) => {
      const year = m.key.slice(0, 4);
      const lastOfYear = !months[i + 1] || months[i + 1].key.slice(0, 4) !== year;
      const days = m.dates.map((iso) => `${sameDay ? '' : `${dayName(iso)}, `}${Number(iso.slice(8))}`);
      return `${joinDan(days)} ${MONTHS[Number(m.key.slice(5)) - 1]}${lastOfYear ? ` ${year}` : ''}`;
    });
    const joined = months.every((m) => m.dates.length === 1) ? joinDan(labels) : labels.join(', ');
    return sameDay ? `${dayName(dates[0])}, ${joined}` : joined;
  }

  /* All Wednesdays of a month → "Setiap hari Rabu, Desember 2026"; the remaining dates are listed compactly */
  function dateLabel(dates) {
    const groups = new Map();
    for (const iso of dates) {
      const key = `${iso.slice(0, 7)}|${toDate(iso).getDay()}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(iso);
    }
    const parts = [];
    const rest = [];
    for (const list of groups.values()) {
      const d = toDate(list[0]);
      const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const first = ((d.getDate() - 1) % 7) + 1;
      const occurrences = Math.floor((daysInMonth - first) / 7) + 1;
      if (list.length === occurrences) {
        parts.push({ at: list[0], label: `Setiap hari ${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getFullYear()}` });
      } else rest.push(...list);
    }
    if (rest.length) {
      rest.sort();
      parts.push({ at: rest[0], label: compactDates(rest) });
    }
    return joinDan(parts.sort((a, b) => a.at.localeCompare(b.at)).map((p) => p.label));
  }

  function scheduleLines(ranges) {
    const uniqueLines = [...new Set(ranges.flatMap((r) => r.lines))];
    if (ranges.length === 1 || uniqueLines.length === 1) {
      return [`Jam: ${joinDan(ranges.map(fmtRange))}`, `Line: ${joinDan(uniqueLines)}`];
    }
    if (ranges.every((r) => r.lines.length === 1)) { // hours and lines pair up in order
      return [`Jam: ${joinDan(ranges.map(fmtRange))}`, `Line: ${joinDan(ranges.map((r) => r.lines[0]))}`];
    }
    // Different hours with several lines each: one Jam/Line pair per range, so it stays unambiguous
    return ranges.flatMap((r) => [`Jam: ${fmtRange(r)}`, `Line: ${joinDan(r.lines)}`]);
  }

  /* bookings = parseDetail() results that share one group ID; account = { number, name } from Pengaturan */
  function build(bookings, account) {
    if (!account || !account.number || !account.name) {
      throw new Error('Rekening belum diisi. Klik ikon Bara Helper, buka tab Pengaturan, lalu isi Rekening Invoice.');
    }
    const active = bookings.filter((b) => !b.cancelled);
    if (!active.length) throw new Error('Semua booking di grup ini sudah dibatalkan.');
    const sessions = active.flatMap((b) => b.sessions);
    const total = active.reduce((n, b) => n + b.total, 0);
    const minutes = sessions.reduce((n, s) => n + (s.end - s.start), 0);

    const byDate = new Map();
    for (const s of sessions) {
      if (!byDate.has(s.date)) byDate.set(s.date, []);
      byDate.get(s.date).push(s);
    }
    const blocks = new Map(); // same hours + lines → one block
    for (const date of [...byDate.keys()].sort()) {
      const ranges = dayRanges(byDate.get(date));
      const key = JSON.stringify(ranges);
      if (!blocks.has(key)) blocks.set(key, { ranges, dates: [] });
      blocks.get(key).dates.push(date);
    }

    const out = [
      'Terima kasih Sahabat Bara sudah booking lapangan di Bara Badminton Hall',
      'Untuk pembayaran bisa melalui transfer ke rek:',
      `Rek BCA: ${account.number}`,
      `Atas nama: ${account.name}`,
      '',
      'Bookingan atas nama:',
      'Nama: '
    ];
    const hoursLine = `Total jam bermain: ${fmtHours(minutes)} jam`;
    if (blocks.size === 1) {
      const [b] = blocks.values();
      out.push(`Tanggal: ${dateLabel(b.dates)}`, hoursLine, ...scheduleLines(b.ranges));
    } else { // several schedules: total hours first, then one paragraph per schedule
      out.push(hoursLine, '');
      for (const b of blocks.values()) out.push(`Tanggal: ${dateLabel(b.dates)}`, ...scheduleLines(b.ranges), '');
    }
    out.push(`Total pembayaran: ${fmtNumber(total)}`, '', 'Jika sudah transfer, mohon dikirim buktinya.', '', 'Terima kasih.');

    return {
      text: out.join('\n'),
      hours: fmtHours(minutes),
      count: active.length,
      cancelled: bookings.length - active.length,
      paid: active.every((b) => b.paid)
    };
  }

  /* parseTerms() result → WhatsApp message: bold headings, "- " lists, wording untouched */
  function buildTerms(items, url) {
    if (!items.some((i) => i.tag === 'li' || i.tag === 'p')) throw new Error('Isi S&K di website tidak terbaca.');
    const out = [];
    items.forEach((item, i) => {
      if (item.tag === 'li') out.push(`- ${item.text}`);
      else {
        if (i && !(items[i - 1].tag[0] === 'h' && item.tag === 'p')) out.push('');
        out.push(item.tag === 'p' ? item.text : `*${item.text}*`);
      }
    });
    return [...out, '', `S&K di website: ${url}`].join('\n');
  }

  return { parseDetail, groupUrl, detailUrls, build, parseTerms, buildTerms };
})();
if (typeof module !== 'undefined') module.exports = BaraInvoice;
