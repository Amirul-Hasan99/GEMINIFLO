# 🌸 GEMINIFLO_ — Aplikasi Booking Papan Bunga
> **"EXPRESSED WITH ELEGANCE."**

GEMINIFLO_ adalah aplikasi mobile Flutter terintegrasi untuk pemesanan, persewaan, dan pengelolaan papan bunga (Pernikahan, Grand Opening, Ulang Tahun, Wisuda, Duka Cita, dan Promosi) dengan antarmuka elegan dan dukungan multi-role (Pelanggan & Admin).

---

## 🔐 Akun dan data

Akun pelanggan dibuat melalui formulir pendaftaran dan disimpan di Neon. Satu-satunya akun admin adalah `geminiflo@admin.com` dengan kata sandi `admin000`. Backend menyinkronkan kredensial ini ke Neon saat mulai. Email admin lain tidak dipromosikan. Backend menghapus akun contoh lama `geminiflo@user.com`, `user@geminiflo.com`, dan `admin@geminiflo.com` saat migrasi.

Booking pelanggan disimpan ke Neon dengan user ID dari sesi login. Panel admin menampilkan data kontak akun dan detail acara dari booking tersebut.

### API Vercel dan Neon

API produksi dideploy sebagai Vercel Functions di `https://geminiflo-api.vercel.app/api`. `DATABASE_URL` disimpan sebagai environment variable **Sensitive** di Vercel, bukan di aplikasi Flutter atau Git. Backend memvalidasi Firebase ID token terhadap project `geminiflo-3d7f0`, sehingga `FIREBASE_PROJECT_ID` tidak diperlukan di Vercel. Untuk menjalankan backend Dart lokal, atur `FIREBASE_WEB_API_KEY` pada `.env.local`. Untuk menjalankan bootstrap manual, masukkan `DATABASE_URL` ke `.env.local` yang diabaikan Git lalu jalankan `npm run db:bootstrap`; gunakan hanya saat migrasi awal yang memang diperlukan. Reset kata sandi memerlukan `RESEND_API_KEY` dan `MAIL_FROM` di Environment Variables Vercel.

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
2. Aktifkan juga provider **Email/Password** di Firebase Authentication > Sign-in method. Pendaftaran dengan email mengirim tautan verifikasi Firebase terlebih dahulu; akun GEMINIFLO dibuat setelah email diverifikasi. API menolak token yang belum diverifikasi atau alamatnya tidak cocok. Jika provider ini nonaktif, pendaftaran email akan menampilkan pesan konfigurasi Firebase.
3. Tambahkan SHA-1 dan SHA-256 signing key Android ke Firebase. Untuk web, tambahkan domain production Vercel ke Firebase Authentication > Settings > Authorized domains, serta origin production dan `http://localhost:7357` ke Authorized JavaScript origins pada OAuth Web Client.
4. Jalankan `npm run web:run` untuk membuka web lokal di `http://localhost:7357`; API login memakai `https://geminiflo-api.vercel.app/api`. Jalankan `npm run web:build` untuk membuat keluaran web di `build/web` dan gunakan folder tersebut sebagai output deployment web.
5. Project ID pada konfigurasi saat ini adalah `geminiflo-3d7f0`. Aplikasi web membaca API key dan OAuth Web Client ID dari `android/app/google-services.json`; backend Vercel memakai ID project tersebut secara tetap dan tidak membutuhkan `FIREBASE_PROJECT_ID`.
6. Sebelum fitur ulasan dan pengembalian papan bunga digunakan di Neon, jalankan SQL pada `database/migrations/20261125_google_auth_reviews_returns.sql` melalui Neon SQL Editor. Migrasi menambahkan identitas Firebase, waktu pengembalian, tabel ulasan, dan indeks ulasan.

Login Google menghasilkan sesi GEMINIFLO setelah token Firebase diverifikasi. Role admin tetap berasal dari akun yang sudah terdaftar di backend.

1. **Atur koneksi backend:**
   Atur `NEON_DATABASE_URL` di lingkungan backend. Atur juga `RESEND_API_KEY` dan `MAIL_FROM` dari domain pengirim Resend yang sudah diverifikasi untuk mengirim tautan reset kata sandi; `APP_RESET_URL` opsional (default tautan aplikasi `geminiflo://reset-password`). Jalankan `run_backend.bat` dari folder proyek. API tersedia di port `8000` dan terhubung ke Neon; aplikasi tidak memakai database lokal untuk akun, katalog, alamat, booking, pembayaran, notifikasi, atau pelanggan.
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
