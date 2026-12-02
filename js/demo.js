/* ==========================================================================
   SMAPATISPA — MESIN SITUS DEMO
   Backend asli (demo/backend.txt = Kode.gs) dijalankan langsung di browser
   dengan tiruan layanan Google (Sheets, Drive, Cache, Properties, Mail).
   Tidak ada koneksi ke Google, Apps Script, atau data sekolah yang asli.
   Data tersimpan di browser pengunjung (IndexedDB); tombol Reset mengembalikan data awal.
   ========================================================================== */
(function () {
'use strict';

const DEMO_URL = (window.APP_CONFIG && window.APP_CONFIG.GAS_URL) || 'https://demo.smapatispa.invalid/exec';
const DATA_VER = 'demo-1.2.0-a';       // ganti untuk memaksa semua pengunjung memakai data awal baru
const SANDI = 'demo1234';
const AKUN = [
  { peran: 'Super Admin', login: 'demo.admin', ket: 'Semua menu: dashboard, kelola buku, pengguna, laporan, identitas' },
  { peran: 'Pustakawan', login: 'demo.pustakawan', ket: 'Peminjaman, buku tamu & Mode Kiosk, poin & hadiah' },
  { peran: 'Guru', login: 'demo.guru', ket: 'Membaca, meminjam, rekomendasi buku, beri poin & hadiah' },
  { peran: 'Kepala Sekolah', login: 'demo.kepsek', ket: 'Dashboard & laporan (hanya melihat)' },
  { peran: 'Siswa · X-1', nisn: '9990000001', ket: 'Punya pinjaman aktif & poin literasi' },
  { peran: 'Siswa · XI MIPA 1', nisn: '9990000002', ket: 'Ada buku yang terlambat dikembalikan' },
  { peran: 'Siswa · XII IPS 2', nisn: '9990000003', ket: 'Permintaan pinjam menunggu diambil' }
];
const origFetch = window.fetch.bind(window);

/* ====================== 1. Bita, base64, hash (sinkron) ====================== */
const TE = new TextEncoder(), TD = new TextDecoder();
const utf8 = s => TE.encode(String(s));
const unutf8 = u => TD.decode(u);
function toBytes(x) {
  if (x === null || x === undefined) return new Uint8Array(0);
  if (x instanceof Uint8Array) return x;
  if (Array.isArray(x)) { const u = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) u[i] = x[i] & 255; return u; }
  if (x && typeof x._buf === 'function') return x._buf();
  return utf8(x);
}
function signed(u) { const a = new Array(u.length); for (let i = 0; i < u.length; i++) a[i] = u[i] > 127 ? u[i] - 256 : u[i]; return a; }
function b64enc(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function b64dec(s) {
  s = String(s).replace(/\s/g, '');
  if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('Could not decode string.');
  const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u;
}
const concat = parts => { let n = 0; parts.forEach(p => { n += p.length; }); const u = new Uint8Array(n); let o = 0; parts.forEach(p => { u.set(p, o); o += p.length; }); return u; };

const SHA_K = (() => {
  const k = [], h = []; let n = 2;
  const prime = x => { for (let i = 2; i * i <= x; i++) if (x % i === 0) return false; return true; };
  while (k.length < 64) { if (prime(n)) { if (h.length < 8) h.push((Math.pow(n, 1 / 2) * 4294967296) | 0); k.push((Math.pow(n, 1 / 3) * 4294967296) | 0); } n++; }
  return { k: Int32Array.from(k), h: Int32Array.from(h) };
})();
function sha256(bytes) {
  const l = bytes.length, nb = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(nb); m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(nb - 4, (l * 8) >>> 0); dv.setUint32(nb - 8, Math.floor(l / 536870912));
  const H = Int32Array.from(SHA_K.h), K = SHA_K.k, w = new Int32Array(64);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < nb; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) | 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  const out = new Uint8Array(32), ov = new DataView(out.buffer); for (let i = 0; i < 8; i++) ov.setInt32(i * 4, H[i]); return out;
}
function hmac256(msg, key) {
  if (key.length > 64) key = sha256(key);
  const k = new Uint8Array(64); k.set(key);
  const ip = new Uint8Array(64), op = new Uint8Array(64); for (let i = 0; i < 64; i++) { ip[i] = k[i] ^ 0x36; op[i] = k[i] ^ 0x5c; }
  return sha256(concat([op, sha256(concat([ip, msg]))]));
}
const MD5_S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const MD5_K = (() => { const k = new Int32Array(64); for (let i = 0; i < 64; i++) k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0; return k; })();
function md5(bytes) {
  const l = bytes.length, nb = (((l + 8) >> 6) + 1) << 6, m = new Uint8Array(nb); m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(nb - 8, (l * 8) >>> 0, true); dv.setUint32(nb - 4, Math.floor(l / 536870912), true);
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476; const M = new Int32Array(16);
  for (let o = 0; o < nb; o += 64) {
    for (let i = 0; i < 16; i++) M[i] = dv.getInt32(o + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) & 15; } else { F = C ^ (B | ~D); g = (7 * i) & 15; }
      F = (F + A + MD5_K[i] + M[g]) | 0; A = D; D = C; C = B;
      const s = MD5_S[(i >> 4) * 4 + (i & 3)]; B = (B + ((F << s) | (F >>> (32 - s)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = new Uint8Array(16), ov = new DataView(out.buffer); ov.setInt32(0, a0, true); ov.setInt32(4, b0, true); ov.setInt32(8, c0, true); ov.setInt32(12, d0, true); return out;
}
function uuid() {
  const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, x => (x + 256).toString(16).slice(1)).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}

/* ====================== 2. Tanggal WIB & PDF sederhana ====================== */
const BLN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HARI = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function formatDate(d, tz, fmt) {
  const t = new Date(new Date(d).getTime() + 7 * 3600e3), p = (n, w) => String(n).padStart(w, '0');
  let out = '', i = 0;
  while (i < fmt.length) {
    const ch = fmt[i];
    if (ch === "'") { const j = fmt.indexOf("'", i + 1); out += fmt.slice(i + 1, j); i = j + 1; continue; }
    let j = i; while (j < fmt.length && fmt[j] === ch) j++;
    const n = j - i;
    switch (ch) {
      case 'y': out += n === 2 ? p(t.getUTCFullYear() % 100, 2) : t.getUTCFullYear(); break;
      case 'M': out += n >= 4 ? BLN[t.getUTCMonth()] : n === 3 ? BLN[t.getUTCMonth()].slice(0, 3) : p(t.getUTCMonth() + 1, n); break;
      case 'd': out += p(t.getUTCDate(), n); break;
      case 'E': out += n >= 4 ? HARI[t.getUTCDay()] : HARI[t.getUTCDay()].slice(0, 3); break;
      case 'H': out += p(t.getUTCHours(), n); break;
      case 'm': out += p(t.getUTCMinutes(), n); break;
      case 's': out += p(t.getUTCSeconds(), n); break;
      default: out += fmt.slice(i, j);
    }
    i = j;
  }
  return out;
}
/* HTML sederhana → PDF A5 (judul berwarna, paragraf terbungkus, kotak catatan) untuk buku contoh */
const WIN = { '—': '\x97', '–': '\x96', '“': '\x93', '”': '\x94', '‘': '\x91', '’': '\x92', '…': '\x85', '•': '\x95', '·': '\xB7' };
function pdfText(s) {
  return String(s).replace(/[—–“”‘’…•·]/g, c => WIN[c]).replace(/[^\x20-\xFF]/g, '?').replace(/([\\()])/g, '\\$1');
}
function entities(s) { return String(s).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&[a-z#0-9]+;/g, ' '); }
function simplePdf(html) {
  html = String(html).replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<head[\s\S]*?<\/head>/gi, '');
  const blocks = [];
  html.replace(/<(h1|h2|h3|p|li|div class="kotak"|th|td)[^>]*>([\s\S]*?)<\/(h1|h2|h3|p|li|div|th|td)>|class="(cover|bab)"|page-break/gi, (m, tag, inner, _c, cls) => {
    if (cls || /^page-break/i.test(m)) { if (/bab/i.test(cls || '')) blocks.push({ t: 'page' }); return m; }
    const txt = entities(inner.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (txt) blocks.push({ t: /^h1/i.test(tag) ? 'h1' : /^h[23]/i.test(tag) ? 'h2' : /kotak/.test(tag) ? 'box' : /^li/i.test(tag) ? 'li' : 'p', s: txt });
    return m;
  });
  if (!blocks.some(b => b.t !== 'page')) blocks.push({ t: 'p', s: entities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() || '(kosong)' });
  const W = 420, Hh = 595, X = 40, maxW = W - 2 * X, pages = [];
  let cur = null, y = 0;
  const newPage = () => { cur = []; pages.push(cur); y = Hh - 56; };
  const wrap = (s, size) => { const per = Math.floor(maxW / (size * 0.5)); const out = []; let line = ''; s.split(' ').forEach(w => { if ((line + ' ' + w).trim().length > per) { if (line) out.push(line); line = w; } else line = (line + ' ' + w).trim(); }); if (line) out.push(line); return out; };
  newPage();
  blocks.forEach((b, bi) => {
    if (b.t === 'page') { if (cur.length) newPage(); return; }
    const size = b.t === 'h1' ? 20 : b.t === 'h2' ? 14 : 10.5, lead = size * 1.45, lines = wrap(b.t === 'li' ? '• ' + b.s : b.s, size);
    if (b.t === 'h1' && bi < 3) y -= 120;
    lines.forEach((ln, i) => {
      if (y < 50) newPage();
      cur.push({ x: X + (b.t === 'box' ? 10 : 0), y, size, bold: b.t === 'h1' || b.t === 'h2', color: b.t === 'h1' || b.t === 'h2' ? '0.42 0.25 0.63' : '0.13 0.12 0.16', s: ln, box: b.t === 'box', first: i === 0, last: i === lines.length - 1, lead });
      y -= lead;
    });
    y -= b.t === 'h2' ? 8 : 6;
  });
  const objs = [], add = s => { objs.push(s); return objs.length; };
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pagesId = objs.length + 1 + pages.length * 2, kids = [];
  pages.forEach((pg, pi) => {
    let st = 'q 0.42 0.25 0.63 rg 0 ' + (Hh - 14) + ' ' + W + ' 14 re f 0.37 0.62 0.2 rg 0 ' + (Hh - 17) + ' ' + W + ' 3 re f Q ';
    pg.forEach(l => {
      if (l.box) st += 'q 0.96 0.95 0.98 rg ' + (X) + ' ' + (l.y - l.size * 0.45) + ' ' + maxW + ' ' + l.lead + ' re f 0.42 0.25 0.63 rg ' + X + ' ' + (l.y - l.size * 0.45) + ' 3 ' + l.lead + ' re f Q ';
      st += 'BT /' + (l.bold ? 'F2' : 'F1') + ' ' + l.size + ' Tf ' + l.color + ' rg ' + l.x + ' ' + l.y.toFixed(1) + ' Td (' + pdfText(l.s) + ') Tj ET ';
    });
    st += 'BT /F1 8 Tf 0.5 0.48 0.55 rg ' + (W / 2 - 6) + ' 24 Td (' + (pi + 1) + ') Tj ET';
    const c = add('<< /Length ' + st.length + ' >>\nstream\n' + st + '\nendstream');
    kids.push(add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + W + ' ' + Hh + '] /Resources << /Font << /F1 ' + f1 + ' 0 R /F2 ' + f2 + ' 0 R >> >> /Contents ' + c + ' 0 R >>'));
  });
  add('<< /Type /Pages /Kids [' + kids.map(i => i + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>');
  const cat = add('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
  let out = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = out.length;
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R >>\nstartxref\n' + x + '\n%%EOF';
  const u = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255; return u;
}

/* ====================== 3. Tiruan layanan Google ====================== */
let W = null;                     // "dunia" demo: spreadsheet, berkas, properti, cache, email
let pendingPrint = null;          // HTML laporan yang akan dibuka sebagai halaman cetak
function freshWorld() {
  return { ver: DATA_VER, rev: 0, ss: {}, files: {}, folders: {}, props: {}, cache: {}, triggers: [], mails: [], seq: 1,
    owner: 'perpustakaan@demo.sch.id', dibuat: Date.now(), logs: [], sessions: {} };
}
function newId(p) { const b = new Uint8Array(18); crypto.getRandomValues(b); return p + b64enc(b).replace(/[^A-Za-z0-9]/g, 'x') + (W.seq++); }
function convertIn(v, text) {
  if (v instanceof Date) return new Date(v.getTime());
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') {
    if (text) return v;
    if (/^-?\d+(\.\d+)?$/.test(v) && v.length < 16) return Number(v);
    if (/^(TRUE|FALSE)$/i.test(v)) return /^true$/i.test(v);
    if (/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/.test(v)) return new Date(v.length === 10 ? v + 'T00:00:00+07:00' : v);
    return v;
  }
  return v;
}
const convertOut = v => (v instanceof Date ? new Date(v.getTime()) : v);

function makeEnv() {
  let lockHeld = false;
  /* ---- Spreadsheet ---- */
  const mkSheet = (book, name) => { const s = { name, data: [], text: {}, frozen: 0 }; book.sheets.push(s); return s; };
  const lastRow = s => { let r = s.data.length; while (r > 0 && !s.data[r - 1].some(v => v !== '' && v !== null && v !== undefined)) r--; return r; };
  const lastCol = s => { let m = 0; s.data.forEach(r => { for (let c = r.length; c > m; c--) if (r[c - 1] !== '' && r[c - 1] !== undefined) { m = c; break; } }); return m; };
  function Range(s, r, c, nr, nc) {
    nr = nr || 1; nc = nc || 1;
    const self = {
      getValues() {
        const out = [];
        for (let i = 0; i < nr; i++) { const row = s.data[r - 1 + i] || [], o = []; for (let j = 0; j < nc; j++) { const v = row[c - 1 + j]; o.push(v === undefined ? '' : convertOut(v)); } out.push(o); }
        return out;
      },
      getValue() { return self.getValues()[0][0]; },
      setValues(vals) {
        if (vals.length !== nr || vals.some(x => x.length !== nc)) throw new Error('The number of rows/columns in the data does not match the range.');
        for (let i = 0; i < nr; i++) {
          while (s.data.length < r + i) s.data.push([]);
          const row = s.data[r - 1 + i];
          for (let j = 0; j < nc; j++) {
            while (row.length < c + j) row.push('');
            const v = vals[i][j];
            if (typeof v === 'string' && v.length > 50000) throw new Error('Your input contains more than the maximum of 50000 characters in a single cell.');
            row[c - 1 + j] = convertIn(v, !!s.text[c + j]);
          }
        }
        return self;
      },
      setValue(v) { return self.setValues([[v]]); },
      clearContent() { for (let i = 0; i < nr; i++) { const row = s.data[r - 1 + i]; if (row) for (let j = 0; j < nc; j++) if (row.length >= c + j) row[c - 1 + j] = ''; } return self; },
      setNumberFormat(f) { for (let j = 0; j < nc; j++) if (f === '@') s.text[c + j] = true; return self; },
      setFontWeight() { return self; }, setBackground() { return self; }, setFontColor() { return self; }
    };
    return self;
  }
  function Sheet(book, s) {
    return {
      getName: () => s.name, getLastRow: () => lastRow(s), getLastColumn: () => lastCol(s), getMaxRows: () => Math.max(1000, s.data.length),
      getRange: (r, c, nr, nc) => Range(s, r, c, nr, nc),
      getDataRange: () => Range(s, 1, 1, Math.max(lastRow(s), 1), Math.max(lastCol(s), 1)),
      setFrozenRows: n => { s.frozen = n; },
      appendRow: row => { Range(s, lastRow(s) + 1, 1, 1, row.length).setValues([row]); },
      deleteRow: r => { s.data.splice(r - 1, 1); }, deleteRows: (r, n) => { s.data.splice(r - 1, n); }
    };
  }
  function Spreadsheet(id) {
    const book = W.ss[id];
    return {
      getId: () => id, getName: () => book.name, getUrl: () => '#demo-spreadsheet',
      getSheetByName: n => { const s = book.sheets.find(x => x.name === n); return s ? Sheet(book, s) : null; },
      insertSheet: n => Sheet(book, mkSheet(book, n)),
      getSheets: () => book.sheets.map(s => Sheet(book, s)),
      getActiveSheet: () => Sheet(book, book.sheets[0]),
      deleteSheet: sh => { const i = book.sheets.findIndex(x => x.name === sh.getName()); if (i > -1) book.sheets.splice(i, 1); },
      setSpreadsheetTimeZone: () => {}
    };
  }
  const SpreadsheetApp = {
    openById: id => { if (!W.ss[id]) throw new Error('Spreadsheet demo tidak ditemukan.'); return Spreadsheet(id); },
    create: name => { const id = newId('SS'); W.ss[id] = { name, sheets: [] }; mkSheet(W.ss[id], 'Sheet1');
      W.files[id] = { name, mime: 'application/vnd.google-apps.spreadsheet', bytes: new Uint8Array(0), parents: ['root'] }; return Spreadsheet(id); }
  };
  /* ---- Cache (batas 100 KB per nilai, TTL) ---- */
  const cacheObj = {
    get: k => { const e = W.cache[k]; if (!e) return null; if (e.exp < Date.now()) { delete W.cache[k]; return null; } return e.v; },
    put: (k, v, ttl) => {
      v = String(v); if (k.length > 250) throw new Error('Cache key too long');
      if (v.length > 100 * 1024 || utf8(v).length > 100 * 1024) throw new Error('Argument too large: value');
      W.cache[k] = { v, exp: Date.now() + Math.min(ttl || 600, 21600) * 1000 };
    },
    getAll: keys => { const o = {}; keys.forEach(k => { const v = cacheObj.get(k); if (v !== null) o[k] = v; }); return o; },
    putAll: (obj, ttl) => Object.keys(obj).forEach(k => cacheObj.put(k, obj[k], ttl)),
    remove: k => { delete W.cache[k]; }, removeAll: ks => ks.forEach(k => { delete W.cache[k]; })
  };
  /* ---- Properties ---- */
  const propsObj = {
    getProperty: k => (k in W.props ? W.props[k] : null),
    setProperty: (k, v) => { v = String(v); if (v.length > 9216) throw new Error('Property value too large: ' + k); W.props[k] = v; return propsObj; },
    setProperties: o => { Object.keys(o).forEach(k => propsObj.setProperty(k, o[k])); return propsObj; },
    getProperties: () => Object.assign({}, W.props),
    deleteProperty: k => { delete W.props[k]; return propsObj; }
  };
  /* ---- Lock (tidak bisa bersarang, seperti GAS) ---- */
  const LockService = { getScriptLock: () => {
    let mine = false;
    return {
      tryLock: () => { if (lockHeld) return false; lockHeld = mine = true; return true; },
      waitLock: () => { if (lockHeld) throw new Error('Lock timeout'); lockHeld = mine = true; },
      releaseLock: () => { if (mine) { lockHeld = mine = false; } }, hasLock: () => mine
    };
  } };
  /* ---- Utilities ---- */
  function Blob(bytes, mime, name) {
    bytes = toBytes(bytes);
    const b = {
      getBytes: () => signed(bytes), getDataAsString: () => unutf8(bytes), getContentType: () => mime, getName: () => name,
      setName: n => { name = n; return b; }, _buf: () => bytes,
      getAs: m => {
        if (m !== 'application/pdf') throw new Error('getAs ' + m);
        const html = unutf8(bytes); pendingPrint = html;
        return Blob(simplePdf(html), 'application/pdf', (name || 'dokumen').replace(/\.\w+$/, '') + '.pdf');
      }
    };
    return b;
  }
  const Utilities = {
    DigestAlgorithm: { MD5: 'md5', SHA_256: 'sha256', SHA_1: 'sha1' }, Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, v) => { if (alg === 'md5') return signed(md5(toBytes(v))); if (alg === 'sha256') return signed(sha256(toBytes(v))); throw new Error('Algoritme ' + alg + ' tidak tersedia di demo'); },
    computeHmacSha256Signature: (v, k) => signed(hmac256(toBytes(v), toBytes(k))),
    base64Encode: d => b64enc(toBytes(d)),
    base64EncodeWebSafe: d => b64enc(toBytes(d)).replace(/\+/g, '-').replace(/\//g, '_'),
    base64Decode: s => signed(b64dec(s)),
    base64DecodeWebSafe: s => signed(b64dec(String(s).replace(/-/g, '+').replace(/_/g, '/'))),
    getUuid: uuid, newBlob: (d, mime, name) => Blob(d, mime, name), formatDate, sleep: () => {}
  };
  /* ---- Drive ---- */
  function Folder(id) {
    const f = W.folders[id];
    return {
      getId: () => id, getName: () => f.name, getUrl: () => '#demo-drive',
      createFolder: n => { const nid = newId('FD'); W.folders[nid] = { name: n, parent: id }; return Folder(nid); },
      getFoldersByName: n => { const ids = Object.keys(W.folders).filter(k => W.folders[k].parent === id && W.folders[k].name === n); let i = 0; return { hasNext: () => i < ids.length, next: () => Folder(ids[i++]) }; },
      createFile: (blobOrName, content) => {
        const nid = newId('F');
        if (typeof blobOrName === 'string') W.files[nid] = { name: blobOrName, mime: 'text/plain', bytes: toBytes(content), parents: [id] };
        else W.files[nid] = { name: blobOrName.getName() || 'berkas', mime: blobOrName.getContentType(), bytes: blobOrName._buf(), parents: [id] };
        return File(nid);
      }
    };
  }
  function File(id) {
    const f = W.files[id]; if (!f) throw new Error('No item with the given ID could be found.');
    return {
      getId: () => id, getName: () => f.name, getSize: () => f.bytes.length, getMimeType: () => f.mime, getUrl: () => '#demo-drive',
      getBlob: () => Blob(f.bytes, f.mime, f.name), setSharing: () => {}, setTrashed: t => { if (t) delete W.files[id]; },
      moveTo: folder => { f.parents = [folder.getId()]; },
      getParents: () => { let i = 0; return { hasNext: () => i < f.parents.length, next: () => ({ getId: () => f.parents[i++] }) }; }
    };
  }
  const DriveApp = {
    Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' },
    createFolder: n => { const id = newId('FD'); W.folders[id] = { name: n, parent: 'root' }; return Folder(id); },
    getFolderById: id => { if (!W.folders[id]) throw new Error('Folder demo tidak ditemukan.'); return Folder(id); },
    getFileById: id => File(id)
  };
  /* ---- UrlFetch: hanya tiruan Drive API v3 (unduh per potongan & unggah bertahap) ---- */
  const Resp = (code, body, headers) => { const u = toBytes(body); return { getResponseCode: () => code, getContent: () => signed(u), getContentText: () => unutf8(u), getHeaders: () => headers || {} }; };
  const UrlFetchApp = { fetch: (url, o) => {
    o = o || {}; const h = o.headers || {};
    let m = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?alt=media/);
    if (m) {
      const f = W.files[m[1]]; if (!f) return Resp(404, 'not found');
      const rg = String(h.Range || h.range || '').match(/bytes=(\d+)-(\d+)/);
      return rg ? Resp(206, f.bytes.subarray(+rg[1], +rg[2] + 1)) : Resp(200, f.bytes);
    }
    if (/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?uploadType=resumable/.test(url)) {
      const meta = JSON.parse(o.payload), sid = newId('UP');
      W.sessions[sid] = { meta, total: +h['X-Upload-Content-Length'], parts: [], got: 0 };
      return Resp(200, '', { Location: 'https://upload.demo/' + sid });
    }
    m = url.match(/^https:\/\/upload\.demo\/(.+)$/);
    if (m) {
      const s = W.sessions[m[1]]; if (!s) return Resp(404, 'no session');
      const cr = String(h['Content-Range']).match(/bytes (\d+)-(\d+)\/(\d+)/);
      if (!cr || +cr[1] !== s.got) return Resp(400, 'bad offset');
      const chunk = toBytes(o.payload); if (chunk.length !== +cr[2] - +cr[1] + 1) return Resp(400, 'bad length');
      s.parts.push(chunk); s.got += chunk.length;
      if (s.got < s.total) return Resp(308, '');
      const id = newId('F');
      W.files[id] = { name: s.meta.name, mime: s.meta.mimeType, bytes: concat(s.parts), parents: s.meta.parents || [] };
      delete W.sessions[m[1]];
      return Resp(200, JSON.stringify({ id, name: s.meta.name }));
    }
    throw new Error('Mode demo tidak terhubung ke internet dari sisi server (' + String(url).slice(0, 60) + ').');
  } };
  const MailApp = {
    sendEmail: o => { W.mails.unshift({ to: o.to, subject: o.subject, html: o.htmlBody || o.body || '', t: Date.now() }); W.mails = W.mails.slice(0, 40); },
    getRemainingDailyQuota: () => 100
  };
  const ScriptApp = {
    getOAuthToken: () => 'token-demo',
    newTrigger: fn => ({ timeBased: () => ({ everyMinutes: n => ({ create: () => { W.triggers.push({ fn, n }); } }) }) }),
    getProjectTriggers: () => W.triggers.map(t => ({ getHandlerFunction: () => t.fn })),
    deleteTrigger: t => { W.triggers = W.triggers.filter(x => x.fn !== t.getHandlerFunction()); }
  };
  const Session = { getEffectiveUser: () => ({ getEmail: () => W.owner }), getActiveUser: () => ({ getEmail: () => '' }) };
  const ContentService = { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType() { return this; }, getContent: () => s }) };
  const log = (...a) => { W.logs.push(a.join(' ')); if (W.logs.length > 200) W.logs.shift(); };
  const Logger = { log };
  const konsol = { log, info: log, warn: log, error: (...a) => { log('ERR', ...a); console.warn('[demo backend]', ...a); } };
  return [SpreadsheetApp, { getScriptCache: () => cacheObj }, { getScriptProperties: () => propsObj }, LockService, Utilities, DriveApp,
    UrlFetchApp, MailApp, ScriptApp, Session, ContentService, Logger, konsol];
}
const ENV_KEYS = ['SpreadsheetApp', 'CacheService', 'PropertiesService', 'LockService', 'Utilities', 'DriveApp',
  'UrlFetchApp', 'MailApp', 'ScriptApp', 'Session', 'ContentService', 'Logger', 'console'];

/* ====================== 4. Menjalankan backend ====================== */
let factory = null;
function execFn(name, args) {
  const mod = factory.apply(null, makeEnv());        // konteks segar setiap permintaan (seperti Apps Script)
  return mod[name].apply(null, args || []);
}
function execPost(body) { return execFn('doPost', [{ postData: { contents: body } }]).getContent(); }
function call(action, data, token) { return JSON.parse(execPost(JSON.stringify({ action, token: token || '', data: data || {} }))); }
function backendEval(code) { return execFn('__eval', [code]); }

/* Ganti alamat gambar Drive (sampul, logo, foto) dengan gambar yang tersimpan di browser */
const blobUrls = {};
function fixUrls(s) {
  if (s.indexOf('drive.google.com/thumbnail') < 0) return s;
  return s.replace(/https:\/\/drive\.google\.com\/thumbnail\?id=([A-Za-z0-9_-]+)(?:&sz=w\d+)?/g, (m, id) => {
    const f = W.files[id]; if (!f) return m;
    if (!blobUrls[id]) blobUrls[id] = URL.createObjectURL(new Blob([f.bytes], { type: f.mime || 'image/jpeg' }));
    return blobUrls[id];
  });
}

/* ====================== 5. Penyimpanan (IndexedDB, aman bila diblokir) ====================== */
const IDB = {
  ok: false, db: null,
  open() {
    return new Promise(res => {
      try {
        const r = indexedDB.open('smapatispa-demo-data', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => { IDB.db = r.result; IDB.ok = true; res(true); };
        r.onerror = r.onblocked = () => res(false);
      } catch (e) { res(false); }
    });
  },
  tx(mode, fn) {
    return new Promise(res => {
      if (!IDB.ok) return res(null);
      try { const t = IDB.db.transaction('kv', mode), st = t.objectStore('kv'), rq = fn(st); t.oncomplete = () => res(rq && rq.result); t.onerror = t.onabort = () => res(null); } catch (e) { res(null); }
    });
  },
  get: k => IDB.tx('readonly', st => st.get(k)),
  put: (k, v) => IDB.tx('readwrite', st => st.put(v, k)),
  del: k => IDB.tx('readwrite', st => st.delete(k))
};
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* diblokir */ } };
let saveTimer = 0, dirty = false, saving = null;
function markDirty() { dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 700); }
function snapshot() {
  const now = Date.now(); Object.keys(W.cache).forEach(k => { if (W.cache[k].exp < now) delete W.cache[k]; });
  return { ver: W.ver, rev: W.rev, ss: W.ss, files: W.files, folders: W.folders, props: W.props, cache: W.cache, triggers: W.triggers, mails: W.mails, seq: W.seq, owner: W.owner, dibuat: W.dibuat };
}
async function flushSave() {
  clearTimeout(saveTimer);
  if (!dirty || !IDB.ok) return;
  dirty = false; W.rev++;
  saving = IDB.put('world', snapshot());
  await saving; saving = null;
  lsSet('spd_world_rev', String(W.rev));
}
async function syncTabs() {         // tab lain baru saja menyimpan → muat ulang dunia sebelum memproses
  const r = Number(lsGet('spd_world_rev') || 0);
  if (IDB.ok && r > W.rev && !dirty) { const st = await IDB.get('world'); if (st && st.ver === DATA_VER) W = Object.assign(freshWorld(), st); }
}

/* ====================== 6. Data awal demo ====================== */
const SEED_AKUN = `
(function () {
  function atur(login, usernameBaru, sandi) {
    const u = getUsers_().byLogin[login]; if (!u) throw new Error('Akun ' + login + ' tidak ada');
    withLock_(function () {
      const t = headerOf_(SH.USR), rg = t.sheet.getRange(u.row, 1, 1, t.h.length), r = rg.getValues()[0], salt = Utilities.getUuid();
      r[t.idx.sandi_salt] = salt; r[t.idx.sandi_hash] = hashPass_(sandi, salt);
      if (usernameBaru) r[t.idx.username] = usernameBaru;
      rg.setValues([r]); bump_('usr');
    });
  }
  ARGS.forEach(function (a) { atur(a[0], a[1], a[2]); });
})();`;
const SEED_EMAIL = `
(function () {
  const U = getUsers_(), pas = [['9990000001', 'siswa.satu@demo.sch.id'], ['9990000002', 'siswa.dua@demo.sch.id'], ['9990000003', 'siswa.tiga@demo.sch.id']];
  withLock_(function () {
    const t = headerOf_(SH.USR);
    const set = function (u, email) { if (!u) return; const rg = t.sheet.getRange(u.row, 1, 1, t.h.length), r = rg.getValues()[0]; if (!r[t.idx.email]) { r[t.idx.email] = email; rg.setValues([r]); } };
    pas.forEach(function (p) { set(U.byNisn[p[0]], p[1]); });
    set(U.byLogin['demo.guru'], 'guru@demo.sch.id'); set(U.byLogin['demo.pustakawan'], 'pustakawan@demo.sch.id'); set(U.byLogin['demo.kepsek'], 'kepsek@demo.sch.id');
    bump_('usr');
  });
})();`;
const SEED_EXTRA = `
(function () {
  const now = Date.now(), D = 864e5, H = 36e5;
  let x = 20260611; const acak = function () { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  const pilih = function (a) { return a[Math.floor(acak() * a.length)]; };
  const SISWA = [['9990000004','Ayu Lestari','X-1'],['9990000005','Bima Pratama','X-2'],['9990000006','Citra Maharani','X-2'],['9990000007','Dimas Saputra','XI MIPA 1'],
    ['9990000008','Eka Putri Wulandari','XI IPS 1'],['9990000009','Fajar Nugroho','XI IPS 1'],['9990000010','Gita Anjani','XII MIPA 2'],['9990000011','Hendra Wijaya','XII IPS 2'],['9990000012','Intan Permata Sari','XII MIPA 2']];
  withLock_(function () {
    const tu = headerOf_(SH.USR);
    SISWA.forEach(function (s) { pastikanKelas_(s[2]); });
    appendRows_(SH.USR, SISWA.map(function (s, i) { return rowFrom_(tu, { id: id_('U'), nama: s[1], peran: 'siswa', nisn: s[0], kelas: s[2], tingkat: tingkatDariKelas_(s[2]), status: 'AKTIF', dibuat: new Date(now - (60 - i) * D), sumber: 'CONTOH' }); }));
    bump_('usr'); bump_('ref');
  });
  const U = getUsers_(), list = U.list, siswa = list.filter(function (u) { return u.peran === 'siswa'; });
  const extra = SISWA.map(function (s) { return U.byNisn[s[0]]; });
  const staf = list.filter(function (u) { return u.peran !== 'siswa'; });
  const buku = getBooks_().filter(function (b) { return b.stok > 0; });
  const bulanIni = awalPeriode_('bulan');
  withLock_(function () {
    const tp = headerOf_(SH.PJM), tn = headerOf_(SH.POIN), pj = [], pn = [];
    const pt = function (u, p, j, ref, ket, t) { pn.push(rowFrom_(tn, { id: id_('N'), user_id: u.id, poin: p, jenis: j, ref: ref, keterangan: ket, oleh: 'CONTOH', waktu: new Date(t) })); };
    extra.forEach(function (u, i) {
      const n = 1 + (i % 4);
      for (let k = 0; k < n; k++) {
        const b = buku[(i + k * 2) % buku.length], dip = now - (8 + k * 9 + i) * D - 3 * H, tempo = akhirHari_(dip, 7);
        const telat = (i + k) % 5 === 4 ? 2 : 0, kemb = telat ? tempo + 2 * D : dip + (3 + (k % 3)) * D, poin = telat ? 10 : 15, id = id_('P');
        pj.push(rowFrom_(tp, { id: id, buku_id: b.id, user_id: u.id, status: 'DIKEMBALIKAN', diajukan: new Date(dip - 2 * H), dipinjam: new Date(dip), jatuh_tempo: new Date(tempo),
          dikembalikan: new Date(kemb), perpanjang: 0, petugas: 'Pustakawan Contoh', catatan: '', poin: poin, terlambat: telat }));
        pt(u, 10, 'PINJAM', id, b.judul, dip); if (!telat) pt(u, 5, 'TEPAT_WAKTU', id, b.judul, kemb);
      }
      // poin bulan berjalan agar papan peringkat "Bulan ini" langsung terisi
      const t0 = Math.max(bulanIni + 2 * H, now - 6 * D), tt = t0 + acak() * Math.max(H, now - H - t0);
      if (i % 3 === 0) pt(u, 5 + (i % 4) * 5, 'MANUAL', '', pilih(['Resensi buku terbaik minggu ini', 'Aktif di pojok baca kelas', 'Duta literasi kelas', 'Presentasi bedah buku']), tt);
      else pt(u, 10, 'PINJAM', '', 'Pinjam buku di perpustakaan', tt);
    });
    // dua pinjaman aktif tambahan: satu jatuh tempo besok (pengingat H-1)
    const ak = function (u, b, hariLalu) { const dip = now - hariLalu * D - 2 * H, id = id_('P');
      pj.push(rowFrom_(tp, { id: id, buku_id: b.id, user_id: u.id, status: 'DIPINJAM', diajukan: new Date(dip - H), dipinjam: new Date(dip), jatuh_tempo: new Date(akhirHari_(dip, 7)),
        dikembalikan: '', perpanjang: 0, petugas: 'Pustakawan Contoh', catatan: '', poin: 10, terlambat: 0 })); pt(u, 10, 'PINJAM', id, b.judul, dip); };
    const ens = buku.filter(function (b) { return /Ensiklopedia/.test(b.judul); })[0], newton = buku.filter(function (b) { return /Newton/.test(b.judul); })[0];
    if (ens) ak(extra[3], ens, 6); if (newton) ak(extra[6], newton, 2);
    appendRows_(SH.PJM, pj); appendRows_(SH.POIN, pn);
    ['pjm', 'poin'].forEach(bump_);
  });
  // Pengunjung offline (buku tamu) & online (aktivitas aplikasi) 13 hari terakhir
  withLock_(function () {
    const tk = headerOf_(SH.KJG), sk = sh_(SH.KJG), lr = sk.getLastRow(), w = tk.h.length;
    let kj = lr > 1 ? sk.getRange(2, 1, lr - 1, w).getValues() : [];
    const KEP = ['Membaca', 'Membaca', 'Meminjam', 'Mengembalikan', 'Belajar / Tugas', 'Belajar / Tugas', 'Diskusi'];
    const vis = function (u, nama, kel, kep, t) { const r = u ? roleById_(u.peran) : null;
      kj.push(rowFrom_(tk, { id: id_('V'), tanggal: hariKe_(new Date(t)), waktu: new Date(t), user_id: u ? u.id : '', nama: u ? u.nama : nama, identitas: u ? (u.nisn || u.username || '') : '',
        peran: u ? (r ? r.nama : u.peran) : 'Tamu', kelas: u ? u.kelas : kel, keperluan: kep, sumber: pilih(['KIOSK', 'KIOSK', 'PETUGAS']), petugas: 'CONTOH' })); };
    const tamu = [['Ibu Wali Murid', 'Orang tua siswa'], ['Pengawas Sekolah', 'Dinas Pendidikan'], ['Mahasiswa PPL', 'Universitas'], ['Alumni', 'Angkatan 2020']];
    for (let d = 13; d >= 1; d--) {
      const t = awalHari_(new Date(now - d * D)), hari = new Date(t + 12 * H).getUTCDay(), n = hari === 0 ? 0 : hari === 6 ? 2 : 3 + Math.floor(acak() * 5);
      const sudah = {};
      for (let i = 0; i < n; i++) { const u = pilih(siswa.concat(staf.filter(function (s) { return s.peran === 'guru'; }))); if (sudah[u.id]) continue; sudah[u.id] = 1;
        vis(u, '', '', pilih(KEP), t + (7 + acak() * 7) * H); }
      if (acak() < 0.35) { const g = pilih(tamu); vis(null, g[0], g[1], 'Lainnya', t + (9 + acak() * 4) * H); }
    }
    kj.sort(function (a, b) { return (a[tk.idx.tanggal] - b[tk.idx.tanggal]) || (new Date(a[tk.idx.waktu]) - new Date(b[tk.idx.waktu])); });
    if (lr > 1) sk.getRange(2, 1, lr - 1, w).clearContent();
    if (kj.length) sk.getRange(2, 1, kj.length, w).setValues(kj);
    // online
    const sa = sh_(SH.AKT), la = sa.getLastRow(), ta = headerOf_(SH.AKT), wa = ta.h.length;
    let ak = la > 1 ? sa.getRange(2, 1, la - 1, wa).getValues() : [];
    const orang = siswa.concat(staf);
    for (let d = 13; d >= 1; d--) {
      const t = awalHari_(new Date(now - d * D)), hari = new Date(t + 12 * H).getUTCDay(), pr = hari === 0 ? 0.25 : hari === 6 ? 0.4 : 0.55 + acak() * 0.3;
      orang.forEach(function (u) { if (acak() < pr) ak.push([hariKe_(new Date(t)), u.id, u.peran, u.tingkat || '', u.kelas || '', new Date(t + (6 + acak() * 15) * H)]); });
      const g = Math.floor(acak() * (hari === 0 ? 4 : 9)) + 1;
      for (let i = 0; i < g; i++) ak.push([hariKe_(new Date(t)), 'g_demo' + d + '_' + i, 'tamu', '', '', new Date(t + (8 + acak() * 12) * H)]);
    }
    ak.sort(function (a, b) { return a[0] - b[0]; });
    if (la > 1) sa.getRange(2, 1, la - 1, wa).clearContent();
    if (ak.length) sa.getRange(2, 1, ak.length, wa).setValues(ak);
  });
  return extra.length;
})();`;

async function seed() {
  W = freshWorld();
  execFn('setupAplikasi');
  execFn('isiDataContoh');
  backendEval(SEED_AKUN.replace('ARGS', JSON.stringify([['superadmin', 'demo.admin', SANDI], ['guru.contoh', 'demo.guru', SANDI]])));
  const SA = call('auth.staf', { id: 'demo.admin', sandi: SANDI }).data.token;
  call('adm.pengguna.simpan', { pengguna: { nama: 'Pustakawan Contoh', peran: 'pustakawan', username: 'demo.pustakawan', status: 'AKTIF' } }, SA);
  call('adm.pengguna.simpan', { pengguna: { nama: 'Kepala Sekolah Contoh', peran: 'manajemen', username: 'demo.kepsek', status: 'AKTIF' } }, SA);
  backendEval(SEED_AKUN.replace('ARGS', JSON.stringify([['demo.pustakawan', '', SANDI], ['demo.kepsek', '', SANDI]])));
  backendEval(SEED_EMAIL);
  call('adm.pengaturan.simpan', { bagian: 'identitas', nilai: { SCHOOL_NAME: 'SMA Negeri Contoh', KONTAK_BANTUAN: 'Situs demo — semua data fiktif' } }, SA);
  const ref = call('adm.ref', {}, SA).data;
  const kat = n => (ref.kategori.find(k => k.nama === n) || {}).id || '', mp = n => (ref.mapel.find(k => k.nama === n) || {}).id || '';
  [['Laskar Kata: Antologi Cerpen Pelajar', 'Komunitas Sastra Sekolah', 'Fiksi & Sastra', 'SEKOLAH', 'https://id.wikipedia.org/wiki/Cerita_pendek'],
    ['Atlas Geografi Indonesia', 'Tim Geografi', 'Referensi', 'PUBLIK', 'https://id.wikipedia.org/wiki/Geografi_Indonesia'],
    ['Sejarah Pergerakan Nasional', 'Tim MGMP Sejarah', 'Sejarah & Sosial', 'TERDAFTAR', 'https://id.wikipedia.org/wiki/Kebangkitan_Nasional_Indonesia'],
    ['Etika Digital untuk Pelajar', 'Tim Informatika', 'Sains & Teknologi', 'PUBLIK', 'https://id.wikipedia.org/wiki/Literasi_digital']]
    .forEach(e => call('adm.buku.simpan', { buku: { judul: e[0], penulis: e[1], kategori_id: kat(e[2]), akses: e[3], status: 'TERBIT', sumber: 'LINK', url: e[4], tahun: '2025', penerbit: 'Perpustakaan Sekolah', deskripsi: 'Bacaan contoh berupa tautan ke situs luar (dibuka di tab baru).' } }, SA));
  call('adm.buku.simpan', { buku: { judul: 'Modul Kimia: Stoikiometri', penulis: 'Tim MGMP Kimia', jenis: 'PELAJARAN', mapel_id: mp('Kimia'), tingkat: ['X'], tipe_materi: 'Modul Ajar', semester: '2', akses: 'SEKOLAH', status: 'TERBIT', sumber: 'LINK', url: 'https://id.wikipedia.org/wiki/Stoikiometri', tahun: '2025', deskripsi: 'Materi pelajaran kelas X berupa tautan.' } }, SA);
  try {
    const epub = new Uint8Array(await (await origFetch('demo/cerita.epub')).arrayBuffer());
    const up = call('unggah.mulai', { nama: 'cerita.epub', format: 'EPUB', ukuran: epub.length }, SA);
    const fin = call('unggah.potong', { uid: up.data.uid, i: 0, data: b64enc(epub) }, SA);
    call('adm.buku.simpan', { buku: { judul: 'Cerita Rakyat Nusantara', penulis: 'Tim Bahasa Indonesia', kategori_id: kat('Fiksi & Sastra'), akses: 'PUBLIK', status: 'TERBIT', sumber: 'UNGGAH', file_id: fin.data.fileId, ukuran: fin.data.ukuran, format: 'EPUB', deskripsi: 'Kumpulan cerita rakyat pendek dalam format EPUB.' } }, SA);
  } catch (e) { console.warn('EPUB contoh dilewati:', e); }
  backendEval(SEED_EXTRA);
  // aktivitas membaca & interaksi
  const tok = n => call('auth.siswa', { nisn: n }).data.token;
  const s1 = tok('9990000001'), s2 = tok('9990000002');
  const katalog = call('katalog', { per: 40 }, s1).data.items, byT = t => (katalog.find(b => b.judul === t) || {}).id;
  call('progres.simpan', { id: byT('Hukum Newton tentang Gerak'), hal: 2, total: 5, detik: 600 }, s1);
  call('progres.simpan', { id: byT('Panduan Menggunakan Perpustakaan Digital'), hal: 5, total: 5, detik: 400 }, s1);
  call('favorit.toggle', { id: byT('Membangun Kebiasaan Membaca') }, s1);
  call('progres.simpan', { id: byT('Panduan Menggunakan Perpustakaan Digital'), hal: 3, total: 5, detik: 300 }, s2);
  ['9990000004', '9990000007', '9990000010', '9990000012'].forEach((n, i) => {
    const t = tok(n), b = katalog.filter(x => x.format === 'PDF')[i % 3];
    if (b) call('progres.simpan', { id: b.id, hal: 1 + i, total: 5, detik: 300 + i * 240 }, t);
  });
  const G = call('auth.staf', { id: 'demo.guru', sandi: SANDI }).data.token;
  call('guru.rekomendasikan', { id: byT('Membangun Kebiasaan Membaca'), tingkat: ['X'], catatan: 'Baca minggu ini, kita diskusikan Jumat.' }, G);
  call('adm.pengumuman.simpan', { pengumuman: { judul: 'Selamat datang di situs DEMO', isi: 'Ini situs percobaan. Semua nama, buku, pinjaman, dan poin adalah data fiktif yang hanya tersimpan di browser Anda. Silakan coba semua fitur — tekan tombol DEMO di pojok kiri bawah untuk berganti akun atau mengembalikan data awal.', audiens: ['PUBLIK', 'SEMUA'], status: 'TERBIT', sematkan: true } }, SA);
  call('adm.pengumuman.simpan', { pengumuman: { judul: 'Jadwal Bedah Buku & Literasi Digital', isi: 'Bedah buku bulanan di aula setiap Jumat pekan kedua. Siswa kelas X wajib hadir.', audiens: ['PUBLIK', 'SEMUA'], status: 'TERBIT' } }, SA);
  try { execFn('pemeliharaan'); } catch (e) { /* */ }
  W.mails = []; W.logs = [];
  dirty = true;
}

/* ====================== 7. Siap + cegat panggilan API ====================== */
let gagal = '';
const ready = (async () => {
  status('Menyiapkan situs demo…');
  const code = await (await origFetch('demo/backend.txt?v=' + DATA_VER)).text();
  factory = new Function(ENV_KEYS.join(','), code + '\n;return { doPost: doPost, doGet: doGet, setupAplikasi: setupAplikasi, isiDataContoh: isiDataContoh, pemeliharaan: pemeliharaan, __eval: function (s) { return eval(s); } };');
  await IDB.open();
  const st = IDB.ok ? await IDB.get('world') : null;
  if (st && st.ver === DATA_VER) W = Object.assign(freshWorld(), st);
  else {
    status('Menyiapkan data contoh (hanya pada kunjungan pertama)…');
    await new Promise(r => setTimeout(r, 30));
    await seed();
    await flushSave();
  }
  setInterval(() => { if (document.visibilityState === 'visible') rawrun(() => { execFn('pemeliharaan'); markDirty(); }); }, 120000);
  setTimeout(() => rawrun(() => { execFn('pemeliharaan'); markDirty(); }), 4000);
})().catch(e => { gagal = e && e.message || String(e); console.error('[demo]', e); status('Demo gagal dimuat: ' + gagal); });
function rawrun(fn) { try { fn(); } catch (e) { console.warn('[demo]', e); } }

let antre = Promise.resolve();
function handle(body) {          // diproses berurutan, satu per satu (seperti kunci skrip)
  const p = antre.then(async () => {
    await ready;
    if (!factory) return JSON.stringify({ success: false, message: 'Situs demo gagal dimuat: ' + (gagal || 'muat ulang halaman.') });
    await syncTabs();
    let out, act = '';
    try { act = JSON.parse(body).action; } catch (e) { /* */ }
    pendingPrint = null;
    try { out = execPost(body); } catch (e) { console.error('[demo]', e); out = JSON.stringify({ success: false, message: 'Demo: ' + e.message }); }
    if (act === 'adm.laporan.pdf' && pendingPrint && out.indexOf('"success":true') > -1) laporanCetak = pendingPrint;
    markDirty();
    if (act === 'auth.keluar' || act === 'auth.staf' || act === 'auth.siswa') flushSave();
    if (W.mails.length !== mailCount) { mailCount = W.mails.length; setTimeout(updatePill, 0); }
    return fixUrls(out);
  });
  antre = p.catch(() => {});
  return p;
}
let laporanCetak = null, mailCount = 0;
const jsonResp = s => new Response(s, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
window.fetch = function (input, init) {
  const url = typeof input === 'string' ? input : (input && input.url) || '';
  if (url.indexOf(DEMO_URL) !== 0) return origFetch(input, init);
  return (async () => {
    const method = String((init && init.method) || 'GET').toUpperCase();
    if (method === 'GET') return jsonResp('{"success":true,"warm":0,"demo":true}');
    const b = init.body, body = typeof b === 'string' ? b : await new Response(b).text();
    return jsonResp(await handle(body));
  })();
};
const origBeacon = navigator.sendBeacon ? navigator.sendBeacon.bind(navigator) : null;
try {
  navigator.sendBeacon = function (url, data) {
    if (String(url).indexOf(DEMO_URL) !== 0) return origBeacon ? origBeacon(url, data) : false;
    (async () => { const s = typeof data === 'string' ? data : await new Response(data).text(); await handle(s); flushSave(); })();
    return true;
  };
} catch (e) { /* */ }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
window.addEventListener('pagehide', () => { flushSave(); });

/* ====================== 8. Tampilan demo: label, panel akun, email, reset ====================== */
function status(t) { const s = document.querySelector('.splash'); if (!s) return; let p = s.querySelector('.dm-status'); if (!p) { p = document.createElement('p'); p.className = 'dm-status'; s.appendChild(p); } p.textContent = t; }
const css = `
.dm-pill{position:fixed;left:calc(var(--side-w,0px) + 14px);bottom:14px;z-index:90;display:inline-flex;align-items:center;gap:8px;padding:8px 14px 8px 10px;border:0;border-radius:99px;background:#1E1A29;color:#fff;font:600 13px/1.2 Inter,system-ui,sans-serif;box-shadow:0 8px 20px -8px rgba(30,26,41,.6);cursor:pointer}
.dm-pill b{background:#F5B300;color:#1E1A29;border-radius:6px;padding:3px 7px;font:800 11px/1 'JetBrains Mono',monospace;letter-spacing:.06em}
.dm-pill .dm-n{background:#E5484D;color:#fff;border-radius:99px;min-width:18px;height:18px;display:inline-grid;place-items:center;font-size:11px;padding:0 5px}
.dm-pill:hover{background:#2C2640}.dm-pill:focus-visible{outline:3px solid #F5B300;outline-offset:2px}
@media (max-width:767px){.dm-pill{bottom:12px;left:10px;padding:6px 10px 6px 8px;font-size:12px}.dm-pill .dm-t{display:none}body:has(.bottom-nav) .dm-pill{bottom:calc(80px + env(safe-area-inset-bottom))}}
html.kiosk-on .dm-pill{opacity:.55}body:has(.sidebar.open) .dm-pill,body:has(.modal) .dm-pill{display:none}
.dm-back{position:fixed;inset:0;z-index:95;background:rgba(30,26,41,.45);display:flex;align-items:flex-end;justify-content:flex-start;padding:16px}
.dm-panel{width:min(460px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:auto;background:#fff;color:#1E1A29;border-radius:16px;box-shadow:0 24px 48px -16px rgba(0,0,0,.4);font:14px/1.5 Inter,system-ui,sans-serif;animation:dmIn .25s ease}
@keyframes dmIn{from{transform:translateY(12px);opacity:0}}
.dm-hd{padding:18px 20px 12px;border-bottom:1px solid #EEEAF4;display:flex;gap:12px;align-items:flex-start}
.dm-hd h2{font-size:17px;margin:0}.dm-hd p{margin:4px 0 0;color:#686177;font-size:13px}
.dm-x{margin-left:auto;border:0;background:#F4F1FA;border-radius:8px;width:34px;height:34px;font-size:18px;cursor:pointer;flex:none}
.dm-sec{padding:14px 20px;border-bottom:1px solid #EEEAF4}.dm-sec:last-child{border-bottom:0}
.dm-sec h3{font:700 11px/1 'JetBrains Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:#686177;margin:0 0 10px}
.dm-akun{display:grid;gap:6px}
.dm-a{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;text-align:left;width:100%;padding:9px 12px;border:1px solid #E5E1EE;border-radius:10px;background:#fff;cursor:pointer;font:inherit;color:inherit}
.dm-a:hover,.dm-a:focus-visible{border-color:#6B3FA0;background:#F7F3FC}.dm-a b{font-size:14px}.dm-a code{font:600 12px 'JetBrains Mono',monospace;color:#4E2A7E}
.dm-a small{grid-column:1/-1;color:#686177;font-size:12px}.dm-a .dm-go{grid-row:1/3;grid-column:2;font-weight:600;color:#6B3FA0;font-size:13px}
.dm-a.on{border-color:#5E9E34;background:#F3F9EE}
.dm-note{font-size:12.5px;color:#686177;margin:8px 0 0}
.dm-mail{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #F0EDF5;background:none;padding:8px 0;cursor:pointer;font:inherit;color:inherit}
.dm-mail b{display:block;font-size:13px}.dm-mail span{font-size:12px;color:#686177}
.dm-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid #E5E1EE;background:#fff;border-radius:8px;padding:8px 12px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer;color:#1E1A29}
.dm-btn.red{color:#C5303A;border-color:#F3C4C7}.dm-btn:hover{background:#F7F5FA}
.dm-lim{margin:0;padding-left:18px;font-size:12.5px;color:#49435A}.dm-lim li{margin:3px 0}
.dm-login{margin:0 0 18px;padding:14px;border:1px dashed #C9B7E6;border-radius:12px;background:#FBF9FE}
.dm-login b{font-size:13.5px}.dm-login p{margin:2px 0 10px;font-size:12.5px;color:#686177}
.dm-chips{display:flex;flex-wrap:wrap;gap:6px}
.dm-chip{border:1px solid #D9CCEE;background:#fff;color:#4E2A7E;border-radius:99px;padding:7px 12px;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer;min-height:36px}
.dm-chip:hover{background:#6B3FA0;color:#fff;border-color:#6B3FA0}
.dm-frame{width:100%;height:60vh;border:1px solid #E5E1EE;border-radius:10px;background:#fff}
.splash .dm-status{margin-top:14px;font:500 13px Inter,system-ui,sans-serif;color:#686177;text-align:center}
@media (max-width:767px){.dm-back{padding:10px;align-items:flex-end}.dm-panel{max-height:calc(100dvh - 20px)}}
@media (prefers-reduced-motion:reduce){.dm-panel{animation:none}}`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function pasangGaya() { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }

let pill = null;
function updatePill() {
  if (!pill) return;
  const n = W && W.mails ? W.mails.filter(m => m.t > Number(lsGet('spd_mail_seen') || 0)).length : 0;
  pill.innerHTML = '<b>DEMO</b><span class="dm-t">Akun &amp; data demo</span>' + (n ? '<span class="dm-n" title="Email simulasi baru">' + n + '</span>' : '');
}
function akunAktif() { try { const me = JSON.parse(localStorage.getItem('spd_me') || 'null'); return me; } catch (e) { return null; } }
async function masukSebagai(a, btn) {
  if (btn) { btn.disabled = true; btn.style.opacity = '.6'; }
  const r = a.nisn ? await SP.api('auth.siswa', { nisn: a.nisn }) : await SP.api('auth.staf', { id: a.login, sandi: SANDI });
  if (!r.success) { if (btn) { btn.disabled = false; btn.style.opacity = ''; } alert(r.message); return; }
  SP.Session.clear(); SP.Session.set(r.data.token, r.data.me);
  const me = r.data.me, next = me.staf && me.izin.indexOf('baca') < 0 ? '#/admin' : '#/';
  await flushSave();
  history.replaceState(null, '', location.pathname + location.search + next); location.reload();   // tanpa hashchange agar halaman lama tidak sempat merender
}
function bukaPanel() {
  const me = akunAktif();
  const back = document.createElement('div'); back.className = 'dm-back';
  const mails = (W && W.mails) || [];
  back.innerHTML = '<div class="dm-panel" role="dialog" aria-modal="true" aria-labelledby="dm-t"><div class="dm-hd"><div><h2 id="dm-t">Situs Demo Smapatispa</h2><p>Semua data di sini fiktif dan hanya tersimpan di browser ini. Tidak terhubung ke data sekolah yang asli.</p></div><button class="dm-x" data-x aria-label="Tutup">×</button></div>' +
    '<div class="dm-sec"><h3>Masuk sebagai</h3><div class="dm-akun">' + AKUN.map((a, i) => {
      const aktif = me && ((a.nisn && me.nisn === a.nisn) || (a.login && (me.username === a.login)));
      return '<button class="dm-a' + (aktif ? ' on' : '') + '" data-i="' + i + '"><span><b>' + esc(a.peran) + '</b> · <code>' + esc(a.nisn ? 'NISN ' + a.nisn : a.login) + '</code></span><span class="dm-go">' + (aktif ? 'Sedang aktif' : 'Masuk →') + '</span><small>' + esc(a.ket) + '</small></button>';
    }).join('') + '</div><p class="dm-note">Sandi semua akun staf: <code><b>' + SANDI + '</b></code> · Siswa cukup NISN (tanpa sandi). Siswa lain: NISN <code>9990000004</code>–<code>9990000012</code>.</p></div>' +
    '<div class="dm-sec"><h3>Email simulasi (' + mails.length + ')</h3>' + (mails.length ? mails.slice(0, 12).map((m, i) => '<button class="dm-mail" data-m="' + i + '"><b>' + esc(m.subject) + '</b><span>Kepada ' + esc(m.to) + ' · ' + new Date(m.t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</span></button>').join('')
      : '<p class="dm-note" style="margin:0">Belum ada. Email (bukti pinjam, pengingat, hadiah, aktivasi akun) tidak benar-benar dikirim — isinya bisa dilihat di sini.</p>') + '</div>' +
    '<div class="dm-sec"><h3>Batasan demo</h3><ul class="dm-lim"><li>Data hanya ada di browser ini; perangkat lain melihat data awal.</li><li>Tidak terhubung ke Google Sheets, Drive, atau Apps Script.</li><li>Laporan PDF dibuka sebagai halaman cetak — pilih "Simpan sebagai PDF".</li><li>Jangan memasukkan data asli siswa/guru.</li></ul>' +
    (IDB.ok ? '' : '<p class="dm-note" style="color:#C5303A">Penyimpanan browser diblokir (mode privat?) — perubahan hilang saat halaman ditutup.</p>') +
    '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="dm-btn red" data-reset>↺ Kembalikan data awal</button></div></div></div>';
  document.body.appendChild(back);
  lsSet('spd_mail_seen', String(Date.now())); updatePill();
  const tutup = () => { back.remove(); document.removeEventListener('keydown', esck); if (pill) pill.focus(); };
  const esck = e => { if (e.key === 'Escape') tutup(); };
  document.addEventListener('keydown', esck);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-x]')) tutup(); });
  back.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => masukSebagai(AKUN[+b.dataset.i], b)));
  back.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => lihatEmail(mails[+b.dataset.m], back)));
  back.querySelector('[data-reset]').addEventListener('click', resetDemo);
  setTimeout(() => { const f = back.querySelector('.dm-a'); if (f) f.focus(); }, 30);
}
function lihatEmail(m, back) {
  const p = back.querySelector('.dm-panel');
  p.innerHTML = '<div class="dm-hd"><div><h2>' + esc(m.subject) + '</h2><p>Kepada ' + esc(m.to) + ' · email simulasi (tidak dikirim)</p></div><button class="dm-x" data-x aria-label="Tutup">×</button></div><div class="dm-sec"><iframe class="dm-frame" sandbox title="Isi email"></iframe></div>';
  p.querySelector('iframe').srcdoc = m.html;
}
async function resetDemo() {
  if (!confirm('Kembalikan semua data demo ke keadaan awal? Perubahan Anda akan dihapus.')) return;
  clearTimeout(saveTimer); dirty = false;
  await IDB.del('world');
  try { Object.keys(localStorage).filter(k => k.indexOf('spd_') === 0).forEach(k => localStorage.removeItem(k)); sessionStorage.clear(); } catch (e) { /* */ }
  try { indexedDB.deleteDatabase('smapatispa-demo'); } catch (e) { /* */ }
  history.replaceState(null, '', location.pathname + location.search + '#/'); location.reload();
}
/* Kotak "Akun demo" di halaman masuk */
function kotakLogin() {
  const card = document.querySelector('[data-card]');
  if (!card || !document.getElementById('nisn') || card.querySelector('.dm-login')) return;
  const box = document.createElement('div'); box.className = 'dm-login';
  box.innerHTML = '<b>Akun demo — klik untuk langsung masuk</b><p>Sandi staf <code>' + SANDI + '</code> · siswa cukup NISN. Semua data fiktif.</p><div class="dm-chips">' +
    AKUN.map((a, i) => '<button type="button" class="dm-chip" data-i="' + i + '">' + esc(a.peran.replace('Siswa · ', 'Siswa ')) + '</button>').join('') + '</div>';
  const form = card.querySelector('form'); (form ? form.parentNode : card).insertBefore(box, form || card.firstChild);
  box.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => masukSebagai(AKUN[+b.dataset.i], b)));
}
/* Laporan PDF → halaman cetak */
function pasangCetak() {
  if (!window.UI || !UI.downloadB64 || UI.__demo) return;
  const asli = UI.downloadB64; UI.__demo = true;
  UI.downloadB64 = function (nama, b64, mime) {
    if (mime === 'application/pdf' && laporanCetak) {
      const html = laporanCetak.replace('</body>', '<div style="position:fixed;top:0;left:0;right:0;background:#1E1A29;color:#fff;padding:8px 14px;font:13px sans-serif" class="no-print">DEMO — pilih <b>Simpan sebagai PDF</b> pada jendela cetak.</div><style>@media print{.no-print{display:none}}body{padding-top:36px}@media print{body{padding-top:0}}</style><script>setTimeout(function(){print()},500)<\/script></body>');
      laporanCetak = null;
      const w = window.open('', '_blank');
      if (w) { w.document.open(); w.document.write(html); w.document.close(); return; }
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      if (UI.modal) UI.modal({ title: 'Laporan siap dicetak', body: '<p>Browser memblokir jendela baru. Buka laporan lalu pilih <b>Simpan sebagai PDF</b>.</p>', foot: '<a class="btn btn-primary" href="' + url + '" target="_blank" rel="noopener">Buka laporan</a>' });
      return;
    }
    return asli.apply(this, arguments);
  };
}
function judulDemo() { if (!/^DEMO · /.test(document.title)) document.title = 'DEMO · ' + document.title.replace(/^DEMO · /, ''); }
document.addEventListener('DOMContentLoaded', () => {
  pasangGaya();
  pill = document.createElement('button'); pill.className = 'dm-pill'; pill.type = 'button'; pill.setAttribute('aria-label', 'Situs demo: akun & data demo');
  pill.addEventListener('click', bukaPanel); document.body.appendChild(pill);
  ready.then(() => { mailCount = W ? W.mails.length : 0; updatePill(); });
  updatePill();
  const app = document.getElementById('app');
  new MutationObserver(() => { kotakLogin(); pasangCetak(); }).observe(app, { childList: true, subtree: true });
  const t = document.querySelector('title'); judulDemo();
  if (t) new MutationObserver(judulDemo).observe(t, { childList: true, characterData: true, subtree: true });
  setTimeout(pasangCetak, 0);
});
window.DEMO = { ready, reset: resetDemo, akun: AKUN, sandi: SANDI, _w: () => W, _call: (a, d, t) => call(a, d, t), _sha256: sha256, _md5: md5, _hmac: hmac256, _flush: flushSave };
})();
