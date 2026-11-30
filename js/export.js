/* OneGate Hub — export.js
 * Unduh Excel (.xlsx asli, tanpa pustaka), CSV, dan PDF (penulis PDF mini) langsung di browser.
 * Tidak ada data yang dikirim ke pihak ketiga. */
(function (g) {
  'use strict';

  // ---------------------------------------------------------------- umum
  const enc = new TextEncoder();
  function bersih(v) { return String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, ''); }
  function xmlEsc(v) { return bersih(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }

  // ---------------------------------------------------------------- CSV
  function csv(headers, rows) {
    // Awalan ' mencegah rumus (=, +, -, @) dieksekusi saat dibuka di Excel.
    const cell = v => { let t = bersih(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const body = [headers].concat(rows).map(r => r.map(cell).join(',')).join('\r\n');
    return new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' });
  }

  // ---------------------------------------------------------------- ZIP (tanpa kompresi) + CRC32
  let CRC = null;
  function crc32(b) {
    if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    const now = new Date();
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const parts = [], central = [];
    let offset = 0;
    files.forEach(f => {
      const name = enc.encode(f.name), data = f.data, crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  }

  // ---------------------------------------------------------------- XLSX
  function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function sheetXml(headers, rows) {
    const all = [headers].concat(rows);
    const widths = headers.map((hd, c) => Math.min(60, Math.max(8, ...all.slice(0, 200).map(r => bersih(r[c]).length)) + 2));
    let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
    x += '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    x += '<cols>' + widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>';
    all.forEach((r, ri) => {
      x += '<row r="' + (ri + 1) + '">';
      r.forEach((v, ci) => {
        const ref = colName(ci) + (ri + 1);
        if (typeof v === 'number' && isFinite(v)) x += '<c r="' + ref + '"><v>' + v + '</v></c>';
        else x += '<c r="' + ref + '" t="inlineStr"' + (ri === 0 ? ' s="1"' : '') + '><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
      });
      x += '</row>';
    });
    return x + '</sheetData></worksheet>';
  }
  /** sheets: [{ name, headers:[...], rows:[[...]] }] */
  function xlsx(sheets) {
    const used = {};
    const names = sheets.map((sh, i) => {
      let n = bersih(sh.name || 'Sheet' + (i + 1)).replace(/[\[\]:*?\/\\]/g, ' ').trim().slice(0, 31) || 'Sheet' + (i + 1);
      while (used[n.toLowerCase()]) n = n.slice(0, 28) + '_' + (i + 1);
      used[n.toLowerCase()] = 1; return n;
    });
    const T = s => enc.encode(s);
    const files = [
      { name: '[Content_Types].xml', data: T('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>') },
      { name: '_rels/.rels', data: T('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
      { name: 'xl/workbook.xml', data: T('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => '<sheet name="' + xmlEsc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>') },
      { name: 'xl/_rels/workbook.xml.rels', data: T('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
      { name: 'xl/styles.xml', data: T('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>') }
    ].concat(sheets.map((sh, i) => ({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: T(sheetXml(sh.headers, sh.rows)) })));
    const blob = zip(files);
    return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------------------------------------------------------------- PDF mini (Helvetica, A4 landscape)
  const PW = 842, PH = 595, MG = 36;
  const NARROW = 'iljtf.,:;|!\'()[]I1 ', WIDE = 'mwMW@%';
  function tw(str, size) { let w = 0; for (const ch of str) w += NARROW.indexOf(ch) > -1 ? 0.27 : WIDE.indexOf(ch) > -1 ? 0.86 : /[A-Z0-9]/.test(ch) ? 0.64 : 0.54; return w * size; }
  function fit(str, width, size) { str = latin(str); if (tw(str, size) <= width) return str; while (str.length > 1 && tw(str + '…', size) > width) str = str.slice(0, -1); return str + '...'; }
  function latin(v) { return bersih(v).replace(/[\r\n\t]+/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?'); }
  function pe(v) { return latin(v).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }

  /** o: { title, subtitle, sections:[{ title, columns:[{h, w}], rows:[[...]] }] } */
  function pdf(o) {
    const pages = [[]];
    let y = PH - MG;
    const cur = () => pages[pages.length - 1];
    const txt = (x, yy, str, size, bold, gray) => cur().push('BT /F' + (bold ? 2 : 1) + ' ' + size + ' Tf ' + (gray ? '0.4 0.45 0.52' : '0.06 0.09 0.16') + ' rg ' + x.toFixed(1) + ' ' + yy.toFixed(1) + ' Td (' + pe(str) + ') Tj ET');
    const rect = (x, yy, w, hh, rgb) => cur().push(rgb + ' rg ' + x.toFixed(1) + ' ' + yy.toFixed(1) + ' ' + w.toFixed(1) + ' ' + hh.toFixed(1) + ' re f');
    const newPage = () => { pages.push([]); y = PH - MG; };

    txt(MG, y - 14, o.title || 'Laporan', 17, true); y -= 24;
    if (o.subtitle) { txt(MG, y - 8, fit(o.subtitle, PW - 2 * MG, 9), 9, false, true); y -= 20; } else y -= 6;

    (o.sections || []).forEach(sec => {
      const usable = PW - 2 * MG, sum = sec.columns.reduce((a, c) => a + (c.w || 1), 0);
      const cols = sec.columns.map(c => ({ h: c.h, w: ((c.w || 1) / sum) * usable }));
      const header = () => {
        if (y < MG + 60) newPage();
        if (sec.title) { txt(MG, y - 11, fit(sec.title, usable, 12), 12, true); y -= 20; }
        rect(MG, y - 15, usable, 17, '0.93 0.95 0.98');
        let x = MG + 4; cols.forEach(c => { txt(x, y - 10, fit(c.h, c.w - 8, 8.5), 8.5, true); x += c.w; });
        y -= 19;
      };
      header();
      if (!sec.rows.length) { txt(MG + 4, y - 9, 'Belum ada data', 9, false, true); y -= 20; }
      sec.rows.forEach((r, ri) => {
        if (y < MG + 24) { newPage(); header(); }
        if (ri % 2) rect(MG, y - 12, usable, 15, '0.975 0.98 0.99');
        let x = MG + 4; cols.forEach((c, ci) => { txt(x, y - 8, fit(r[ci], c.w - 8, 8.5), 8.5, false); x += c.w; });
        y -= 15;
      });
      y -= 16;
    });

    const total = pages.length;
    pages.forEach((p, i) => { p.push('BT /F1 8 Tf 0.4 0.45 0.52 rg ' + (PW - MG - 70) + ' ' + (MG - 18) + ' Td (' + pe('Halaman ' + (i + 1) + ' / ' + total) + ') Tj ET'); p.push('BT /F1 8 Tf 0.4 0.45 0.52 rg ' + MG + ' ' + (MG - 18) + ' Td (' + pe('OneGate Hub') + ') Tj ET'); });

    // susun objek PDF
    const objs = [];
    objs.push('<< /Type /Catalog /Pages 2 0 R >>');
    const kids = pages.map((p, i) => (5 + i * 2) + ' 0 R').join(' ');
    objs.push('<< /Type /Pages /Kids [' + kids + '] /Count ' + total + ' >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    pages.forEach((p, i) => {
      const stream = p.join('\n');
      objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (6 + i * 2) + ' 0 R >>');
      objs.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
    });
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offs = [];
    objs.forEach((b, i) => { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + b + '\nendobj\n'; });
    const xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('');
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info << /Title (' + pe(o.title || 'Laporan') + ') /Producer (OneGate Hub) >> >>\nstartxref\n' + xref + '\n%%EOF';
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xFF;
    return new Blob([bytes], { type: 'application/pdf' });
  }

  const api = { csv, xlsx, pdf, download, stamp, zip, crc32 };
  g.Export = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
