/* ==========================================================================
   SIRKULASI (panel petugas)
   Peminjaman buku fisik · Buku tamu & pengunjung online/offline · Mode Kiosk · Poin & Hadiah
   ========================================================================== */
(function () {
'use strict';
const { ic, esc, $, $$, fmtN, fmtDate, fmtRel, api, Session, Router, qsBuild } = SP;
const page = App.page;
const head = (title, sub, actions, crumb) => '<div class="crumbs"><a href="#' + App.adminHome() + '">Panel Admin</a>' + ic('right', 'sm') + '<b>' + esc(crumb || title) + '</b></div>' +
  '<div class="page-head"><div><h1 class="page-title">' + esc(title) + '</h1><p class="page-sub">' + sub + '</p></div><div class="row wrap">' + (actions || '') + '</div></div>';
const jam = t => t ? new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
const tglJam = t => t ? fmtDate(t) + ' · ' + jam(t) : '—';
const dropPjm = () => { SP.cacheDrop('pjm_'); SP.cacheDrop('bd_'); SP.cacheDrop('kat_'); SP.cacheDrop('rank_'); SP.cacheDrop('adm_dash_'); };

/* ============================== PEMINJAMAN ============================== */
const TAB_PJ = [['menunggu', 'Menunggu Diambil', 'clock'], ['dipinjam', 'Sedang Dipinjam', 'swap'], ['terlambat', 'Terlambat', 'alert'], ['riwayat', 'Riwayat', 'history'], ['semua', 'Semua', 'list']];
const ST_LBL = { MENUNGGU: ['b-amber', 'Menunggu'], DIPINJAM: ['b-purple', 'Dipinjam'], DIKEMBALIKAN: ['b-green', 'Dikembalikan'], DIBATALKAN: ['b-gray', 'Dibatalkan'], DITOLAK: ['b-red', 'Ditolak'], KEDALUWARSA: ['b-gray', 'Tidak diambil'] };
function stBadge(x) {
  if (x.st === 'DIPINJAM' && x.terlambat) return '<span class="badge b-red">' + ic('alert', 'sm') + 'Terlambat ' + x.terlambat + ' hr</span>';
  const s = ST_LBL[x.st] || ['b-gray', x.st]; return '<span class="badge ' + s[0] + '">' + s[1] + '</span>' + (x.st === 'DIKEMBALIKAN' && x.terlambat ? ' <span class="badge b-amber">telat ' + x.terlambat + ' hr</span>' : '');
}
function peminjamCell(x) {
  return '<div class="row gap12">' + UI.avatar(x, 'sm') + '<div style="min-width:0"><b class="trunc" style="display:block">' + esc(x.nama) + '</b><div class="mono xs muted trunc">' + esc([x.kelas || x.peran, x.identitas].filter(Boolean).join(' · ')) + '</div></div></div>';
}
function bukuCell(x) {
  return '<div class="row gap12"><a class="thumb" href="#/buku/' + esc(x.bukuId) + '">' + UI.cover(x, 6) + '</a><div style="min-width:0"><b class="clamp2">' + esc(x.judul) + '</b><div class="mono xs muted">' + (x.rak ? 'Rak ' + esc(x.rak) : esc(x.penulis || '')) + '</div></div></div>';
}
function waktuCell(x) {
  if (x.st === 'MENUNGGU') return '<div class="small">Diajukan ' + fmtRel(x.diajukan) + '</div><div class="xs mono ' + (x.batasAmbil < Date.now() + 864e5 ? 'amber' : 'muted') + '">Ambil s.d. ' + fmtDate(x.batasAmbil) + '</div>';
  if (x.st === 'DIPINJAM') return '<div class="small">Tempo <b>' + fmtDate(x.tempo) + '</b></div><div class="xs mono ' + (x.terlambat ? 'red' : x.sisaHari <= 1 ? 'amber' : 'muted') + '">' +
    (x.terlambat ? 'lewat ' + x.terlambat + ' hari' : x.sisaHari <= 0 ? 'jatuh tempo hari ini' : 'sisa ' + x.sisaHari + ' hari') + (x.perp ? ' · diperpanjang ' + x.perp + '×' : '') + '</div>';
  return '<div class="small">' + (x.dipinjam ? fmtDate(x.dipinjam) + ' → ' + (x.kembali ? fmtDate(x.kembali) : '—') : 'Diajukan ' + fmtDate(x.diajukan)) + '</div>' + (x.petugas ? '<div class="xs muted">oleh ' + esc(x.petugas) + '</div>' : '');
}
function aksiCell(x) {
  if (x.st === 'MENUNGGU') return '<button class="btn btn-sm btn-accent" data-ak="serahkan" data-id="' + esc(x.id) + '">' + ic('check', 'sm') + 'Serahkan</button><button class="btn btn-sm btn-ghost" data-ak="tolak" data-id="' + esc(x.id) + '" aria-label="Tolak permintaan">' + ic('x', 'sm') + '</button>';
  if (x.st === 'DIPINJAM') return '<button class="btn btn-sm btn-primary" data-ak="kembali" data-id="' + esc(x.id) + '">' + ic('kembali', 'sm') + 'Terima Kembali</button><button class="btn btn-sm btn-outline" data-ak="perpanjang" data-id="' + esc(x.id) + '" aria-label="Perpanjang">' + ic('refresh', 'sm') + '</button>';
  return x.siswa && x.poin ? '<b class="mono ' + (x.poin > 0 ? 'green' : 'red') + '">' + (x.poin > 0 ? '+' : '') + x.poin + ' poin</b>' : '';
}
const ATURAN_F = [
  ['Peminjaman', [['LAMA_PINJAM_SISWA', 'Lama pinjam siswa', 'hari', 1, 60], ['LAMA_PINJAM_GURU', 'Lama pinjam guru & staf', 'hari', 1, 120], ['MAKS_PINJAM_SISWA', 'Maks. buku sekaligus (siswa)', 'buku', 1, 10],
    ['MAKS_PINJAM_GURU', 'Maks. buku sekaligus (guru)', 'buku', 1, 30], ['MAKS_PERPANJANG', 'Perpanjangan mandiri', 'kali', 0, 5], ['BATAS_AMBIL_HARI', 'Batas ambil permintaan', 'hari', 1, 14]]],
  ['Poin literasi siswa', [['POIN_PINJAM', 'Poin setiap meminjam', 'poin', 0, 1000], ['POIN_TEPAT_WAKTU', 'Bonus kembali tepat waktu', 'poin', 0, 1000], ['POIN_DENDA_HARI', 'Potongan per hari terlambat', 'poin', 0, 100],
    ['POIN_JEDA_HARI', 'Jeda poin untuk buku yang sama', 'hari', 0, 365], ['POIN_SELESAI_DIGITAL', 'Poin selesai membaca buku digital', 'poin', 0, 1000]]]
];
function aturanForm(el, A, done) {
  el.innerHTML = '<form class="panel" data-aturan novalidate style="padding:22px">' + ATURAN_F.map(g => '<h3 class="row" style="font-size:16px">' + ic(g[0] === 'Peminjaman' ? 'swap' : 'trophy', 'sm') + g[0] + '</h3><div class="grid3 mt12 mb16">' +
    g[1].map(f => '<div class="field"><label for="at_' + f[0] + '">' + f[1] + '</label><div class="inp-suf"><input id="at_' + f[0] + '" class="inp mono" type="number" min="' + f[3] + '" max="' + f[4] + '" name="' + f[0] + '" value="' + esc(A[f[0]]) + '"><span>' + f[2] + '</span></div></div>').join('') + '</div>').join('') +
    '<div class="row between panel" style="padding:12px 14px;gap:16px"><div><b>Kirim email peminjaman</b><div class="help">Bukti pinjam, pengingat H-1 jatuh tempo, pemberitahuan terlambat, dan penolakan — dikirim lewat antrean email.</div></div>' +
    '<label class="switch"><input type="checkbox" name="NOTIF_PINJAM" aria-label="Kirim email peminjaman" ' + (A.NOTIF_PINJAM !== 'off' ? 'checked' : '') + '><span class="tr"></span></label></div>' +
    '<div class="alert mt16">' + ic('info') + '<div>Poin hanya untuk akun <b>siswa</b>. Poin pinjam diberikan saat petugas menyerahkan buku (bukan saat mengajukan), sehingga tidak bisa dicurangi dengan pengajuan berulang. Jeda mencegah poin ganda untuk buku yang sama.</div></div>' +
    '<div class="row end mt16"><span class="err-text" data-err></span><button class="btn btn-primary" data-ok>' + ic('check', 'sm') + 'Simpan Aturan</button></div></form>';
  $('[data-aturan]', el).onsubmit = async e => {
    e.preventDefault();
    const f = e.currentTarget, bb = $('[data-ok]', f), nilai = {};
    ATURAN_F.forEach(g => g[1].forEach(x => { nilai[x[0]] = f[x[0]].value; }));
    nilai.NOTIF_PINJAM = f.NOTIF_PINJAM.checked ? 'on' : 'off';
    UI.btnBusy(bb, true, 'Menyimpan…');
    const r = await api('adm.pinjam.aturan', { nilai });
    UI.btnBusy(bb, false);
    if (UI.toastRes(r)) { dropPjm(); App.reloadBoot(); done && done(); }
  };
}
page('/admin/peminjaman', async ctx => {
  const el = ctx.el, q = Object.assign({ tab: 'menunggu', hal: '1', per: '25' }, ctx.query);
  const go = (p, keep) => Router.go('/admin/peminjaman' + qsBuild(Object.assign({}, q, p, keep ? {} : { hal: '1' })));
  el.innerHTML = head('Peminjaman Buku', 'Layani permintaan pinjam, serahkan buku, dan terima pengembalian. Poin literasi siswa dihitung otomatis.',
    (Session.can('kunjungan.kelola') ? '<a class="btn btn-outline" href="#/kiosk">' + ic('kiosk', 'sm') + 'Mode Kiosk</a>' : '') +
    '<button class="btn btn-primary" data-baru>' + ic('plus', 'sm') + 'Pinjamkan Buku</button>', 'Peminjaman') +
    '<div class="today-strip" data-today></div>' +
    '<div class="tabs tabs-scroll" data-tabs>' + TAB_PJ.map(t => '<button class="' + (q.tab === t[0] ? 'on' : '') + '" data-t="' + t[0] + '">' + ic(t[2], 'sm') + t[1] + ' <span class="badge ' + (t[0] === 'terlambat' ? 'b-red' : 'b-gray') + '" data-n="' + t[0] + '">…</span></button>').join('') +
    '<button class="' + (q.tab === 'aturan' ? 'on' : '') + '" data-t="aturan">' + ic('settings', 'sm') + 'Aturan & Poin</button></div>' +
    (q.tab !== 'aturan' ? '<div class="filters"><div class="inp-wrap" style="max-width:520px">' + ic('search', 'sm') + '<input class="inp" data-q placeholder="Cari kode pinjam, nama, NISN, kelas, atau judul…" value="' + esc(q.q || '') + '"></div></div>' : '') +
    '<div data-list>' + UI.skRows(6) + '</div>';
  $$('[data-t]', el).forEach(b => b.onclick = () => go({ tab: b.dataset.t, q: '' }));
  const qi = $('[data-q]', el); if (qi) qi.addEventListener('input', SP.debounce(e => go({ q: e.target.value.trim() }), 450));
  $('[data-baru]', el).onclick = () => pinjamDrawer(null, () => load());
  let D = null;
  const load = async () => {
    const r = await api('adm.pinjam.daftar', { tab: q.tab === 'aturan' ? 'menunggu' : q.tab, q: q.q || '', hal: Number(q.hal), per: Number(q.per) });
    if (!ctx.alive()) return;
    if (!r.success) { $('[data-list]', el).innerHTML = UI.errorBox(r.message); return; }
    D = r.data;
    Object.keys(D.hitung).forEach(k => { const n = $('[data-n="' + k + '"]', el); if (n) { n.textContent = D.hitung[k]; n.classList.toggle('hide', k === 'terlambat' && !D.hitung[k]); } });
    $('[data-today]', el).innerHTML = '<span>' + ic('swap', 'sm') + 'Hari ini: <b>' + D.hariIni.dipinjam + '</b> buku dipinjam</span><span>' + ic('kembali', 'sm') + '<b>' + D.hariIni.kembali + '</b> dikembalikan</span>' +
      (D.hitung.menunggu ? '<span class="amber">' + ic('clock', 'sm') + '<b>' + D.hitung.menunggu + '</b> permintaan menunggu</span>' : '') + (D.hitung.terlambat ? '<span class="red">' + ic('alert', 'sm') + '<b>' + D.hitung.terlambat + '</b> terlambat</span>' : '');
    if (q.tab === 'aturan') { aturanForm($('[data-list]', el), D.aturan, load); return; }
    const L = D.items;
    $('[data-list]', el).innerHTML = L.length ? '<div class="tbl-wrap"><div class="tbl-scroll"><table class="tbl cards pj-tbl"><thead><tr><th>Kode</th><th>Peminjam</th><th>Buku</th><th>Status</th><th>Waktu</th><th class="r">Aksi</th></tr></thead><tbody>' +
      L.map(x => '<tr class="' + (x.terlambat && x.st === 'DIPINJAM' ? 'row-red' : '') + '"><td data-l="Kode"><b class="mono">' + esc(x.kode) + '</b></td><td data-l="Peminjam">' + peminjamCell(x) + '</td><td data-l="Buku">' + bukuCell(x) + '</td>' +
        '<td data-l="Status">' + stBadge(x) + '</td><td data-l="Waktu">' + waktuCell(x) + '</td><td class="r"><div class="row end wrap" style="gap:6px">' + aksiCell(x) + '</div></td></tr>').join('') +
      '</tbody></table></div>' + UI.pager({ total: D.total, hal: D.hal, halaman: D.halaman, per: D.per, unit: 'transaksi', perOpts: [25, 50, 100] }) + '</div>'
      : '<div class="panel">' + UI.empty(q.tab === 'terlambat' ? 'checkc' : 'swap', q.q ? 'Tidak ditemukan' : q.tab === 'menunggu' ? 'Tidak ada permintaan menunggu' : q.tab === 'terlambat' ? 'Tidak ada yang terlambat' : 'Belum ada data',
        q.q ? 'Tidak ada transaksi yang cocok dengan "' + esc(q.q) + '".' : q.tab === 'menunggu' ? 'Permintaan pinjam dari siswa & guru akan muncul di sini. Anda juga bisa langsung meminjamkan buku di meja layanan.' : q.tab === 'terlambat' ? 'Semua peminjam mengembalikan tepat waktu. Hebat!' : '',
        q.tab === 'menunggu' ? '<button class="btn btn-primary" data-baru2>' + ic('plus', 'sm') + 'Pinjamkan Buku</button>' : '') + '</div>';
    const b2 = $('[data-baru2]', el); if (b2) b2.onclick = () => pinjamDrawer(null, () => load());
    UI.bindPager(el, p => go({ hal: String(p) }, true), p => go({ per: String(p) }));
    $$('[data-ak]', el).forEach(b => b.onclick = () => aksiPinjam(b.dataset.ak, L.find(x => x.id === b.dataset.id), D.aturan, () => load()));
  };
  await load();
}, { izin: 'pinjam.kelola' });

async function aksiPinjam(aksi, x, A, done) {
  if (!x) return;
  const lama = x.siswa ? Number(A.LAMA_PINJAM_SISWA || 7) : Number(A.LAMA_PINJAM_GURU || 14);
  const kirim = async (bb, extra) => {
    if (bb) UI.btnBusy(bb, true);
    const r = await api('adm.pinjam.aksi', Object.assign({ id: x.id, aksi }, extra || {}));
    if (bb) UI.btnBusy(bb, false);
    if (!UI.toastRes(r)) return false;
    dropPjm();
    if (aksi === 'kembali' && r.data && r.data.poin > 0 && window.FX) FX.confetti();
    done && done(); return true;
  };
  const info = '<div class="pj-sum">' + UI.cover(x, 7) + '<div style="min-width:0"><b class="clamp2">' + esc(x.judul) + '</b><div class="small muted">' + esc(x.nama) + (x.kelas ? ' · ' + esc(x.kelas) : '') + '</div><div class="mono xs muted">Kode ' + esc(x.kode) + (x.rak ? ' · Rak ' + esc(x.rak) : '') + '</div></div></div>';
  if (aksi === 'serahkan' || aksi === 'perpanjang') {
    const m = UI.modal({ title: aksi === 'serahkan' ? 'Serahkan buku' : 'Perpanjang peminjaman', body: info +
      '<div class="field mt16"><label for="pj-h">' + (aksi === 'serahkan' ? 'Lama pinjam' : 'Tambah waktu') + '</label><div class="inp-suf"><input id="pj-h" class="inp mono" type="number" min="1" max="120" value="' + lama + '"><span>hari</span></div>' +
      '<span class="help">' + (aksi === 'serahkan' ? 'Jatuh tempo dihitung dari hari ini.' + (x.siswa ? ' Siswa otomatis mendapat poin pinjam.' : '') : 'Dihitung dari jatuh tempo sekarang (' + fmtDate(x.tempo) + ').') + '</span></div>',
      foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-accent" data-ok>' + ic('check', 'sm') + (aksi === 'serahkan' ? 'Serahkan' : 'Perpanjang') + '</button>' });
    $('[data-ok]', m.el).onclick = async e => { if (await kirim(e.currentTarget, { hari: Number($('#pj-h', m.el).value) || lama })) m.close(); };
    return;
  }
  if (aksi === 'kembali') {
    const tel = x.terlambat, Ap = { tepat: Number(A.POIN_TEPAT_WAKTU || 0), denda: Number(A.POIN_DENDA_HARI || 0) };
    const est = !x.siswa ? '' : tel ? (Ap.denda ? '<div class="alert amber mt12">' + ic('alert') + '<div>Terlambat ' + tel + ' hari → poin siswa berkurang <b>' + Math.min(50, tel * Ap.denda) + '</b>.</div></div>' : '<div class="alert amber mt12">' + ic('alert') + '<div>Terlambat ' + tel + ' hari — tidak ada bonus tepat waktu.</div></div>')
      : Ap.tepat ? '<div class="alert green mt12">' + ic('trophy') + '<div>Tepat waktu → siswa mendapat bonus <b>+' + Ap.tepat + ' poin</b>.</div></div>' : '';
    const m = UI.modal({ title: 'Terima pengembalian', body: info + est + '<div class="field mt16"><label for="pj-c">Catatan kondisi buku (opsional)</label><input id="pj-c" class="inp" maxlength="200" placeholder="Contoh: sampul sedikit sobek"></div>',
      foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary" data-ok>' + ic('kembali', 'sm') + 'Terima Kembali</button>' });
    $('[data-ok]', m.el).onclick = async e => { if (await kirim(e.currentTarget, { catatan: $('#pj-c', m.el).value })) m.close(); };
    return;
  }
  if (aksi === 'tolak') {
    const m = UI.modal({ title: 'Tolak permintaan pinjam', body: info + '<div class="field mt16"><label for="pj-a">Alasan (dikirim ke peminjam)</label><input id="pj-a" class="inp" maxlength="200" placeholder="Contoh: buku sedang diperbaiki"></div>',
      foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-danger" data-ok>Tolak</button>' });
    $('[data-ok]', m.el).onclick = async e => { if (await kirim(e.currentTarget, { catatan: $('#pj-a', m.el).value })) m.close(); };
  }
}

/** Laci "Pinjamkan Buku": pilih anggota + buku dengan pencarian cepat */
function pinjamDrawer(pre, done) {
  let U = null, B = null;
  const d = UI.drawer({ title: 'Pinjamkan buku', sub: 'Untuk peminjaman langsung di meja layanan. Bila anggota sudah mengajukan, permintaannya otomatis diserahkan.',
    body: '<div class="field"><label for="pd-u">1 · Peminjam</label><div class="inp-wrap">' + ic('user', 'sm') + '<input id="pd-u" class="inp" autocomplete="off" placeholder="Ketik NISN, NIP, nama, atau email…"></div><div class="ac-list" data-ru></div><div data-su></div></div>' +
      '<div class="field mt16"><label for="pd-b">2 · Buku</label><div class="inp-wrap">' + ic('book', 'sm') + '<input id="pd-b" class="inp" autocomplete="off" placeholder="Ketik judul, penulis, ISBN, atau kode rak…"></div><div class="ac-list" data-rb></div><div data-sb></div></div>' +
      '<div class="field mt16"><label for="pd-h">3 · Lama pinjam</label><div class="inp-suf" style="max-width:200px"><input id="pd-h" class="inp mono" type="number" min="1" max="120" placeholder="otomatis"><span>hari</span></div><span class="help">Kosongkan untuk memakai aturan (siswa / guru).</span></div><p class="err" data-err></p>',
    foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-accent" data-ok disabled>' + ic('check', 'sm') + 'Pinjamkan</button>' });
  const el = d.el, okb = $('[data-ok]', el);
  const cek = () => { okb.disabled = !(U && B); };
  const uCard = u => '<div class="pick-card">' + UI.avatar(u, 'sm') + '<div style="min-width:0;flex:1"><b class="trunc" style="display:block">' + esc(u.nama) + '</b><div class="mono xs muted">' + esc([u.kelas || u.peran, u.identitas].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="xs mt8">' + (u.bolehPinjam ? '<span class="badge ' + (u.aktif >= u.maks ? 'b-amber' : 'b-gray') + '">' + u.aktif + ' / ' + u.maks + ' dipinjam</span>' : '<span class="badge b-red">Peran tidak boleh meminjam</span>') + (u.terlambat ? ' <span class="badge b-red">' + u.terlambat + ' terlambat</span>' : '') + (u.siswa ? ' <span class="badge b-purple">dapat poin</span>' : '') + '</div></div><button class="btn-icon sm" data-x aria-label="Ganti">' + ic('x', 'sm') + '</button></div>';
  const bCard = b => '<div class="pick-card"><span class="thumb" style="width:40px">' + UI.cover(b, 6) + '</span><div style="min-width:0;flex:1"><b class="clamp2">' + esc(b.judul) + '</b><div class="mono xs muted">' + (b.rak ? 'Rak ' + esc(b.rak) + ' · ' : '') + esc(b.penulis || '') + '</div>' +
    '<div class="xs mt8">' + UI.stockBadge(b) + '</div></div><button class="btn-icon sm" data-x aria-label="Ganti">' + ic('x', 'sm') + '</button></div>';
  const ac = (inp, box, sel, jenis, row, pick) => {
    let seq = 0;
    inp.addEventListener('input', SP.debounce(async () => {
      const v = inp.value.trim(), my = ++seq;
      if (v.length < 2) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="ac-it muted small">Mencari…</div>';
      const r = await api('adm.pinjam.cari', { q: v, jenis });
      if (my !== seq) return;
      const L = r.success ? r.data : [];
      box.innerHTML = L.length ? L.map((x, i) => '<button type="button" class="ac-it" data-i="' + i + '">' + row(x) + '</button>').join('') : '<div class="ac-it muted small">' + (r.success ? 'Tidak ditemukan.' : esc(r.message)) + '</div>';
      $$('[data-i]', box).forEach(b => b.onclick = () => pick(L[Number(b.dataset.i)]));
    }, 300));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const f = $('[data-i]', box); if (f) f.click(); } });
  };
  const setU = u => { U = u; $('[data-ru]', el).innerHTML = ''; $('#pd-u', el).closest('.inp-wrap').classList.toggle('hide', !!u); $('[data-su]', el).innerHTML = u ? uCard(u) : '';
    if (u) $('[data-su] [data-x]', el).onclick = () => { setU(null); $('#pd-u', el).focus(); }; cek(); if (u && !B) $('#pd-b', el).focus(); };
  const setB = b => { B = b; $('[data-rb]', el).innerHTML = ''; $('#pd-b', el).closest('.inp-wrap').classList.toggle('hide', !!b); $('[data-sb]', el).innerHTML = b ? bCard(b) : '';
    if (b) $('[data-sb] [data-x]', el).onclick = () => { setB(null); $('#pd-b', el).focus(); }; cek(); };
  ac($('#pd-u', el), $('[data-ru]', el), 'u', '', u => UI.avatar(u, 'sm') + '<span style="min-width:0"><b class="trunc" style="display:block">' + esc(u.nama) + '</b><span class="mono xs muted">' + esc([u.kelas || u.peran, u.identitas].filter(Boolean).join(' · ')) + '</span></span>' + (u.terlambat ? '<span class="badge b-red">terlambat</span>' : ''), setU);
  ac($('#pd-b', el), $('[data-rb]', el), 'b', 'buku', b => '<span style="min-width:0;flex:1"><b class="trunc" style="display:block">' + esc(b.judul) + '</b><span class="mono xs muted">' + (b.rak ? 'Rak ' + esc(b.rak) : esc(b.penulis || '')) + '</span></span>' + UI.stockBadge(b, true), setB);
  if (pre && pre.buku) setB(pre.buku);
  setTimeout(() => $('#pd-u', el).focus(), 80);
  const kirim = async paksa => {
    $('[data-err]', el).textContent = '';
    UI.btnBusy(okb, true, 'Memproses…');
    const r = await api('adm.pinjam.buat', { user: U.id, buku: B.id, hari: Number($('#pd-h', el).value) || '', paksa: !!paksa });
    UI.btnBusy(okb, false); cek();
    if (!r.success && r.code === 'KONFIRMASI') {
      if (await UI.confirmDlg(esc(r.message) + '<br><br>Tetap pinjamkan buku ini?', { ok: 'Tetap pinjamkan', title: 'Perlu konfirmasi' })) return kirim(true);
      return;
    }
    if (!r.success) { $('[data-err]', el).textContent = r.message; return; }
    UI.toast(r.message); dropPjm(); d.close(); done && done();
  };
  okb.onclick = () => kirim(false);
}
App.pinjamDrawer = pinjamDrawer;

/* ============================== BUKU TAMU & PENGUNJUNG ============================== */
const RENTANG = [['hari', 'Hari ini', 0], ['7', '7 hari', 6], ['30', '30 hari', 29], ['90', '90 hari', 89]];
const SUMBER = { KIOSK: ['b-purple', 'Kiosk'], PETUGAS: ['b-gray', 'Petugas'], OTOMATIS: ['b-green', 'Otomatis'] };
const isoHari = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
page('/admin/kunjungan', async ctx => {
  const el = ctx.el, q = Object.assign({ r: '7' }, ctx.query), boleh = Session.can('kunjungan.kelola');
  const go = p => Router.go('/admin/kunjungan' + qsBuild(Object.assign({}, q, p)));
  const now = new Date(), r0 = RENTANG.find(x => x[0] === q.r);
  const sampai = q.sampai ? new Date(q.sampai + 'T00:00:00').getTime() : new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dari = q.dari ? new Date(q.dari + 'T00:00:00').getTime() : sampai - (r0 ? r0[2] : 6) * 864e5;
  el.innerHTML = head('Buku Tamu & Pengunjung', 'Catat kunjungan ke perpustakaan (offline) dan bandingkan dengan pengunjung aplikasi (online).',
    (Session.can('laporan.lihat') ? '<a class="btn btn-outline" href="#/admin/laporan?jenis=kunjungan">' + ic('download', 'sm') + 'Laporan</a>' : '') +
    (boleh ? '<a class="btn btn-outline" href="#/kiosk">' + ic('kiosk', 'sm') + 'Mode Kiosk</a><button class="btn btn-primary" data-catat>' + ic('plus', 'sm') + 'Catat Kunjungan</button>' : ''), 'Pengunjung') +
    '<div class="filters"><div class="row wrap between" style="gap:12px"><div class="seg" data-rg>' + RENTANG.map(x => '<button data-v="' + x[0] + '" class="' + (!q.dari && q.r === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' +
    '<div class="row wrap" style="gap:8px"><input class="inp mono" type="date" data-dari value="' + isoHari(dari) + '" aria-label="Dari tanggal" style="width:auto"><span class="muted">–</span><input class="inp mono" type="date" data-sampai value="' + isoHari(sampai) + '" aria-label="Sampai tanggal" style="width:auto"></div>' +
    '<div class="inp-wrap" style="min-width:220px;flex:1;max-width:340px">' + ic('search', 'sm') + '<input class="inp" data-q placeholder="Cari nama, NISN, kelas, keperluan…" value="' + esc(q.q || '') + '"></div></div></div>' +
    '<div data-body><div class="kpi-grid">' + Array(4).fill('<div class="kpi">' + UI.skBlock(64) + '</div>').join('') + '</div>' + UI.skBlock(260) + '</div>';
  UI.segInit($('[data-rg]', el), v => go({ r: v, dari: '', sampai: '' }));
  const dch = () => go({ dari: $('[data-dari]', el).value, sampai: $('[data-sampai]', el).value, r: '' });
  $('[data-dari]', el).onchange = dch; $('[data-sampai]', el).onchange = dch;
  $('[data-q]', el).addEventListener('input', SP.debounce(e => go({ q: e.target.value.trim() }), 450));
  const cb = $('[data-catat]', el); if (cb) cb.onclick = () => catatModal(null, () => load());
  const load = async () => {
    const r = await api('adm.kunjungan', { dari, sampai, q: q.q || '' });
    if (!ctx.alive()) return;
    if (!r.success) { $('[data-body]', el).innerHTML = UI.errorBox(r.message); return; }
    const d = r.data, R = d.ringkas;
    const kpi = (t, v, s, i, cls) => '<div class="kpi ' + (cls || '') + '"><div class="t">' + t + ic(i, 'sm') + '</div><div class="v" data-count="' + v + '">0</div><div class="s">' + s + '</div></div>';
    const tot = R.online + R.offline;
    $('[data-body]', el).innerHTML = '<div class="kpi-grid">' + kpi('Pengunjung offline', R.offline, fmtN(R.orang) + ' orang berbeda', 'door', 'kpi-off') + kpi('Pengunjung online', R.online, fmtN(R.onlineAnggota) + ' anggota · ' + fmtN(R.onlineTamu) + ' tamu', 'digital', 'kpi-on') +
      kpi('Total kunjungan', tot, tot ? Math.round(R.offline / tot * 100) + '% datang langsung' : 'Belum ada kunjungan', 'users') + kpi('Rata-rata offline / hari', d.harian.length ? Math.round(R.offline / d.harian.length) : 0, d.harian.length + ' hari dalam rentang', 'activity') + '</div>' +
      '<div class="charts-2"><div class="chart-card"><h3>Online vs offline</h3><div class="sub">Online = orang yang membuka aplikasi per hari · offline = orang yang datang ke perpustakaan per hari</div><div data-k1 class="mt12"></div></div>' +
      '<div class="chart-card"><h3>Kunjungan per hari</h3><div class="sub">' + fmtDate(d.dari) + ' – ' + fmtDate(d.sampai) + '</div><div data-k2 class="mt12"></div></div></div>' +
      '<div class="charts-2b"><div class="chart-card"><h3>Keperluan berkunjung</h3><div class="sub">Pengunjung offline</div><div data-k3 class="mt12"></div></div><div class="chart-card"><h3>Pengunjung offline per peran</h3><div class="sub">Siswa, guru, staf, dan tamu</div><div data-k4 class="mt12"></div></div></div>' +
      '<section class="section"><div class="sec-head"><div class="sec-title"><span class="bar"></span>Daftar kunjungan offline <span class="badge b-white b-mono">' + fmtN(d.total) + '</span></div></div>' +
      (d.items.length ? '<div class="tbl-wrap"><div class="tbl-scroll"><table class="tbl cards"><thead><tr><th>Waktu</th><th>Pengunjung</th><th>Peran / Kelas</th><th>Keperluan</th><th>Sumber</th>' + (boleh ? '<th></th>' : '') + '</tr></thead><tbody>' +
        d.items.slice(0, 300).map(k => '<tr><td data-l="Waktu" class="mono small">' + fmtDate(k.t) + '<div class="xs muted">' + jam(k.t) + '</div></td><td data-l="Pengunjung"><b>' + esc(k.nama) + '</b>' + (k.identitas ? '<div class="mono xs muted">' + esc(k.identitas) + '</div>' : '') + '</td>' +
          '<td data-l="Peran" class="small">' + esc(k.peran || 'Tamu') + (k.kelas ? '<div class="xs muted">' + esc(k.kelas) + '</div>' : '') + '</td><td data-l="Keperluan"><span class="badge b-white">' + esc(k.keperluan) + '</span></td>' +
          '<td data-l="Sumber"><span class="badge ' + (SUMBER[k.sumber] || SUMBER.PETUGAS)[0] + '">' + (SUMBER[k.sumber] || SUMBER.PETUGAS)[1] + '</span>' + (k.petugas ? '<div class="xs muted">' + esc(k.petugas) + '</div>' : '') + '</td>' +
          (boleh ? '<td class="r"><button class="btn-icon sm" data-hapus="' + esc(k.id) + '" aria-label="Hapus kunjungan ' + esc(k.nama) + '">' + ic('trash', 'sm') + '</button></td>' : '') + '</tr>').join('') +
        '</tbody></table></div>' + (d.total > 300 ? '<div class="pager"><span class="muted small">Menampilkan 300 terbaru dari ' + fmtN(d.total) + '. Gunakan Laporan untuk data lengkap.</span></div>' : '') + '</div>'
        : '<div class="panel">' + UI.empty('door', 'Belum ada kunjungan offline', 'Catat pengunjung lewat tombol <b>Catat Kunjungan</b>, atau pasang <b>Mode Kiosk</b> di meja depan perpustakaan agar siswa mengisi NISN sendiri.', boleh ? '<a class="btn btn-accent" href="#/kiosk">' + ic('kiosk', 'sm') + 'Buka Mode Kiosk</a>' : '') + '</div>') + '</section>';
    UI.countUp(el);
    Charts.donut($('[data-k1]', el), [{ x: 'Online (aplikasi)', y: R.online, c: 'primary' }, { x: 'Offline (datang ke perpustakaan)', y: R.offline, c: 'accent' }], { tetap: true, unit: 'kunjungan', label: 'Pengunjung online dan offline' });
    Charts.bars2($('[data-k2]', el), d.harian, { series: [{ k: 'online', n: 'Online', c: 'primary' }, { k: 'offline', n: 'Offline', c: 'accent' }], unit: 'orang', label: 'Kunjungan per hari' });
    Charts.barH($('[data-k3]', el), d.perKeperluan, { unit: 'kunjungan', label: 'Keperluan berkunjung' });
    Charts.donut($('[data-k4]', el), d.perPeran, { unit: 'orang', label: 'Pengunjung offline per peran' });
    $$('[data-hapus]', el).forEach(b => b.onclick = async () => {
      if (!(await UI.confirmDlg('Hapus catatan kunjungan ini?', { danger: true, ok: 'Hapus' }))) return;
      if (UI.toastRes(await api('adm.kunjungan.hapus', { id: b.dataset.hapus }))) { SP.cacheDrop('adm_dash_'); load(); }
    });
  };
  await load();
}, { izin: 'kunjungan.kelola' });

const KEP = ['Membaca', 'Meminjam', 'Mengembalikan', 'Belajar / Tugas', 'Diskusi', 'Lainnya'];
function catatModal(pre, done) {
  let tamu = false, kep = 'Membaca';
  const m = UI.modal({ title: 'Catat kunjungan', sub: 'Satu orang dihitung sekali per hari.',
    body: '<div class="seg full" data-jn><button class="on" data-v="0">' + ic('cap', 'sm') + 'Warga sekolah</button><button data-v="1">' + ic('user', 'sm') + 'Tamu</button></div>' +
      '<div data-w class="field mt16"><label for="kc-i">NISN / NIP / email</label><input id="kc-i" class="inp mono" autocomplete="off" placeholder="Contoh: 0081234567"></div>' +
      '<div data-tm class="hide mt16"><div class="field"><label for="kc-n">Nama tamu</label><input id="kc-n" class="inp" maxlength="80"></div><div class="grid2 mt12"><div class="field"><label for="kc-s">Instansi / asal</label><input id="kc-s" class="inp" maxlength="80" placeholder="Contoh: Orang tua siswa"></div>' +
      '<div class="field"><label for="kc-k">Kontak (opsional)</label><input id="kc-k" class="inp" maxlength="60"></div></div></div>' +
      '<div class="field mt16"><label>Keperluan</label><div class="chips-row" data-kep>' + KEP.map((k, i) => '<button type="button" class="chip ' + (i ? '' : 'on') + '" data-k="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div></div><p class="err" data-err></p>',
    foot: '<button class="btn btn-outline" data-close>Tutup</button><button class="btn btn-primary" data-ok>' + ic('check', 'sm') + 'Catat</button>' });
  const el = m.el;
  UI.segInit($('[data-jn]', el), v => { tamu = v === '1'; $('[data-w]', el).classList.toggle('hide', tamu); $('[data-tm]', el).classList.toggle('hide', !tamu); (tamu ? $('#kc-n', el) : $('#kc-i', el)).focus(); });
  $$('[data-k]', el).forEach(b => b.onclick = () => { kep = b.dataset.k; $$('[data-k]', el).forEach(x => x.classList.toggle('on', x === b)); });
  setTimeout(() => $('#kc-i', el).focus(), 60);
  const kirim = async e => {
    const bb = $('[data-ok]', el); $('[data-err]', el).textContent = '';
    UI.btnBusy(bb, true);
    const r = await api('adm.kunjungan.catat', tamu ? { nama: $('#kc-n', el).value, instansi: $('#kc-s', el).value, kontak: $('#kc-k', el).value, keperluan: kep, sumber: 'PETUGAS' }
      : { identitas: $('#kc-i', el).value.trim(), keperluan: kep, sumber: 'PETUGAS' });
    UI.btnBusy(bb, false);
    if (!r.success) { $('[data-err]', el).textContent = r.message; return; }
    UI.toast((r.data.sudah ? 'Sudah tercatat hari ini: ' : 'Tercatat: ') + r.data.nama + (r.data.terlambat ? ' · ⚠ ' + r.data.terlambat + ' buku terlambat' : ''), r.data.terlambat ? 'warn' : '');
    SP.cacheDrop('adm_dash_');
    $('#kc-i', el).value = ''; $('#kc-n', el).value = ''; $('#kc-s', el).value = ''; $('#kc-k', el).value = '';
    (tamu ? $('#kc-n', el) : $('#kc-i', el)).focus();
    done && done();
  };
  $('[data-ok]', el).onclick = kirim;
  $('#kc-i', el).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); kirim(); } });
}

/* ============================== MODE KIOSK (layar penuh, meja depan) ============================== */
page('/kiosk', async ctx => {
  const el = ctx.el, s = App.settings;
  if (!Session.me) { Router.go('/masuk?next=' + encodeURIComponent('/kiosk'), true); return; }
  if (!Session.can('kunjungan.kelola')) {
    el.innerHTML = '<div class="kiosk"><div class="kiosk-card">' + UI.empty('lock', 'Mode Kiosk khusus petugas', 'Masuk dengan akun pustakawan atau admin untuk membuka buku tamu digital.', '<a class="btn btn-primary" href="#/">Ke Beranda</a>') + '</div></div>';
    return;
  }
  let tamu = false, kep = 'Membaca', timer = 0, hitung = 0;
  el.innerHTML = '<div class="kiosk" data-kiosk><header class="kiosk-top"><div class="row gap12"><span class="brand-logo" style="width:46px;height:46px">' + (s.LOGO_URL ? '<img src="' + esc(s.LOGO_URL) + '" alt="">' : ic('logo', 'xl')) + '</span>' +
    '<div><b style="font-size:18px">' + esc(s.APP_NAME || 'Perpustakaan') + '</b><div class="mono xs" style="opacity:.8">' + esc(s.SCHOOL_NAME || 'Buku Tamu Digital') + '</div></div></div>' +
    '<div class="row gap12"><span class="kiosk-clock mono" data-clock></span><button class="btn-icon" data-fs aria-label="Layar penuh">' + ic('expand') + '</button><button class="btn-icon" data-exit aria-label="Keluar mode kiosk">' + ic('x') + '</button></div></header>' +
    '<main class="kiosk-main"><div class="kiosk-card" data-form>' +
    '<div class="kiosk-m" data-m>' + FX.mascot({ size: 132, pose: 'wave', track: true }) + '</div>' +
    '<h1>Selamat datang di Perpustakaan!</h1><p class="kiosk-sub" data-sub>Ketik <b>NISN</b> (siswa) atau <b>NIP / email</b> (guru), lalu tekan <b>Masuk</b>.</p>' +
    '<form data-f autocomplete="off"><div data-w><input class="kiosk-inp mono" data-id inputmode="numeric" placeholder="NISN / NIP" aria-label="NISN atau NIP" maxlength="40"></div>' +
    '<div data-tm class="hide"><input class="kiosk-inp" data-nama placeholder="Nama lengkap" aria-label="Nama tamu" maxlength="80"><input class="kiosk-inp sm mt12" data-asal placeholder="Asal / instansi (contoh: orang tua siswa)" aria-label="Asal tamu" maxlength="80"></div>' +
    '<div class="kiosk-kep" data-kep>' + KEP.map((k, i) => '<button type="button" class="' + (i ? '' : 'on') + '" data-k="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div>' +
    '<button class="btn btn-accent btn-lg btn-block kiosk-go" data-go>' + ic('door', 'sm') + 'Masuk</button>' +
    '<button type="button" class="kiosk-alt" data-tamu>Bukan warga sekolah? <b>Isi sebagai tamu</b></button></form></div>' +
    '<div class="kiosk-card kiosk-res hide" data-res></div></main>' +
    '<footer class="kiosk-foot"><span>' + ic('users', 'sm') + 'Pengunjung hari ini: <b data-cnt>…</b></span><span class="hide-m">Satu orang dihitung sekali per hari · data tersimpan di buku tamu perpustakaan</span></footer></div>';
  const K = $('[data-kiosk]', el), inp = $('[data-id]', el);
  document.documentElement.classList.add('kiosk-on');
  const lepas = () => { if (!/^#\/kiosk/.test(location.hash)) { document.documentElement.classList.remove('kiosk-on'); window.removeEventListener('hashchange', lepas); } };
  window.addEventListener('hashchange', lepas);   // keluar lewat tombol Kembali / menu → latar ungu kiosk ikut hilang
  const clock = () => { const c = $('[data-clock]', el); if (!c) return false; const d = new Date(); c.textContent = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); return true; };
  clock(); const ci = setInterval(() => { if (!clock() || !document.body.contains(K)) { clearInterval(ci); document.documentElement.classList.remove('kiosk-on'); } }, 15000);
  api('adm.kunjungan', { dari: new Date(new Date().setHours(0, 0, 0, 0)).getTime(), sampai: new Date(new Date().setHours(0, 0, 0, 0)).getTime() }).then(r => { hitung = r.success ? r.data.ringkas.offline : 0; const c = $('[data-cnt]', el); if (c) c.textContent = fmtN(hitung); });
  const setTamu = v => { tamu = v; $('[data-w]', el).classList.toggle('hide', v); $('[data-tm]', el).classList.toggle('hide', !v);
    $('[data-tamu]', el).innerHTML = v ? 'Warga sekolah? <b>Masuk dengan NISN / NIP</b>' : 'Bukan warga sekolah? <b>Isi sebagai tamu</b>';
    $('[data-sub]', el).innerHTML = v ? 'Tulis nama dan asalmu, pilih keperluan, lalu tekan <b>Masuk</b>.' : 'Ketik <b>NISN</b> (siswa) atau <b>NIP / email</b> (guru), lalu tekan <b>Masuk</b>.';
    (v ? $('[data-nama]', el) : inp).focus(); };
  $('[data-tamu]', el).onclick = () => setTamu(!tamu);
  $$('[data-k]', el).forEach(b => b.onclick = () => { kep = b.dataset.k; $$('[data-k]', el).forEach(x => x.classList.toggle('on', x === b)); (tamu ? $('[data-nama]', el) : inp).focus(); });
  const reset = () => {
    clearTimeout(timer); kep = 'Membaca'; $$('[data-k]', el).forEach((x, i) => x.classList.toggle('on', !i));
    inp.value = ''; $('[data-nama]', el).value = ''; $('[data-asal]', el).value = '';
    $('[data-res]', el).classList.add('hide'); $('[data-form]', el).classList.remove('hide'); setTamu(false);
    const mm = $('[data-m] .lito', el); if (mm) FX.pose(mm, 'wave');
  };
  const hasil = (ok, html, ms) => {
    $('[data-form]', el).classList.add('hide');
    const R = $('[data-res]', el); R.classList.remove('hide');
    R.innerHTML = html + '<div class="kiosk-bar"><i style="animation-duration:' + ms + 'ms"></i></div><button class="btn btn-outline btn-lg mt16" data-next>' + ic('arrowl', 'sm') + 'Pengunjung berikutnya</button>';
    $('[data-next]', R).onclick = reset;
    timer = setTimeout(() => { if (document.body.contains(R)) reset(); }, ms);
    if (ok && window.FX) { FX.confetti(); }
  };
  $('[data-f]', el).onsubmit = async e => {
    e.preventDefault();
    const id = inp.value.trim(), nama = $('[data-nama]', el).value.trim();
    if (!tamu && !id) { inp.focus(); FX.jump && FX.jump($('[data-m] .lito', el)); return; }
    if (tamu && nama.length < 2) { $('[data-nama]', el).focus(); return; }
    const bb = $('[data-go]', el); UI.btnBusy(bb, true, 'Mencatat…');
    const r = await api('adm.kunjungan.catat', tamu ? { nama, instansi: $('[data-asal]', el).value, keperluan: kep, sumber: 'KIOSK' } : { identitas: id, keperluan: kep, sumber: 'KIOSK' });
    UI.btnBusy(bb, false);
    if (!r.success) {
      hasil(false, '<div class="kiosk-m">' + FX.mascot({ size: 120, pose: 'sad' }) + '</div><h2>Maaf, belum bisa dicatat</h2><p class="kiosk-sub">' + esc(r.message) + '</p>' +
        (r.code === 'NOT_FOUND' ? '<p class="small">Periksa kembali angka NISN, atau pilih <b>Isi sebagai tamu</b>.</p>' : ''), 6000);
      return;
    }
    const d = r.data;
    if (!d.sudah) { hitung++; const c = $('[data-cnt]', el); if (c) c.textContent = fmtN(hitung); }
    const depan = String(d.nama || '').split(' ')[0];
    let info = '';
    if (d.terlambat) info += '<div class="kiosk-note red">' + ic('alert') + '<span>Ada <b>' + d.terlambat + ' buku terlambat</b>. Yuk kembalikan di meja petugas hari ini.</span></div>';
    else if (d.pinjam) info += '<div class="kiosk-note">' + ic('swap') + '<span>Kamu sedang meminjam <b>' + d.pinjam + ' buku</b> · kembali paling lambat <b>' + fmtDate(d.tempoTerdekat) + '</b>.</span></div>';
    if (d.poin !== undefined) info += '<div class="kiosk-note green">' + ic('trophy') + '<span>Poin literasimu <b>' + fmtN(d.poin) + '</b>' + (d.rankBulan ? ' · peringkat <b>#' + d.rankBulan + '</b> bulan ini' : '') + '. Pinjam buku untuk menambah poin!</span></div>';
    hasil(!d.sudah, '<div class="kiosk-m">' + FX.mascot({ size: 132, pose: 'cheer' }) + '</div><h2>' + (d.sudah ? 'Selamat datang kembali, ' : 'Halo, ') + esc(depan) + '!</h2>' +
      '<p class="kiosk-sub">' + esc([d.kelas ? 'Kelas ' + d.kelas : d.peran, kep].filter(Boolean).join(' · ')) + (d.sudah ? ' — kunjunganmu hari ini sudah tercatat.' : ' — kunjunganmu sudah tercatat. Selamat membaca!') + '</p>' + info, info ? 7000 : 4500);
  };
  $('[data-fs]', el).onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : K.requestFullscreen(); } catch (er) { /* abaikan */ } };
  $('[data-exit]', el).onclick = async () => {
    if (!(await UI.confirmDlg('Keluar dari Mode Kiosk?', { ok: 'Keluar' }))) return;
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (er) { /* abaikan */ }
    document.documentElement.classList.remove('kiosk-on');
    Router.go('/admin/kunjungan');
  };
  setTimeout(() => inp.focus(), 100);
}, { bare: true });

/* ============================== POIN & HADIAH ============================== */
const PER_POIN = [['bulan', 'Bulan ini'], ['semester', 'Semester'], ['tahun', 'Tahun ajaran'], ['semua', 'Sepanjang waktu']];
page('/admin/poin', async ctx => {
  const el = ctx.el, q = Object.assign({ periode: 'bulan', tingkat: '', kelas: '' }, ctx.query);
  const go = p => Router.go('/admin/poin' + qsBuild(Object.assign({}, q, p)));
  const ref = { kelas: (App.ref && App.ref.kelas) || [], tingkat: (App.ref && App.ref.tingkat) || ['X', 'XI', 'XII'] };
  const opt = (v, l, cur) => '<option value="' + esc(v) + '" ' + (String(cur) === String(v) ? 'selected' : '') + '>' + esc(l) + '</option>';
  el.innerHTML = head('Poin & Hadiah Literasi', 'Pantau poin siswa, beri poin tambahan untuk kegiatan literasi, dan catat hadiah untuk peraih poin tertinggi.',
    '<a class="btn btn-outline" href="#/peringkat?periode=' + esc(q.periode) + '">' + ic('trophy', 'sm') + 'Papan Peringkat</a><button class="btn btn-outline" data-csv>' + ic('download', 'sm') + 'CSV</button>', 'Poin & Hadiah') +
    '<div class="filters"><div class="row wrap between" style="gap:12px"><div class="seg" data-per>' + PER_POIN.map(p => '<button data-v="' + p[0] + '" class="' + (q.periode === p[0] ? 'on' : '') + '">' + p[1] + '</button>').join('') + '</div>' +
    '<div class="row wrap" style="gap:8px"><select class="sel" data-f="tingkat" style="width:auto">' + opt('', 'Semua tingkat', q.tingkat) + (ref.tingkat || []).map(t => opt(t, 'Tingkat ' + t, q.tingkat)).join('') + '</select>' +
    '<select class="sel" data-f="kelas" style="width:auto">' + opt('', 'Semua kelas', q.kelas) + (ref.kelas || []).filter(k => !q.tingkat || k.tingkat === q.tingkat).map(k => opt(k.nama, k.nama, q.kelas)).join('') + '</select></div></div></div>' +
    '<div data-body>' + UI.skRows(8) + '</div>';
  UI.segInit($('[data-per]', el), v => go({ periode: v }));
  $$('[data-f]', el).forEach(s => s.onchange = () => go(s.dataset.f === 'tingkat' ? { tingkat: s.value, kelas: '' } : { kelas: s.value }));
  let D = null;
  $('[data-csv]', el).onclick = () => {
    if (!D) return;
    const rows = [['Peringkat', 'Nama', 'Kelas', 'Poin', 'Buku dipinjam', 'Kembali tepat waktu', 'Buku digital selesai', 'Hadiah']].concat(D.daftar.map(x => [x.rank, x.nama, x.kelas, x.poin, x.pinjam, x.tepat, x.baca, (x.hadiah || []).join('; ')]));
    UI.downloadBlob('poin-literasi-' + D.periode + '.csv', new Blob([Zip.csvBuild(rows)], { type: 'text/csv' }));
  };
  const load = async () => {
    const r = await api('adm.poin', { periode: q.periode, tingkat: q.tingkat, kelas: q.kelas });
    if (!ctx.alive()) return;
    if (!r.success) { $('[data-body]', el).innerHTML = UI.errorBox(r.message); return; }
    D = r.data;
    const L = D.daftar, max = L[0] ? L[0].poin : 1, A = D.aturan;
    const dig = A.poinBaca > 0 || L.some(x => x.baca > 0);
    const med = n => n <= 3 ? '<span class="medal m' + n + '">' + n + '</span>' : '<b class="mono">' + n + '</b>';
    $('[data-body]', el).innerHTML = '<div class="layout-rank"><section style="min-width:0"><div class="sec-head" style="margin-top:0"><div class="sec-title"><span class="bar"></span>Peringkat ' + esc(D.label) + ' <span class="badge b-white b-mono">' + fmtN(D.total) + ' siswa</span></div></div>' +
      (L.length ? '<div class="tbl-wrap"><div class="tbl-scroll"><table class="tbl cards rank-tbl"><thead><tr><th>#</th><th>Siswa</th><th style="min-width:140px">Poin</th><th class="num">Pinjam</th><th class="num">Tepat</th>' + (dig ? '<th class="num">Digital</th>' : '') + '<th></th></tr></thead><tbody>' +
        L.map(x => '<tr><td data-l="#">' + med(x.rank) + '</td><td data-l="Siswa"><div class="row gap12">' + UI.avatar(x, 'sm') + '<div style="min-width:0"><b class="trunc" style="display:block">' + esc(x.nama) + '</b><div class="mono xs muted">' + esc(x.kelas || '-') + '</div>' +
          (x.hadiah && x.hadiah.length ? '<div class="xs mt8"><span class="badge b-amber">' + ic('gift', 'sm') + esc(x.hadiah[0]) + (x.hadiah.length > 1 ? ' +' + (x.hadiah.length - 1) : '') + '</span></div>' : '') + '</div></div></td>' +
          '<td data-l="Poin"><div class="row gap12"><div class="progress thin" style="flex:1"><i style="width:' + Math.max(3, Math.round(x.poin / max * 100)) + '%"></i></div><b class="mono">' + fmtN(x.poin) + '</b></div></td>' +
          '<td data-l="Pinjam" class="num mono">' + x.pinjam + '</td><td data-l="Tepat waktu" class="num mono">' + x.tepat + '</td>' + (dig ? '<td data-l="Digital selesai" class="num mono">' + x.baca + '</td>' : '') +
          '<td class="r"><div class="row end" style="gap:6px;flex-wrap:nowrap"><button class="btn-icon sm hd-btn" data-hd="' + esc(x.uid) + '" title="Catat hadiah" aria-label="Catat hadiah untuk ' + esc(x.nama) + '">' + ic('gift', 'sm') + '</button><button class="btn-icon sm" data-pn="' + esc(x.uid) + '" title="Tambah / kurangi poin" aria-label="Ubah poin ' + esc(x.nama) + '">' + ic('edit', 'sm') + '</button></div></td></tr>').join('') +
        '</tbody></table></div></div>' : '<div class="panel">' + UI.empty('trophy', 'Belum ada poin pada periode ini', 'Poin tercatat saat siswa meminjam buku fisik, mengembalikan tepat waktu, atau saat Anda memberi poin tambahan.') + '</div>') + '</section>' +
      '<aside class="stack" style="gap:16px"><section class="panel" style="padding:18px"><div class="row between"><b class="row">' + ic('plus', 'sm') + 'Beri poin tambahan</b></div><p class="small muted mt8">Untuk kegiatan literasi lain: lomba resensi, duta baca, pojok baca kelas, dan sebagainya.</p>' +
      '<div class="inp-wrap mt12">' + ic('search', 'sm') + '<input class="inp" data-cs placeholder="Cari siswa (NISN / nama)…" autocomplete="off"></div><div class="ac-list" data-cr></div></section>' +
      '<section class="panel" style="padding:18px"><b class="row">' + ic('target', 'sm') + 'Aturan poin</b><div class="kv mt8"><span>Meminjam buku fisik</span><b>+' + A.poinPinjam + '</b></div><div class="kv"><span>Kembali tepat waktu</span><b>+' + A.poinTepat + '</b></div>' +
      '<div class="kv"><span>Terlambat / hari</span><b>' + (A.poinDenda ? '−' + A.poinDenda : '0') + '</b></div><div class="kv"><span>Selesai buku digital</span><b>' + (A.poinBaca ? '+' + A.poinBaca : '0') + '</b></div><div class="kv"><span>Jeda buku yang sama</span><b>' + A.jeda + ' hari</b></div>' +
      (D.bolehAturan ? '<a class="btn btn-outline btn-sm btn-block mt12" href="#/admin/peminjaman?tab=aturan">' + ic('settings', 'sm') + 'Ubah aturan</a>' : '') + '</section>' +
      '<section class="panel" style="padding:18px"><b class="row">' + ic('gift', 'sm') + 'Hadiah tercatat</b>' + (D.hadiah.length ? D.hadiah.slice(0, 12).map(h => '<div class="hd-row"><span class="hd-ic">' + ic('trophy', 'sm') + '</span><div style="min-width:0;flex:1"><b class="trunc" style="display:block">' + esc(h.nama) + '</b><div class="small">' + esc(h.hadiah) + '</div><div class="mono xs muted">' + esc(h.periode) + (h.poin ? ' · ' + h.poin + ' poin' : '') + ' · ' + esc(h.oleh || '') + '</div></div>' +
        '<button class="btn-icon sm" data-hh="' + esc(h.id) + '" aria-label="Hapus catatan hadiah">' + ic('trash', 'sm') + '</button></div>').join('') : '<p class="small muted mt8">Belum ada hadiah. Tekan <b>Hadiah</b> pada siswa di peringkat untuk mencatatnya.</p>') + '</section></aside></div>' +
      '<section class="section"><div class="sec-head"><div class="sec-title"><span class="bar"></span>Mutasi poin terbaru</div></div>' +
      (D.mutasi.length ? '<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Waktu</th><th>Siswa</th><th>Jenis</th><th>Keterangan</th><th class="num">Poin</th></tr></thead><tbody>' +
        D.mutasi.slice(0, 40).map(m => '<tr><td data-l="Waktu" class="mono xs">' + tglJam(m.t) + '</td><td data-l="Siswa"><b>' + esc(m.nama) + '</b> <span class="muted xs">' + esc(m.kelas || '') + '</span></td><td data-l="Jenis"><span class="badge b-white">' + esc(m.label) + '</span></td>' +
          '<td data-l="Keterangan" class="small">' + esc(m.ket || '') + (m.oleh ? ' <span class="muted xs">· ' + esc(m.oleh) + '</span>' : '') + '</td><td data-l="Poin" class="num"><b class="mono ' + (m.poin > 0 ? 'green' : 'red') + '">' + (m.poin > 0 ? '+' : '') + m.poin + '</b></td></tr>').join('') + '</tbody></table></div>' : '<p class="muted small">Belum ada mutasi poin.</p>') + '</section>';
    const find = id => L.find(x => x.uid === id);
    const reload = () => { SP.cacheDrop('rank_'); SP.cacheDrop('pjm_'); load(); };
    $$('[data-hd]', el).forEach(b => b.onclick = () => App.hadiahModal(find(b.dataset.hd), D.periode, D.label, reload));
    $$('[data-pn]', el).forEach(b => b.onclick = () => App.poinModal(find(b.dataset.pn), reload));
    $$('[data-hh]', el).forEach(b => b.onclick = async () => {
      if (!(await UI.confirmDlg('Hapus catatan hadiah ini? Poin siswa tidak berubah.', { danger: true, ok: 'Hapus' }))) return;
      if (UI.toastRes(await api('adm.hadiah.hapus', { id: b.dataset.hh }))) reload();
    });
    // cari siswa untuk poin manual
    const cs = $('[data-cs]', el), cr = $('[data-cr]', el); let seq = 0;
    cs.addEventListener('input', SP.debounce(async () => {
      const v = cs.value.trim(), my = ++seq; if (v.length < 2) { cr.innerHTML = ''; return; }
      const r2 = await api('adm.pinjam.cari', { q: v }); if (my !== seq) return;
      const U = (r2.success ? r2.data : []).filter(u => u.siswa);
      cr.innerHTML = U.length ? U.map((u, i) => '<button type="button" class="ac-it" data-i="' + i + '">' + UI.avatar(u, 'sm') + '<span style="min-width:0"><b class="trunc" style="display:block">' + esc(u.nama) + '</b><span class="mono xs muted">' + esc((u.kelas || '') + ' · ' + u.identitas) + '</span></span></button>').join('') : '<div class="ac-it muted small">Siswa tidak ditemukan.</div>';
      $$('[data-i]', cr).forEach(b => b.onclick = () => { const u = U[Number(b.dataset.i)]; cr.innerHTML = ''; cs.value = ''; App.poinModal({ uid: u.id, nama: u.nama, kelas: u.kelas }, reload); });
    }, 300));
  };
  await load();
}, { izin: 'poin.kelola' });
})();
