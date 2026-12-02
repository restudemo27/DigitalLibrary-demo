# Situs Demo — Smapatispa Digital Library

Ini **salinan demo** dari aplikasi perpustakaan Smapatispa. Tampilannya sama dengan web asli, tetapi:

- **tidak terhubung** ke Google Sheets, Google Drive, Apps Script, atau data sekolah yang asli;
- semua nama, buku, pinjaman, poin, dan pengunjung adalah **data fiktif**;
- data tersimpan **hanya di browser** orang yang membukanya, jadi setiap pengunjung bisa mencoba sepuasnya tanpa mengganggu orang lain.

Cara kerjanya: logika server aplikasi (`demo/backend.txt`, salinan `Kode.gs`) dijalankan langsung di browser oleh `js/demo.js`.

---

## Akun demo

| Peran | Cara masuk | Yang bisa dicoba |
|---|---|---|
| Super Admin | `demo.admin` / `demo1234` | Semua menu: dashboard, kelola buku, pengguna, laporan, identitas |
| Pustakawan | `demo.pustakawan` / `demo1234` | Peminjaman, buku tamu, **Mode Kiosk**, poin & hadiah |
| Guru | `demo.guru` / `demo1234` | Membaca, meminjam, rekomendasi buku, beri poin & hadiah |
| Kepala Sekolah | `demo.kepsek` / `demo1234` | Dashboard & laporan (hanya melihat) |
| Siswa X-1 | NISN `9990000001` | Punya pinjaman aktif & poin literasi |
| Siswa XI MIPA 1 | NISN `9990000002` | Ada buku yang terlambat dikembalikan |
| Siswa XII IPS 2 | NISN `9990000003` | Permintaan pinjam menunggu diambil |

Siswa lain: NISN `9990000004` sampai `9990000012` (tanpa sandi).

Cara paling cepat: di halaman **Masuk** ada kotak **Akun demo**. Bisa juga lewat tombol **DEMO** di pojok kiri bawah setiap halaman. Klik salah satu akun dan Anda langsung masuk.

---

## Saran alur mencoba (±5 menit)

1. **Siswa `9990000001`:**
   - Buka **Katalog → Buku Fisik**, pilih "Kamus Inggris–Indonesia", lalu tekan **Ajukan Peminjaman**.
   - Lihat menu **Pinjaman Saya** dan **Peringkat Literasi**.
2. **Pustakawan:**
   - **Peminjaman → Serahkan** permintaan tadi. Siswa otomatis mendapat poin.
   - Coba **Pinjamkan Buku** dan **Terima Kembali**.
3. **Pustakawan → Buku Tamu & Pengunjung → Mode Kiosk:** ketik NISN `9990000002`, lalu tekan Masuk. Maskot menyapa dan memberi tahu ada buku terlambat.
4. **Guru → Panel Admin → Poin & Hadiah:** catat hadiah untuk siswa peringkat 1.
5. **Super Admin → Dashboard:** lihat diagram lingkaran **pengunjung online vs offline**, KPI sirkulasi, dan laporan.

Email (bukti pinjam, pengingat, hadiah) **tidak benar-benar dikirim**. Isinya bisa dibaca lewat tombol **DEMO → Email simulasi**.

Untuk mengulang dari awal: tombol **DEMO → Kembalikan data awal**.

---

## Memasang di GitHub Pages

> ⚠️ Pakai **repository baru** khusus demo (misalnya `smapatispa-demo`). **Jangan** menimpa repository web asli Anda.

### Cara A — lewat terminal (disarankan)

1. Buat repository baru di **https://github.com/new**:
   - nama `smapatispa-demo`;
   - pilih **Public**;
   - **jangan** centang "Add a README";
   - klik **Create repository**.
2. Ekstrak ZIP. Buka folder **`smapatispa-demo`**, yaitu folder yang di dalamnya langsung terlihat `index.html`, `css`, `js`, dan `demo`.
3. Klik bilah alamat File Explorer, ketik `powershell`, lalu tekan Enter. Jalankan satu per satu:

   ```bash
   git init
   git add .
   git commit -m "Situs demo"
   git branch -M main
   git remote add origin https://github.com/NAMAPENGGUNA/smapatispa-demo.git
   git push -u origin main
   ```

   Ganti `NAMAPENGGUNA` dengan nama pengguna GitHub Anda. Bila diminta password, tempel **Personal Access Token**. Layar memang tidak menampilkan apa pun saat token ditempel; itu normal.

### Cara B — lewat situs GitHub (tanpa terminal)

1. Di repository baru, klik **uploading an existing file**.
2. Buka folder `smapatispa-demo`, pilih **semua isinya** (Ctrl+A), lalu **seret** ke area unggah. Jangan pakai tombol "choose your files", karena tombol itu tidak membawa folder `css`, `js`, dan `demo`.
3. Klik **Commit changes**.
4. Berkas `.nojekyll` tersembunyi di Windows. Bila tidak ikut terunggah, klik **Add file → Create new file**, beri nama `.nojekyll`, biarkan kosong, lalu klik **Commit changes**.

### Aktifkan Pages (kedua cara)

1. Buka **Settings → Pages**.
2. Pada **Source**, pilih *Deploy from a branch*, branch `main`, folder `/ (root)`, lalu klik **Save**.
3. Tunggu 1–2 menit. Alamat demo Anda menjadi `https://NAMAPENGGUNA.github.io/smapatispa-demo/`.

Pembukaan pertama butuh beberapa detik karena data contoh sedang disiapkan. Kunjungan berikutnya langsung cepat.

### Mencoba di komputer sendiri

Dari folder `smapatispa-demo`, jalankan `python -m http.server 8000`, lalu buka `http://localhost:8000` di Chrome atau Edge. Berkas `index.html` **tidak bisa** dibuka dengan klik dua kali.

---

## Batasan demo

- Data hanya tersimpan di browser tempat demo dibuka. Perangkat atau browser lain akan melihat data awal.
- Tidak terhubung ke database, Google Drive, Apps Script, atau email sungguhan.
- Laporan **PDF** dibuka sebagai halaman cetak; pilih **Simpan sebagai PDF**. Ekspor **Excel** berfungsi seperti biasa.
- Buku tautan membuka halaman Wikipedia sebagai contoh.
- Unggahan buku/sampul tersimpan di browser saja. Berkas besar membuat penyimpanan browser cepat penuh.
- **Jangan memasukkan data asli** siswa atau guru ke situs demo.
- Isi `js/config.js` hanya penanda demo. Jangan diganti dengan URL `/exec` web asli.
