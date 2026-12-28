<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0A0A0A,60:3A0B0E,100:ED1C24&height=200&section=header&text=Arsitektur&fontColor=ffffff&fontSize=56&fontAlignY=38" width="100%" alt="Arsitektur">

<img src="https://readme-typing-svg.demolab.com/?font=Barlow&weight=600&size=20&pause=1200&color=ED1C24&center=true&vCenter=true&width=600&height=40&lines=Komponen;Alur+data;Keamanan" alt="">

**Bahasa Indonesia** · [English](ARCHITECTURE.en.md)

</div>

<sub>BARA HELPER</sub>

# Arsitektur

Pelajari cara komponen Bara Helper bekerja sama untuk membaca jadwal, mengirim pengingat, dan menyusun invoice.

## Ikhtisar

Bara Helper adalah extension Manifest V3 dengan JavaScript biasa, tanpa framework, dependensi, atau server sendiri. Semua proses berjalan di browser dan memakai sesi admin yang sudah ada.

```mermaid
flowchart LR
  subgraph EXT["Bara Helper"]
    POP["Popup: laporan, live, pengaturan"]
    BG["Service worker: pengingat, badge, login"]
    OFF["Offscreen: bunyi"]
    INV["Content script: invoice"]
  end
  STORE[("Penyimpanan browser")]
  SITE["barabadminton.com"]
  WA["WhatsApp Web"]
  POP -->|pesan| BG
  BG --> OFF
  POP <--> STORE
  BG <--> STORE
  POP -->|baca jadwal| SITE
  BG -->|baca jadwal| SITE
  INV -->|baca grup dan detail| SITE
  POP -->|tempel teks| WA
```

## Topik

### Struktur

- [Komponen](#komponen): tanggung jawab setiap berkas.
- [Penyimpanan](#penyimpanan): data yang disimpan di browser.

### Alur

- [Membaca jadwal](#membaca-jadwal): dari server menjadi blok booking.
- [Mengirim pengingat](#mengirim-pengingat): alarm, notifikasi, dan suara.
- [Menyusun invoice](#menyusun-invoice): dari group ID menjadi teks tagihan.

### Kepercayaan dan distribusi

- [Keamanan](#keamanan): izin, password, dan batas akses.
- [Build dan rilis](#build-dan-rilis): dari tag menjadi `.crx`.

## Komponen

| Berkas | Berjalan di | Tanggung jawab |
| :-- | :-- | :-- |
| [`manifest.json`](bara-helper/manifest.json) | Browser | Izin, ikon, dan pendaftaran komponen |
| [`popup.html`](bara-helper/popup.html), [`popup.js`](bara-helper/popup.js), [`popup.css`](bara-helper/popup.css) | Popup | Laporan, Live Lapangan, dan Pengaturan |
| [`background.js`](bara-helper/background.js) | Service worker | Badge, pengingat, dan login otomatis |
| [`lib.js`](bara-helper/lib.js) | Popup dan service worker | Pengambilan jadwal, penggabungan jam, enkripsi password |
| [`update.js`](bara-helper/update.js) | Popup dan service worker | Pengecekan rilis terbaru di GitHub |
| [`offscreen.js`](bara-helper/offscreen.js) | Offscreen document | Bunyi sebelum pengingat suara |
| [`terms-file.js`](bara-helper/terms-file.js) | Content script | Berkas PDF S&K untuk jendela invoice dan `/snk` |
| [`snk-content.js`](bara-helper/snk-content.js) | WhatsApp Web | Perintah `/snk`: melampirkan PDF S&K |
| [`wa.js`](bara-helper/wa.js) | WhatsApp Web | Panel pemilih chat dan penempelan teks |
| [`invoice.js`](bara-helper/invoice.js) | Content script | Pembacaan halaman dan penyusunan teks, tanpa akses jaringan |
| [`terms-pdf.js`](bara-helper/terms-pdf.js) | Content script | Penyusunan PDF S&K, tanpa akses jaringan |
| [`invoice-content.js`](bara-helper/invoice-content.js) | Content script | Tombol, pengambilan halaman, dan jendela invoice |
| [`schedule-content.js`](bara-helper/schedule-content.js) | Content script | Nama dari Catatan Admin di halaman Cek Jadwal |

Popup berbicara dengan service worker lewat pesan. Yang utama: `tick` (perbarui sekarang), `autoLogin` (masuk lagi), dan `testVoice` (coba suara). Service worker mengirim `bara-chime` ke offscreen document. Rekening hanya dibuka oleh service worker: popup menerima nomor tersamar lewat `accountInfo`, dan content script invoice memintanya lewat `getAccount`.

### Penyimpanan

| Lokasi | Isi |
| :-- | :-- |
| `chrome.storage.local` | Petugas, pengaturan, hasil cek versi terakhir, chat WhatsApp terakhir, username, serta password dan rekening terenkripsi |
| `chrome.storage.session` | Pengingat yang sudah dibunyikan dan status login gagal |
| IndexedDB `bara-vault` | Kunci enkripsi yang tidak dapat diekspor |

## Membaca jadwal

`collectBookings` di `lib.js` mengambil JSON jadwal satu hari, membuang booking yang dibatalkan, lalu mengubahnya menjadi slot per line. Slot HOLD tidak dibaca karena checkout-nya bisa batal.

Kalau permintaan langsung tidak membawa sesi admin, permintaan yang sama dijalankan di dalam tab admin. Popup boleh membuka tab sementara, sedangkan service worker hanya memakai tab yang sudah terbuka.

## Mengirim pengingat

```mermaid
sequenceDiagram
  participant A as chrome.alarms
  participant W as Service worker
  participant S as barabadminton.com
  participant U as Petugas
  A->>W: Setiap menit dan pada waktu tepat
  W->>S: GET jadwal hari ini
  S-->>W: Daftar booking
  W->>W: Gabungkan jam, cek yang sudah diumumkan
  W->>U: Badge, notifikasi, bunyi, dan suara
```

Alarm tepat waktu dibuat untuk tiap pengingat, sedangkan alarm per menit menjadi cadangan. Nama dan jam yang sama di beberapa line digabung menjadi satu pengumuman.

## Menyusun invoice

```mermaid
flowchart TD
  A["Klik Buat Invoice"] --> B["Baca halaman detail"]
  B --> C["Baca halaman grup"]
  C --> D["Baca semua detail booking"]
  D --> E{"Semua terbaca?"}
  E -->|Tidak| F["Tampilkan pesan kesalahan"]
  E -->|Ya| G["Buang booking yang dibatalkan"]
  G --> H["Gabungkan jam, line, dan tanggal"]
  H --> I["Tampilkan teks, nomor tersamar"]
```

Total pembayaran dijumlahkan dari nilai **Total** di website, bukan dihitung dari tarif. Satu halaman yang gagal dibaca menghentikan proses, karena grup yang tidak lengkap akan menghasilkan total yang salah.

Jendela invoice memakai Shadow DOM supaya gayanya tidak bercampur dengan halaman admin.

> [!WARNING]
> Invoice membaca HTML halaman reservasi. Kalau struktur halaman website berubah, sesuaikan `parseDetail`, `groupUrl`, dan `detailUrls` di `invoice.js`. Teks S&K dibaca dari `/terms` oleh `parseTerms`.

## Keamanan

- **Hanya membaca reservasi.** Data jadwal, grup, dan detail diambil dengan permintaan GET. Satu-satunya formulir yang dikirim adalah formulir login, dan hanya kalau login otomatis dipakai.
- **Password dan rekening terenkripsi.** Keduanya dienkripsi dengan AES-GCM 256-bit. Kuncinya tidak dapat diekspor dari browser.
- **Jeda setelah login gagal.** Login otomatis berhenti selama 10 menit, atau sampai password disimpan ulang, supaya akun tidak mudah terkunci.
- **Data usaha tidak ada di kode.** Nomor rekening dan nama petugas diisi di Pengaturan dan hanya tersimpan di browser.
- **Pesan tidak terkirim sendiri.** Di WhatsApp Web, extension hanya menempelkan teks atau melampirkan PDF S&K.
- **Pembaruan tidak terpasang sendiri.** `update.js` hanya membaca rilis publik lewat `api.github.com`, tanpa cookie atau data pengguna. Tautan unduhan hanya diterima dari repo ini. Browser tidak mengizinkan extension mengganti berkasnya sendiri, jadi petugas yang memuat versi barunya.

| Izin | Alasan |
| :-- | :-- |
| `barabadminton.com` | Membaca jadwal dan menambahkan tombol invoice |
| `web.whatsapp.com` | Menempelkan laporan dan melampirkan PDF S&K ke chat |
| `storage` | Menyimpan pengaturan |
| `tabs`, `scripting` | Memakai tab admin dan WhatsApp yang sudah terbuka, serta login otomatis |
| `alarms`, `notifications`, `tts`, `offscreen` | Pengingat, pengecekan versi, suara, dan bunyi |

## Build dan rilis

```mermaid
flowchart LR
  T["Tag v*"] --> V["Cocokkan versi"] --> N["Tes"] --> P["Buat dan tanda tangani .crx"] --> G["GitHub Releases"]
```

`scripts/build.sh` membuat `.zip` dan `.crx`. Kunci penandatangan disimpan di secret `CRX_PRIVATE_KEY`, sehingga ID `.crx` sama di setiap versi. Kunci publiknya ada di `key` pada `manifest.json`, supaya pemasangan lewat folder memakai ID yang sama dan versi baru mengganti yang lama. Berkas `.pem` tidak pernah masuk repo.

| Rilis | Isi |
| :-- | :-- |
| `bara-helper-<versi>.zip` | Untuk **Load unpacked** |
| `bara-helper-<versi>.crx` | Paket bertanda tangan |
| `SHA256SUMS.txt` | Checksum kedua berkas |

## Lihat juga

- [README Bara Helper](README.md)
- [Workflow rilis](.github/workflows/release.yml)
- [Dokumentasi extension Chrome](https://developer.chrome.com/docs/extensions)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0A0A0A,60:3A0B0E,100:ED1C24&height=100&section=footer" width="100%" alt="">
