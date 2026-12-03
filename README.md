# Aplikasi Presensi Praktikum

Aplikasi lintas platform (**Android**, **iOS**, dan **Web**) berbasis **React Native (Expo)**, **Expo Router**, **Cloud Firestore**, dan **Midtrans Snap** untuk pencatatan kehadiran praktikum, manajemen izin, validasi geofence laboratorium, serta pengelolaan tagihan denda keterlambatan.

Antarmuka mengadopsi sistem desain **Quest Warm Academic Studio** (dukungan tema Terang dan Gelap yang dapat diganti langsung di header), tata letak adaptif untuk **handphone**, **tablet**, **laptop**, dan **desktop**, serta preview skeleton struktural dengan mikro-animasi monoline geometris ringan yang ramah perangkat berspesifikasi rendah dan menghormati pengaturan *Reduce Motion*.

---

## Pembagian Peran & Ruang Kerja (Strict Role Isolation)

Setiap pengguna hanya melihat navigasi, data, dan aksi sesuai perannya masing-masing (diterapkan di `QuestShell`, route guard Expo Router, dan Firestore Security Rules):

| Peran | Menu & Rute Terbatas | Kemampuan Utama |
| :--- | :--- | :--- |
| **Praktikan** (`praktikan`) | `/jadwal`, `/praktikan/*`, `/peta` | Melihat jadwal kelas, cek radius GPS & catat kehadiran, mengajukan izin ketidakhadiran dengan pratinjau analisis sentimen lokal, serta membayar tagihan denda via Midtrans Snap. |
| **Asprak** (`asisten`) | `/jadwal`, `/asisten/*`, `/peta` | Membuka/menutup sesi praktikum, mengelola sesi pada `Kelas Saya`, mengajukan **Izin & Penyesuaian Jadwal** beserta alasan & deteksi bentrok waktu (otomatis mengirim notifikasi ke praktikan), memantau rekap hadir, serta menyetujui/menolak izin praktikan. |
| **Aslab** (`aslab`) | `/aslab/*`, `/peta` | Memantau okupansi seluruh laboratorium (Hari/Minggu/Bulan), CRUD laboratorium & koordinat radius GPS, distribusi Single/Bulk CSV untuk Praktikan dan Asprak, pemindahan anggota antar lab, serta rekap keuangan denda. |

---

## Fitur Utama

1. **Autentikasi & Perlindungan Rute Berbasis Peran**
   - Login berbasis Firebase Auth dengan pengalihan otomatis ke ruang kerja peran yang tepat (`/jadwal` untuk Praktikan/Asprak, `/aslab` untuk Aslab, atau `/akun-bermasalah` bila profil belum tersedia).
2. **Validasi Lokasi Laboratorium (Geofence + Peta Interaktif)**
   - Verifikasi jarak perangkat dan akurasi GPS terhadap titik pusat dan radius laboratorium, lengkap dengan peta Leaflet lintas platform (WebView native di Android/iOS dan `iframe` di Web).
3. **Izin & Penyesuaian Jadwal Asprak**
   - Asprak dapat mengajukan penyesuaian tanggal, jam, atau ruangan pengganti pada sesi berstatus `BELUM_DIBUKA` dengan alasan terstruktur dan pemeriksaan irisan jadwal, lalu langsung memberi kabar ke seluruh praktikan kelas via notifikasi push.
4. **Pengajuan Izin Praktikan & Analisis Sentimen Lokal**
   - Model klasifikasi sentimen lokal berjalan di perangkat sebagai informasi pendukung Asprak tanpa mengambil keputusan otomatis.
5. **Denda Keterlambatan & Pembayaran Midtrans Snap**
   - Penerbitan tagihan otomatis bagi praktikan yang melewati masa toleransi laboratorium, pembayaran via Midtrans Snap, verifikasi status oleh backend (`backend/`), dan riwayat transaksi persisten.
6. **UI/UX Ringan & Adaptif Multi-Perangkat**
   - Rail ikon kiri untuk tablet/laptop/desktop, bilah navigasi bawah (`>= 48px` target sentuh) untuk handphone, toggle mode Terang/Gelap, tipografi terbundel `Newsreader` & `Instrument Sans` (SIL OFL 1.1), skeleton preview berpola layout halaman, dan mikro-animasi `react-native-reanimated` (`transform` & `opacity` saja).

---

## Struktur Direktori Utama

```text
├── assets/
│   ├── fonts/                   # Tipografi lokal Newsreader & Instrument Sans (SIL OFL 1.1)
│   └── images/                  # Ikon aplikasi, adaptive icon, splash icon, & favicon
├── backend/                     # Backend verifikasi & webhook Midtrans Snap
├── docs/                        # Dokumentasi sprint & SRS
├── firestore.rules              # Aturan keamanan Firestore (deny-by-default)
├── tests/                       # Uji unit Firestore Security Rules
└── src/
    ├── app/
    │   ├── _layout.tsx          # ThemeModeProvider, AuthProvider, & Stack.Protected
    │   ├── login.tsx            # Halaman masuk responsif
    │   ├── register.tsx         # Pendaftaran publik (role selalu praktikan)
    │   ├── jadwal/index.tsx     # Workspace jadwal Praktikan & Asprak
    │   ├── peta/index.tsx       # Peta interaktif laboratorium
    │   ├── praktikan/           # Detail sesi, presensi GPS, riwayat, izin, & denda
    │   ├── asisten/             # Kontrol sesi Asprak, Kelas Saya, & pemeriksaan izin
    │   └── aslab/               # Dashboard Aslab, Kelola Lab, & Distribusi CSV
    ├── components/
    │   ├── ui/                  # QuestShell, BrandLogo, MonolineIcon, SkeletonPreview
    │   ├── asisten/             # RescheduleIzinSheet (Izin Penyesuaian Jadwal Asprak)
    │   ├── map/                 # Komponen peta Leaflet & sheet informasi lab
    │   └── screen-kit.tsx       # FormField, PrimaryButton, FormSheet, ConfirmSheet
    ├── context/                 # AuthContext & ThemeModeContext
    ├── hooks/                   # Subscription data, lokasi, push token, & preferensi gerak
    ├── lib/                     # Geofence, kebijakan denda, CSV parser, & jadwal util
    └── services/                # Klien Firebase, auth, sesi, izin, pembayaran, & notifikasi
```

---

## Cara Menjalankan Proyek

1. **Instal dependensi**
   ```bash
   npm install
   ```

2. **Konfigurasi environment (`.env.local`)**
   Salin `.env.example` menjadi `.env.local`, lalu isi `EXPO_PUBLIC_PAYMENT_API_URL` (URL backend Midtrans Vercel) serta konfigurasi `EXPO_PUBLIC_FIREBASE_*` jika menjalankan aplikasi di Expo Web:
   ```bash
   cp .env.example .env.local
   ```
   Untuk build native Android, letakkan `google-services.json` di akar proyek (diabaikan oleh Git).

3. **Jalankan server pengembangan Expo**
   - Semua platform (menu interaktif):
     ```bash
     npx expo start
     ```
   - Web browser (laptop / desktop / mobile browser):
     ```bash
     npx expo start --web
     ```
   - Jika memakai Wi-Fi yang memblokir koneksi lokal ke perangkat fisik:
     ```bash
     npx expo start --tunnel
     ```

---

## Pemeriksaan Kualitas & Pengujian

Jalankan perintah berikut sebelum melakukan *commit* atau membuka Pull Request:

```bash
npx expo lint
npx tsc --noEmit
```

Untuk menguji Firestore Security Rules secara lokal dengan Firebase Emulator:

```bash
npm run test:rules
```
