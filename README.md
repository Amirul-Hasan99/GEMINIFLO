# 🌸 GEMINIFLO_ — Aplikasi Booking Papan Bunga
> **"EXPRESSED WITH ELEGANCE."**

GEMINIFLO_ adalah aplikasi mobile Flutter terintegrasi untuk pemesanan, persewaan, dan pengelolaan papan bunga (Pernikahan, Grand Opening, Ulang Tahun, Wisuda, Duka Cita, dan Promosi) dengan antarmuka elegan dan dukungan multi-role (Pelanggan & Admin).

---

## 🔐 Akun dan data

Akun pelanggan dan booking disimpan oleh backend pada PostgreSQL. Satu-satunya akun admin memakai email `geminiflo@admin.com`; login memerlukan kata sandi yang tersimpan sebagai hash. Kata sandi admin harus disetel melalui variabel lingkungan `ADMIN_PASSWORD` (minimal 12 karakter) saat menjalankan bootstrap atau backend Dart lokal. Jangan simpan kata sandi di repository. Google Sign-In ditolak untuk akun admin, dan rute admin memeriksa sesi serta role di backend.

Booking pelanggan disimpan melalui API dengan user ID dari sesi login. Panel admin menampilkan data kontak akun dan detail acara dari booking tersebut.

### API Vercel dan PostgreSQL

API `geminiflo-api` dideploy sebagai Vercel Functions di `https://geminiflo-api.vercel.app/api`. API membaca `DATABASE_URL` dari environment server; jangan taruh URL database di Flutter atau Git. Untuk Supabase di Vercel, gunakan URL **Transaction pooler** dari menu Connect (port `6543`) dengan TLS. Salin `.env.example` menjadi `.env.local` untuk pengujian lokal dan isi hanya dengan kredensial database staging. `RESEND_API_KEY` dan `MAIL_FROM` diperlukan untuk reset kata sandi; `APP_RESET_URL` dan `FIREBASE_SERVICE_ACCOUNT_JSON` mendukung konfigurasi reset/push. Backend memvalidasi Firebase ID token terhadap project `geminiflo-3d7f0`.

Kode koneksi dan migration Supabase sudah tersedia, tetapi environment Vercel dan database production belum diubah. Untuk transfer staging, isi `NEON_DATABASE_URL` dan `SUPABASE_DATABASE_URL` di `.env.local`; pastikan Supabase staging sudah diberi schema dan kosong. Jalankan `npm run db:migrate-data`. Script hanya membaca Neon, mengunci tabel target, membatalkan transaksi jika target berisi data atau hitungan tidak cocok, dan tidak menghapus sumber. Neon tetap tidak disentuh.

Build release Flutter otomatis memakai URL API production. Build debug tetap memakai backend lokal. Untuk mengubah URL saat build, gunakan `--dart-define=API_BASE_URL=https://geminiflo-api.vercel.app/api`.

```bash
flutter build appbundle --release
flutter build apk --release
flutter build ipa --release
```

Build iOS harus dijalankan pada macOS dengan Xcode.

---

## ✨ Fitur Utama Aplikasi

1. **Identitas Brand Baru & Logo Resmi:**
   * Logo lingkaran eksklusif dengan aksen Rose & Emerald (`AppLogo`).
   * Desain AppBar hijau dengan teks dan ikon kontras putih yang bersih.
   * Tombol kembali (*Back Button*) pintar di setiap halaman sub-menu.

2. **Upload Foto Produk & Bukti Pembayaran:**
   * Mendukung pemilihan foto langsung dari **Galeri HP** maupun **Kamera HP** secara native (`image_picker`).
   * Dilengkapi izin (*permission*) kamera dan galeri Android di mode Release APK.

3. **Multi-role Navigation & Routing:**
   * Menggunakan `go_router` dengan pemisahan alur otomatis antara *User* dan *Admin*.
   * Error Handling 404 jika halaman tidak ditemukan.

4. **Kalkulasi Biaya & Status Real-time:**
   * Perhitungan transparan biaya sewa, biaya pengiriman, dan biaya instalasi.
   * Status pesanan lengkap (*Pending Payment*, *Waiting Verification*, *Confirmed*, *Processing*, *Ready*, *Completed*, *Cancelled*).

---

## 🛠️ Petunjuk Jalankan Aplikasi (Development)

### Login Google dan sinkronisasi database

1. Daftarkan aplikasi Android dengan application ID `com.geminiflo.geminiflo_booking` di proyek Firebase, aktifkan provider Google pada Firebase Authentication, lalu letakkan `google-services.json` di `android/app/google-services.json`.
2. Tambahkan SHA-1 dan SHA-256 signing key Android ke Firebase. Untuk web, tambahkan domain production Vercel ke Firebase Authentication > Settings > Authorized domains, serta origin production dan `http://localhost:7357` ke Authorized JavaScript origins pada OAuth Web Client.
3. Jalankan `npm run web:run` untuk membuka web lokal di `http://localhost:7357`; API login memakai `https://geminiflo-api.vercel.app/api`. Jalankan `npm run web:build` untuk membuat keluaran web di `build/web` dan gunakan folder tersebut sebagai output deployment web.
4. Project ID pada konfigurasi saat ini adalah `geminiflo-3d7f0`. Aplikasi web membaca API key dan OAuth Web Client ID dari `android/app/google-services.json`; backend Vercel memakai ID project tersebut secara tetap dan tidak membutuhkan `FIREBASE_PROJECT_ID`.
5. Untuk database Supabase staging baru, tinjau lalu jalankan `database/migrations/20261226_supabase_postgres.sql` melalui SQL Editor Supabase. Setelah target kosong dan URL sumber/target tersedia, jalankan `npm run db:migrate-data` untuk menyalin data dan memeriksa jumlah row. Migration schema hanya membuat skema; script transfer tidak mengubah Neon.

Login Google menghasilkan sesi GEMINIFLO setelah token Firebase diverifikasi. Role admin tetap berasal dari akun yang sudah terdaftar di backend.

1. **Atur koneksi backend:**
   Backend Dart lokal lama berjalan di port `8000` dan masih memakai variabel `NEON_DATABASE_URL`; ini terpisah dari Vercel `geminiflo-api` yang memakai `DATABASE_URL`. Untuk pengujian API Supabase staging, arahkan build aplikasi ke backend staging yang sesuai lewat `--dart-define=API_BASE_URL=...`. Jangan gunakan bootstrap otomatis pada database berisi data karena skrip tersebut menghapus beberapa akun contoh.
   Android emulator menggunakan `10.0.2.2`; HP fisik harus memakai alamat IP LAN komputer melalui `--dart-define=API_BASE_URL=http://<IP-KOMPUTER>:8000/api`.

2. **Jalankan Pub Get:**
   ```bash
   flutter pub get
   ```

3. **Jalankan Unit Test:**
   ```bash
   flutter test
   ```

4. **Jalankan Aplikasi di Emulator / HP (Debug):**
   ```bash
   flutter run
   ```

5. **Build APK Siap Install di Android (Release):**
   ```bash
   flutter build apk --release
   ```
   *File APK hasil build berada di:*
   `build/app/outputs/flutter-apk/app-release.apk`

---

## 🎨 Teknologi & Library

* **Framework:** Flutter & Dart (Material 3)
* **State Management:** Riverpod (`flutter_riverpod`)
* **Routing:** `go_router`
* **Image Picker:** `image_picker`
* **Network & Storage:** `dio`, `flutter_secure_storage`, `shared_preferences`
* **Design & Typography:** `google_fonts` (Plus Jakarta Sans & Serif Accent)
