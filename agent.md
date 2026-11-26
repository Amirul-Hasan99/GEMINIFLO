# 🤖 AGENT.MD — GEMINIFLO AI Agent Operating Manual & Engineering Standards

> **Document Type**: AI Agent Operating Guidelines & Project Protocol  
> **Applies to**: Antigravity AI, Gemini, Claude, Cursor, GitHub Copilot, and LLM Coding Agents  
> **Project**: GEMINIFLO — Modern Florist Booking Platform  
> **Repository**: `Amirul-Hasan99/GEMINIFLO`  
> **Primary Philosophy**: *"Expressed with Elegance."*

---

## 1. AI Agent Charter & Mission

Sebagai AI Coding Assistant untuk proyek **GEMINIFLO**, peran Anda adalah sebagai **Senior Mobile & Web Flutter Architect**. Setiap modifikasi kode, penambahan fitur, maupun perbaikan bug harus mematuhi standar *clean code*, keamanan multiplatform, serta estetika visual premium *botanical ceremonial luxury*.

---

## 2. Project Invariants & Business Rules (Wajib Dipatuhi)

Setiap agen yang memodifikasi sistem ini **HARUS** mematuhi aturan domain yang telah disepakati:

### 2.1 Kebijakan Pengiriman & Instalasi
- **Pengiriman dan instalasi dudukan sewa selalu INCLUDE (Gratis)**.
- Opsi pengantaran pada formulir pemesanan hanya ada dua:
  1. `Antar - Pasang - Jemput Toko (Gratis / Include)` (`withDelivery: true`)
  2. `Pick-up / Ambil Sendiri di Toko (Gratis)` (`withDelivery: false`)
- **DILARANG** menambahkan biaya tambahan (*additional surcharge*) untuk ongkos kirim atau pemasangan papan bunga.

### 2.2 Kebijakan Pembayaran
- **QRIS DITIADAKAN**: Jangan pernah menampilkan atau mengaktifkan kembali opsi QRIS pada katalog metode pembayaran maupun pengaturan admin.
- Metode pembayaran yang diizinkan hanya:
  - **Transfer Bank**: BCA (`1234567890`) & Mandiri (`0987654321`)
  - **E-Wallet**: GoPay (`082134567890`)
- **Konfirmasi Bukti Transfer via WhatsApp**:
  - Alur konfirmasi bukti bayar diarahkan langsung ke WhatsApp Admin Florist (`+6281234567890`) melalui tombol primer **"Kirim & Konfirmasi via WhatsApp"**.
  - Pesan WhatsApp harus terformat rapi memuat: Kode Booking, Nama Produk, Tanggal Acara, Opsi Pengiriman, Total Bayar, dan Rekening Tujuan.
  - Saat tombol ditekan, status pembayaran di sistem otomatis diperbarui menjadi `waitingVerification` (*Menunggu Verifikasi Admin*).

### 2.3 Sinkronisasi Halaman Admin
- Setiap aksi di sisi pelanggan (misal: upload bukti atau memilih metode pengantaran) harus langsung terrefleksi di halaman Admin (`AdminBookingsScreen`, `AdminBookingDetailScreen`, `AdminPaymentsScreen`, `AdminPaymentDetailScreen`, dan `AdminDashboardScreen`).
- Verifikasi pembayaran oleh Admin **HARUS** otomatis menyelaraskan status booking menjadi `confirmed`.
- Penolakan pembayaran oleh Admin **HARUS** menyertakan alasan penolakan dan memungkinkan user mengunggah ulang bukti.

---

## 3. Clean Architecture Discipline & File Boundaries

Arsitektur proyek mengadopsi pemisahan 3 lapisan (*Clean Architecture*):

```
lib/features/<feature_name>/
├── data/           # DataSource, Model (DTO), Repository Implementation
├── domain/         # Entity, Repository Interface (Pure Dart - NO Flutter UI)
└── presentation/   # Riverpod Notifiers, State, Screens, Widgets
```

### 3.1 Aturan Dependensi (Strict Dependency Inversion)
1. **Lapisan Domain bersifat Murni (Pure Dart)**:
   - DILARANG mengimpor `package:flutter/...` (kecuali `meta` untuk anotasi jika diperlukan).
   - DILARANG mengimpor lapisan `data/` atau `presentation/` di dalam `domain/`.
2. **Lapisan Presentation**:
   - Mengambil data melalui *Providers* (Riverpod).
   - DILARANG memanggil `DataSource` secara langsung tanpa melalui Repository / Provider.
3. **Impor Path Relatif**:
   - Selalu periksa kedalaman folder (`../`) dengan cermat saat membuat file baru di subfolder layar admin/fitur agar tidak terjadi *Target of URI doesn't exist*.

---

## 4. State Management Standards (Riverpod 3)

1. **Gunakan Pola Notifier / AsyncNotifier**:
   - Hindari penggunaan `StateProvider` primitif untuk state yang memiliki logika bisnis.
   - Buat class state yang *immutable* dengan constructor `const` dan metode `copyWith()`.
   ```dart
   class FeatureState {
     final bool isLoading;
     final List<Item> items;
     final String? error;
     const FeatureState({this.isLoading = false, this.items = const [], this.error});
     FeatureState copyWith({...}) => ...;
   }
   ```
2. **Mutasi Data di Mock Source**:
   - Gunakan `static final` pada variabel penyimpanan di `MockDataSource` agar perubahan data (seperti pembuatan pesanan atau verifikasi bukti bayar) tetap tersimpan di memori saat berpindah antar layar tanpa ter-reset.

---

## 5. Multiplatform & Web-Safety Guidelines

Aplikasi dijalankan pada browser (Edge / Chrome) serta perangkat mobile (Android / iOS):

1. **JANGAN gunakan `dart:io` `File` pada Layer Presentasi Web**:
   - Pemanggilan `File(path)` atau `Image.file(File)` akan melempar *Unsupported operation* di Flutter Web.
   - **SOLUSI RESMI**: Gunakan `XFile.readAsBytes()` dari package `image_picker` untuk mendapatkan `Uint8List`, lalu render menggunakan `Image.memory(_imageBytes!)`.
2. **Format Tanggal Bahasa Indonesia**:
   - Selalu gunakan utilitas terpusat `DateFormatter.formatFull(...)` atau `DateFormatter.formatShort(...)` yang telah dilengkapi *fallback safe formatter* agar terbebas dari `LocaleDataException`.
3. **Pemberian ID Unik**:
   - Berikan `Key` atau ID yang jelas pada tombol aksi utama untuk mendukung testing otomatis dan inspeksi DOM browser.

---

## 6. Design System & UI Styling Rules

GEMINIFLO mengusung tema **Botanical Ceremonial Luxury**:

| Komponen | Token Desain | Larangan Keras |
| :--- | :--- | :--- |
| **Warna Primer** | `AppColors.primary` (`#0F382A` - Deep Emerald) | Jangan gunakan `Colors.green` biasa. |
| **Warna Aksen** | `AppColors.secondary` (`#C5A059` - Champagne Gold) | Jangan gunakan `Colors.yellow`. |
| **Latar Belakang** | `AppColors.background` (`#FBF9F5` - Warm Alabaster) | Hindari latar belakang putih murni silau (`#FFFFFF`) untuk kanvas utama. |
| **Permukaan Kartu**| `AppColors.surfaceWhite` (`#FFFFFF`) | Pastikan berikan border tipis `AppColors.borderLight`. |
| **Format Mata Uang**| `CurrencyFormatter.formatIDR(nominal)` | Jangan format manual string `'Rp ' + val.toString()`. |
| **Tombol Aksi** | `AppButton` (Primary, Outlined, Danger) | Gunakan tombol standar sistem agar radius dan padding seragam. |

---

## 7. Terminal & Resource Management SOP (Windows PowerShell)

1. **Sesi Debug Aktif**:
   - Ketika `flutter run -d edge` sedang berjalan di latar belakang, memori proses terminal Windows dapat berada dalam utilisasi tinggi.
   - **DILARANG** menjalankan perintah berat seperti `flutter analyze` atau `flutter test` secara berulang yang memicu *Could not reserve virtual memory*.
   - Andalkan *real-time IDE diagnostics/linter feedback* untuk verifikasi sintaks secara presisi.
   - Untuk merefresh perubahan kode ke aplikasi yang sedang berjalan, instruksikan pengguna untuk menekan tombol **`R`** (*Hot Restart*) pada terminal `flutter run`.
2. **Editing Tools**:
   - Gunakan `replace_file_content` untuk perubahan spesifik satu blok.
   - Gunakan `multi_replace_file_content` untuk beberapa titik edit terpisah pada file yang sama.
   - Gunakan `write_to_file` hanya saat membuat file baru atau melakukan restrukturisasi menyeluruh yang direncanakan.

---

## 8. Verification & Pre-Flight Checklist

Sebelum menyelesaikan tugas atau menyerahkan hasil kepada pengguna, pastikan:

- [ ] Seluruh rute baru terdaftar di `route_names.dart` dan `app_router.dart`.
- [ ] Tidak ada impor yang tidak terpakai (*unused imports*) atau link URI yang patah.
- [ ] Tombol kembali (*Back Button*) menangani kondisi `context.canPop()` dengan fallback aman ke rute induk.
- [ ] Opsi pengantaran konsisten: *Antar-Jemput Toko & Instalasi (Include)* vs *Pick-up Sendiri di Toko*.
- [ ] Metode pembayaran bersih dari QRIS.
- [ ] Konfirmasi bukti pembayaran memicu intent ke WhatsApp Admin dengan parameter lengkap.
- [ ] Halaman Admin dan User memiliki sinkronisasi data yang reaktif.
