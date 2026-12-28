'use strict';
/* S&K → PDF (A4, two columns, Bara black and red). Pure logic: no network and no page access. Uses the PDF built-in Helvetica,
   so the text stays searchable and no font has to be embedded. */
const BaraTermsPdf = (() => {
  // Glyph widths (1/1000 em) for characters 32-126, from the standard Helvetica metrics
  const WIDTHS = {
    F1: [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
      278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
      611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
      556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584],
    F2: [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
      333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667,
      611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
      611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]
  };
  const PAGE = { w: 595, h: 842, margin: 40, gap: 22, top: 44, bottom: 792, strip: 62 }; // y counts from the top
  const COLOR = { black: '#111111', red: '#ED1C24', darkRed: '#A80F16', text: '#181818', grey: '#4B4B4B', white: '#FFFFFF' };
  const TITLE = { size: 19, lead: 25 };
  const INTRO = { size: 9.5, lead: 13.5 };
  const HEAD = { size: 10.5, lead: 14 };
  const BODY = { size: 9.2, lead: 12.6 };

  // Punctuation that Windows-1252 stores outside Latin-1
  const CP1252 = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };
  const encode = (s) => [...s].map((c) => {
    const code = CP1252[c] || c.codePointAt(0);
    return code < 256 ? String.fromCharCode(code) : '?';
  }).join('');
  const literal = (s) => `(${encode(s).replace(/[\\()]/g, '\\$&')})`;
  const width = (s, font, size) => [...s].reduce((n, c) => n + (WIDTHS[font][c.charCodeAt(0) - 32] || 556), 0) * size / 1000;

  /* Item → lines of [{ text, font, x }]; a leading label such as "Refund:" is bold */
  function wrap(item, font, size, max) {
    const label = item.label && item.text.startsWith(item.label) ? item.label.split(' ').length : 0;
    const space = width(' ', font, size);
    const lines = [[]];
    let x = 0;
    item.text.split(' ').forEach((word, i) => {
      const f = i < label ? 'F2' : font;
      const w = width(word, f, size);
      if (x && x + space + w > max) { lines.push([]); x = 0; }
      const line = lines[lines.length - 1];
      const last = line[line.length - 1];
      if (x) x += space;
      if (last && last.font === f) last.text += ` ${word}`;
      else line.push({ text: word, font: f, x, label: i < label });
      x += w;
    });
    return lines;
  }

  /* ---------- drawing: returns PDF operators ---------- */
  const num = (n) => String(Math.round(n * 100) / 100);
  const rgb = (hex) => [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
  const show = (text, font, size, x, y, color) =>
    `BT /${font} ${size} Tf ${rgb(color)} rg ${num(x)} ${num(PAGE.h - y)} Td ${literal(text)} Tj ET\n`;
  const shape = (points, color) =>
    `${rgb(color)} rg ${points.map(([x, y], i) => `${num(x)} ${num(PAGE.h - y)} ${i ? 'l' : 'm'}`).join(' ')} f\n`;
  const rect = (x, y, w, h, color) => shape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color);
  const showLine = (line, { size, lead }, x, y, color, labelColor = color) =>
    line.map((run) => show(run.text, run.font, size, x + run.x, y + (lead + size * 0.7) / 2, run.label ? labelColor : color)).join('');

  /* Logo on white, then a black band with the title and the opening paragraph → [operators, end of band] */
  function header(title, intro, logo) {
    const { w, margin, strip } = PAGE;
    const max = 360; // keeps the text clear of the diagonals
    const titleLines = title ? wrap(title, 'F2', TITLE.size, max) : [];
    const introLines = intro ? wrap(intro, 'F1', INTRO.size, max) : [];
    const height = Math.max(60, 11 + titleLines.length * TITLE.lead + 4 + introLines.length * INTRO.lead + 13);
    const end = strip + height;
    const slant = (from, size) => [[from, end], [from + 84, strip], [Math.min(from + 84 + size, w), strip], [Math.min(from + size, w), end]];
    let out = logo
      ? `q ${num(32 * logo.width / logo.height)} 0 0 32 ${margin} ${PAGE.h - 47} cm /Logo Do Q\n`
      : show('BARA BADMINTON HALL', 'F2', 16, margin, 37, COLOR.black);
    out += rect(0, strip, w, height, COLOR.black) + shape(slant(w - 210, 80), COLOR.red)
      + shape([[w - 100, end], [w - 16, strip], [w, strip], [w, end]], COLOR.darkRed);
    let y = strip + 11;
    for (const line of titleLines) { out += showLine(line, TITLE, margin, y, COLOR.white); y += TITLE.lead; }
    y += 4;
    for (const line of introLines) { out += showLine(line, INTRO, margin, y, COLOR.white); y += INTRO.lead; }
    return [out, end];
  }

  /* items = BaraInvoice.parseTerms(); logo = { jpeg: Uint8Array, width, height } or null → Uint8Array */
  function build(items, url, logo) {
    if (!items.some((i) => i.tag === 'li' || i.tag === 'p')) throw new Error('Isi S&K di website tidak terbaca.');
    const { w, h, margin, gap } = PAGE;
    const column = (w - margin * 2 - gap) / 2;
    const rest = [...items];
    const title = rest[0].tag === 'h2' ? rest.shift() : null;
    const intro = title && rest[0].tag === 'p' ? rest.shift() : null;
    const [head, end] = header(title, intro, logo);

    const pages = [head];
    let top = end + 14;
    let col = 0;
    let y = top;
    const draw = (operators) => { pages[pages.length - 1] += operators; };
    const left = () => margin + col * (column + gap);
    const next = () => { // next column, or the first column of a new page
      if (col) { pages.push(''); top = PAGE.top; }
      col = 1 - col;
      y = top;
    };
    const indentOf = (item) => (item.tag === 'li' ? 13 : 0);
    const bodyLines = (item) => wrap(item, 'F1', BODY.size, column - indentOf(item));

    rest.forEach((item, i) => {
      if (item.tag[0] === 'h') {
        const lines = wrap(item, 'F2', HEAD.size, column - 44);
        const bar = lines.length * HEAD.lead + 8;
        const after = rest[i + 1];
        const follow = after ? (after.tag[0] === 'h' ? 30 : Math.min(bodyLines(after).length, 6) * BODY.lead) : 0;
        if (y > top) y += 4.4;
        if (y > top && y + bar + 6 + follow > PAGE.bottom) next(); // a heading stays with its text
        draw(rect(left(), y, column, bar, COLOR.black) + rect(left() + column - 22, y, 22, bar, COLOR.red));
        lines.forEach((line, n) => draw(showLine(line, HEAD, left() + 10, y + 4 + n * HEAD.lead, COLOR.white)));
        y += bar + 6;
        return;
      }
      const lines = bodyLines(item);
      if (y > top && y + lines.length * BODY.lead > PAGE.bottom) next();
      lines.forEach((line, n) => {
        if (y + BODY.lead > PAGE.bottom) next(); // only for text longer than a whole column
        if (item.tag === 'li' && !n) draw(rect(left() + 1, y + 4, 4.6, 4.6, COLOR.red));
        draw(showLine(line, BODY, left() + indentOf(item), y, COLOR.text, COLOR.darkRed));
        y += BODY.lead;
      });
      y += 3.6;
    });

    /* objects: 1 catalog, 2 page list, 3-4 fonts, 5 info, 6 logo (optional), then page + content pairs */
    const first = logo ? 7 : 6;
    const stream = (dict, data) => `<< ${dict}/Length ${data.length} >>\nstream\n${data}\nendstream`;
    const font = (name) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R /Lang (id-ID) /ViewerPreferences << /DisplayDocTitle true >> >>',
      `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 2} 0 R`).join(' ')}] >>`,
      font('Helvetica'), font('Helvetica-Bold'),
      '<< /Title (Syarat dan Ketentuan Bara Badminton Hall) /Producer (Bara Helper) >>'
    ];
    if (logo) {
      objects.push(stream(`/Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode `,
        Array.from(logo.jpeg, (b) => String.fromCharCode(b)).join('')));
    }
    pages.forEach((content, i) => {
      const count = `Halaman ${i + 1} dari ${pages.length}`;
      const footer = show(url, 'F1', 8.5, margin, h - 32, COLOR.grey)
        + show(count, 'F1', 8.5, w - margin - width(count, 'F1', 8.5), h - 32, COLOR.grey);
      objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${first + i * 2 + 1} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${logo ? ' /XObject << /Logo 6 0 R >>' : ''} >> >>`);
      objects.push(stream('', content + footer));
    });

    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offsets = objects.map((body, i) => {
      const at = out.length;
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
      return at;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(out, (c) => c.charCodeAt(0));
  }

  return { build, width };
})();
if (typeof module !== 'undefined') module.exports = BaraTermsPdf;
