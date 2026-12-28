<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0A0A0A,60:3A0B0E,100:ED1C24&height=200&section=header&text=Bara%20Helper&fontColor=ffffff&fontSize=56&fontAlignY=38" width="100%" alt="Bara Helper">

<img src="https://readme-typing-svg.demolab.com/?font=Barlow&weight=600&size=20&pause=1200&color=ED1C24&center=true&vCenter=true&width=600&height=40&lines=Laporan+bookingan+harian;Live+lapangan+dan+pengingat+suara;Invoice+dalam+satu+klik" alt="">

[![rilis](https://img.shields.io/github/v/release/heisyoga/bara-helper?label=rilis&color=ED1C24&labelColor=0A0A0A)](https://github.com/heisyoga/bara-helper/releases/latest)
[![tes](https://img.shields.io/github/actions/workflow/status/heisyoga/bara-helper/ci.yml?branch=main&label=tes&labelColor=0A0A0A)](https://github.com/heisyoga/bara-helper/actions/workflows/ci.yml)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-ED1C24?logo=googlechrome&logoColor=white&labelColor=0A0A0A)
![JavaScript](https://img.shields.io/badge/JavaScript-tanpa_dependensi-ED1C24?logo=javascript&logoColor=white&labelColor=0A0A0A)

**Bahasa Indonesia** · [English](README.en.md) · [Situs dokumentasi](https://heisyoga.github.io/bara-helper/)

</div>

<sub>EXTENSION CHROMIUM</sub>

# Bara Helper

Buat laporan, pantau lapangan, dan siapkan invoice langsung dari panel admin Bara Badminton Hall.

| Browser | Platform | Bahasa antarmuka | Akses |
| :-- | :-- | :-- | :-- |
| Chrome, Helium, dan browser Chromium lain | macOS, Windows, Linux | Indonesia | Akun admin [barabadminton.com](https://barabadminton.com) |

## Ikhtisar

Bara Helper membaca jadwal dari panel admin, lalu mengubahnya menjadi teks yang siap dikirim. Extension ini tidak membuat, mengubah, atau menghapus data reservasi.

<table>
  <tr>
    <td width="33%" align="center" valign="top"><img src="docs/images/laporan.png" alt="Tab Laporan berisi pilihan tanggal, petugas, dan hasil laporan"><br><b>Laporan</b></td>
    <td width="33%" align="center" valign="top"><img src="docs/images/live-lapangan.png" alt="Tab Live Lapangan berisi booking yang berlangsung dan berikutnya di tiap line"><br><b>Live Lapangan</b></td>
    <td width="33%" align="center" valign="top"><img src="docs/images/pengaturan.png" alt="Tab Pengaturan berisi daftar petugas, rekening, login otomatis, dan pengingat"><br><b>Pengaturan</b></td>
  </tr>
</table>

> [!NOTE]
> Semua gambar memakai data contoh. Nama petugas dan rekening disamarkan.

## Topik

### Dasar

- [Memasang extension](#memasang-extension): unduh dari Releases, lalu muat ke browser.
- [Memperbarui extension](#memperbarui-extension): ganti versi tanpa kehilangan pengaturan.

### Pekerjaan harian

- [Membuat laporan](#membuat-laporan): teks bookingan harian untuk grup.
- [Memantau lapangan](#memantau-lapangan): booking yang berlangsung dan berikutnya.
- [Membuat invoice](#membuat-invoice): satu invoice untuk semua booking dalam satu grup.

### Penyesuaian

- [Pengingat dan login otomatis](#pengingat-dan-login-otomatis): suara, notifikasi, dan sesi admin.

### Pengembangan

- [Merilis versi baru](#merilis-versi-baru): build `.crx` otomatis lewat GitHub Actions.
- [Arsitektur](ARCHITECTURE.md): komponen, alur data, dan keamanan.

## Memasang extension

1. Unduh `bara-helper-<versi>.zip` dari [Releases](https://github.com/heisyoga/bara-helper/releases/latest), lalu ekstrak ke folder tetap.
2. Buka `chrome://extensions` dan aktifkan **Developer mode**.
3. Klik **Load unpacked**, lalu pilih folder tadi.

> [!TIP]
> Berkas `.crx` juga tersedia untuk Helium. Ubah dulu `chrome://flags/#extension-mime-request-handling` menjadi **Always prompt for install**. Tanpa itu, browser menampilkan `CRX_REQUIRED_PROOF_MISSING`. Google Chrome menolak `.crx` dari luar Web Store, jadi pakai `.zip`. Lihat [pilihan unduhan](https://heisyoga.github.io/bara-helper/#unduh).

### Memperbarui extension

Mulai versi 1.12.0, Bara Helper mengecek rilis baru tiap 6 jam. Kalau ada, notifikasi dan pemberitahuan di popup akan muncul.

1. Buka **Pengaturan** > **Pembaruan**, lalu klik **Unduh**.
2. Ekstrak berkas `.zip` ke folder tetap.
3. Klik **Buka Extensions**, lalu **Load unpacked**.
4. Pilih folder yang baru. Versi lama otomatis diganti dan pengaturan tetap tersimpan.

<img src="docs/images/pembaruan.png" width="400" alt="Kartu Pembaruan dengan versi baru dan langkah memasangnya">

> [!IMPORTANT]
> Dari versi 1.12.2 atau lebih lama lewat `.zip`, hapus dulu Bara Helper yang lama di `chrome://extensions`, pasang versi baru, lalu isi ulang pengaturan. Ini hanya perlu sekali.

## Membuat laporan

1. Klik ikon Bara Helper, lalu pilih tanggal.
2. Pilih petugas. Tambahkan namanya lebih dulu di tab **Pengaturan**. Urutan klik menjadi urutan nama di laporan.
3. Klik **Buat Laporan**, lalu **Salin Teks** atau **Kirim ke WhatsApp**.

Untuk booking yang dibuat atas nama pengelola hall, nama diambil dari baris pertama Catatan Admin. Halaman **Cek Jadwal** di website juga menampilkan nama itu. Jika catatannya kosong, nama asli tetap dipakai.

<img src="docs/images/whatsapp.png" width="460" alt="Panel Laporan Bara di WhatsApp Web untuk memilih chat tujuan">

Di WhatsApp Web, teks hanya ditempel ke kolom pesan. Anda sendiri yang menekan kirim.

## Memantau lapangan

Tab **Live Lapangan** menampilkan booking yang berlangsung, sisa waktunya, dan booking berikutnya di tiap line. Data diperbarui setiap menit. Angka di ikon, misalnya `2/3`, berarti dua dari tiga lapangan sedang dipakai.

## Membuat invoice

1. Buka **Cek Jadwal**, lalu klik salah satu bookingan.
2. Klik **Buat Invoice** di samping **Ubah Jadwal**.
3. Isi nama di baris `Nama:`, lalu klik **Salin Teks**.
4. Untuk mengirim syarat dan ketentuan, ketik `/snk` di kolom pesan WhatsApp Web yang kosong. PDF-nya langsung terlampir, lalu Anda yang menekan kirim. Di aplikasi WhatsApp, klik **Unduh S&K (PDF)** dan lampirkan berkasnya. Isinya diambil langsung dari [halaman S&K](https://barabadminton.com/terms).

> [!NOTE]
> Sebelum invoice pertama, isi nomor rekening dan pemiliknya sekali di **Pengaturan** > **Rekening Invoice**. Data ini disimpan terenkripsi di browser Anda. Layar hanya menampilkan 4 digit terakhir, tetapi teks yang disalin memuat nomor lengkap.

<img src="docs/images/tombol-invoice.png" alt="Tombol Buat Invoice di samping Ubah Jadwal">

<img src="docs/images/invoice.png" alt="Jendela invoice berisi teks tagihan yang bisa disunting">

| Kondisi | Hasil di invoice |
| :-- | :-- |
| Beberapa kode booking, satu group ID | Digabung menjadi satu invoice |
| Jam berurutan di line yang sama | Ditulis sebagai satu rentang |
| Beberapa tanggal dengan jadwal sama | Digabung dalam satu blok |
| Hari dan bulan sama | `Minggu, 3, 17, 24, dan 31 Januari 2027` |
| Semua hari yang sama dalam sebulan | `Setiap hari Rabu, Desember 2026` |
| Booking dibatalkan | Tidak dihitung |

## Pengingat dan login otomatis

Keduanya diatur di tab **Pengaturan**.

- **Pengingat**: notifikasi dan suara sebelum waktu bermain habis atau lapangan dipakai. Tetap berjalan saat popup ditutup, selama browser terbuka.
- **Login otomatis**: opsional. Password disimpan terenkripsi di browser dan hanya dipakai di halaman login barabadminton.com.

> [!IMPORTANT]
> Siapa pun yang memakai profil browser yang sama bisa memicu login otomatis. Jangan aktifkan di komputer bersama.

## Merilis versi baru

1. Naikkan `version` di `bara-helper/manifest.json`, lalu commit dan push.
2. Push tag dengan nomor yang sama:

   ```bash
   git tag v1.13.0 && git push origin v1.13.0
   ```

GitHub Actions menjalankan tes, membuat `.crx` dan `.zip`, lalu menerbitkannya di Releases. Untuk menjalankan tes sendiri:

```bash
node --test tests/*.test.js
```

## Teknologi

<img src="https://skillicons.dev/icons?i=js,html,css,nodejs,bash,githubactions" alt="JavaScript, HTML, CSS, Node.js, Bash, GitHub Actions">

## Lihat juga

- [Panduan Bara Helper](https://heisyoga.github.io/bara-helper/panduan.html)
- [Arsitektur Bara Helper](ARCHITECTURE.md)
- [Riwayat rilis](https://github.com/heisyoga/bara-helper/releases)
- [Lisensi font Barlow](bara-helper/fonts/OFL-LICENSE.txt)

<a href="https://github.com/heisyoga/bara-helper"><img src="https://github-readme-stats.vercel.app/api/pin/?username=heisyoga&repo=bara-helper&title_color=ED1C24&icon_color=ED1C24&text_color=ffffff&bg_color=0A0A0A&hide_border=true" alt="Kartu repo bara-helper"></a>

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0A0A0A,60:3A0B0E,100:ED1C24&height=100&section=footer" width="100%" alt="">
