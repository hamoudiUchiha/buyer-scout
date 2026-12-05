// File readers for the weekly uploads. Works in the browser and in Node (parity tests).
// Run lists and purchase files are CSV; the dealer's inventory export is an HTML table saved as .xls, or an HTML table
// stored inside .xlsx cells (Oct 7 layout), or a normal spreadsheet.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const unescape = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCharCode(n) : m; }
  return ENT[e.toLowerCase()] ?? m;
});
const cells = (frag) => [...frag.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => unescape(m[1].replace(/<[^>]+>/g, '')).replace(/ /g, ' ').trim());

function toObjects(grid) {
  const g = grid.filter((r) => r.length > 1);
  if (!g.length) return [];
  const head = g[0].map((h) => h.replace(/^﻿/, '').trim());
  return g.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

export function parseHtmlTable(text) {
  const rows = [...text.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => cells(m[1]));
  return toObjects(rows);
}

export function parseCSV(text, Papa) {
  const res = Papa.parse(text.replace(/^﻿/, ''), { header: true, skipEmptyLines: 'greedy', dynamicTyping: false });
  return res.data;
}

export function readSpreadsheet(buf, XLSX) {
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
  const html = grid.flat().filter((c) => typeof c === 'string' && c.includes('<td'));
  if (html.length) return toObjects(html.map(cells));
  return toObjects(grid.map((r) => r.map((c) => String(c ?? '').trim())));
}

// Any upload -> rows. `buf` is an ArrayBuffer/Uint8Array.
export function readTabular(name, buf, { Papa, XLSX }) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const head = new TextDecoder('utf-8').decode(bytes.slice(0, 4000));
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip && /<t[rdh][\s>]|<table/i.test(head)) return parseHtmlTable(new TextDecoder('utf-8').decode(bytes));
  if (isZip || /\.xlsx?$/i.test(name) && !/^[\x09\x0a\x0d\x20-\x7e]/.test(head)) return readSpreadsheet(bytes, XLSX);
  return parseCSV(new TextDecoder('utf-8').decode(bytes), Papa);
}

// Recognize what a file is from its columns, so the dealer can drop everything in one place
export function detectKind(rows) {
  if (!rows.length) return 'unknown';
  const k = Object.keys(rows[0]).map((x) => x.replace(/^﻿/, '').trim().toLowerCase());
  const has = (...n) => n.every((x) => k.includes(x));
  if (has('stock #') || has('age') && (k.includes('vin - last 6') || k.includes('internet price'))) return 'inventory';
  if ((k.includes('dealership') || k.includes('sale price')) && k.includes('auction date')) return 'purchases';
  if (has('lane', 'lot') && (k.includes('seller') || k.includes('vin'))) return 'runlist';
  return 'unknown';
}
