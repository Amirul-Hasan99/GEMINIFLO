# 🏛️ GEMINIFLO — System Architecture & Technical Specification

> **Tagline**: *"Expressed with Elegance."*  
> **Platform**: Flutter Cross-Platform (Mobile Touch-First: Android, iOS & Responsive Web)  
> **Architecture Pattern**: Clean Architecture + Feature-First (Screaming Architecture)  
> **State Management**: Riverpod 3 (Notifier / AsyncNotifier Pattern)  
> **Routing Engine**: GoRouter 14 with Role-Based Access Control Guards  
> **Target Release**: Q4 2026 | **Version**: 1.0.0

---

## 1. Executive Architecture Summary

GEMINIFLO adalah sistem aplikasi *digital florist & ceremonial flower board booking platform* yang dirancang dengan standar *enterprise-grade*. Sistem ini dibangun menggunakan arsitektur modular yang memisahkan tanggung jawab secara tegas (*Separation of Concerns*) melalui Clean Architecture, menjamin keterujian (*testability*), skalabilitas penambahan modul bisnis baru, dan kemudahan migrasi dari *mock data source* ke *production database* (Neon Serverless PostgreSQL).

```mermaid
graph TD
    UI[Presentation Layer: Screens & Widgets] --> Providers[Riverpod Notifiers & State]
    Providers --> Domain[Domain Layer: Use Cases & Entities]
    Data[Data Layer: Repositories & Data Sources] -.->|Implements Interfaces| Domain
    Data --> Remote[Remote DB: Neon PostgreSQL / REST API]
    Data --> Local[Local Storage: Secure Storage / SharedPreferences]
    Data --> Mock[In-Memory Mock Storage: Static Persistence]
```

---

## 2. Technology Stack & Dependencies

| Category | Technology / Library | Purpose & Rationale |
| :--- | :--- | :--- |
| **Core Framework** | Flutter 3.x & Dart 3.x | Single codebase untuk Android, iOS, dan Web dengan performa native 60fps. |
| **State Management** | `flutter_riverpod: ^2.5.1` (v3 Notifier) | *Compile-time safety*, modular tanpa *context dependency*, mudah diuji secara isolasi. |
| **Routing** | `go_router: ^14.2.0` | URL-driven navigation, deep linking, path parameters, dan *declarative auth redirect guards*. |
| **Network & API** | `dio: ^5.4.3+1` | Interceptor, timeout management, request canceling, dan response serialization. |
| **Database** | Neon Serverless PostgreSQL (`ep-snowy-haze-at8e3hc2-pooler.c-9.us-east-1.aws.neon.tech`) | Penyimpanan relasional cloud serverless dengan autoscale compute & pooling. |
| **Image Handling** | `image_picker: ^1.1.2` | Akses native kamera dan galeri HP, dengan pemrosesan *in-memory bytes* (`Uint8List`) untuk keamanan web. |
| **External Intent** | `url_launcher: ^6.3.0` | Integrasi komunikasi langsung dengan WhatsApp Admin & Customer. |
| **Security & Storage** | `flutter_secure_storage: ^9.2.2`, `shared_preferences: ^2.2.3` | Penyimpanan token sesi berenkripsi (Keystore/Keychain) dan preferensi pengguna. |
| **Design & Typography** | `google_fonts: ^6.2.1` | Tipografi berkelas: *Plus Jakarta Sans* & aksen seremonial mewah. |

---

## 3. High-Level Architectural Layers

GEMINIFLO mengadopsi **Clean Architecture** yang dibagi menjadi 3 lapisan per fitur:

### 3.1 Domain Layer (The Core)
- Lapisan paling murni (*pure Dart*), **tidak memiliki dependensi** pada Flutter UI, Riverpod, atau external packages.
- Berisi:
  - **Entities**: Objek bisnis utama (`Booking`, `Payment`, `Product`, `User`, `Category`).
  - **Repositories (Interfaces)**: Kontrak abstrak yang mendefinisikan operasi data (`BookingRepository`, `PaymentRepository`, `AuthRepository`).

### 3.2 Data Layer (Data & Infrastructure)
- Mengimplementasikan antarmuka dari Domain Layer.
- Berisi:
  - **Data Sources**: Sumber data mentah. GEMINIFLO dilengkapi `MockDataSource` dengan penyimpanan `static memory` (data persist sepanjang sesi app) dan siap beralih ke `RemoteDataSource` PostgreSQL.
  - **Models**: Serializer / Deserializer DTO (`fromJson`, `toJson`).
  - **Repositories Implementation**: Mengorkestrasi pengambilan data lokal/remote dan menerjemahkan model data mentah menjadi domain entity.

### 3.3 Presentation Layer (UI & Interaction)
- Berisi seluruh elemen visual dan reaksi pengguna.
- Berisi:
  - **Providers / Notifiers**: Mengelola *immutable state* menggunakan Riverpod 3 `Notifier<T>` atau `AsyncNotifier<T>`.
  - **Screens**: Layar aplikasi responsif dengan Scaffold, AppBar seragam, dan *smart pop/back navigation*.
  - **Widgets**: Komponen UI independen dan *reusable*.

---

## 4. Directory & Codebase Organization

```
lib/
├── core/                               # Core shared infrastructure
│   ├── config/                         # App config, environment, Firebase/Neon specs
│   │   ├── app_config.dart
│   │   └── firebase_config.dart
│   ├── errors/                         # Custom exceptions & failure models
│   ├── network/                        # Dio client, interceptors & error handlers
│   ├── router/                         # GoRouter configuration & route name constants
│   │   ├── app_router.dart
│   │   └── route_names.dart
│   ├── theme/                          # Design tokens, color palette, typography, spacing
│   │   ├── app_colors.dart
│   │   ├── app_spacing.dart
│   │   └── app_theme.dart
│   ├── utils/                          # Currency, Indonesian date formatter, input validators
│   │   ├── currency_formatter.dart
│   │   └── date_formatter.dart
│   └── widgets/                        # Shared atomic UI widgets
│       ├── app_button.dart
│       ├── app_logo.dart
│       ├── empty_widget.dart
│       └── loading_widget.dart
│
├── features/                           # Feature-First Modular Slices
│   ├── auth/                           # Authentication & Onboarding
│   │   ├── data/ (datasources, repositories, models)
│   │   ├── domain/ (entities, repositories)
│   │   └── presentation/ (providers, screens)
│   ├── booking/                        # Rental booking form & confirmation
│   ├── catalog/                        # Product discovery, detail & availability checker
│   ├── payment/                        # Payment methods, proof upload & verification
│   ├── orders/                         # Customer order history & tracking
│   ├── profile/                        # Customer profile, addresses, help & FAQ
│   └── admin/                          # Business Administrator Workspace
│       ├── dashboard/                  # Revenue summary & pending action badges
│       ├── products/                   # Catalog inventory CRUD
│       ├── bookings/                   # Booking processing & WhatsApp coordination
│       ├── payments/                   # Proof inspection & approval/rejection desk
│       ├── reports/                    # Monthly analytics & operational logs
│       └── settings/                   # Business rules & bank account toggles
│
└── main.dart                           # App bootstrap, localization init, ProviderScope
```

---

## 5. Two-Status Lifecycle Engine

Sistem GEMINIFLO memisahkan **Status Pemesanan (*Booking Status*)** dan **Status Pembayaran (*Payment Status*)** untuk akurasi operasional:

```mermaid
stateDiagram-v2
    [*] --> pendingPayment: User Submit Booking Form
    pendingPayment --> waitingVerification: User Konfirmasi via WhatsApp / Upload Bukti
    
    state AdminDesk {
        waitingVerification --> verified: Admin Approve Bukti
        waitingVerification --> rejected: Admin Tolak Bukti
    }
    
    verified --> confirmed: Otomatis Sinkronisasi
    rejected --> pendingPayment: Minta Upload Ulang Bukti
    
    confirmed --> processing: Tim Workshop Mulai Rangkai
    processing --> ready: Bunga Selesai Dirangkai
    ready --> completed: Diantar/Dipasang / Diambil Customer
    
    pendingPayment --> cancelled: User / Admin Batalkan
    confirmed --> cancelled: Pembatalan Darurat
```

### Matriks Pemetaan Status

| Tahapan Operasional | Status Booking (`BookingStatus`) | Status Pembayaran (`PaymentStatus`) | Aksi User | Aksi Admin |
| :--- | :--- | :--- | :--- | :--- |
| **Menunggu Pembayaran** | `pendingPayment` | `unpaid` | Pilih Metode & Transfer | Monitor batas waktu |
| **Konfirmasi WA / Upload** | `pendingPayment` | `waitingVerification` | Kirim format pesan ke WA Admin | Inspeksi bukti di Admin Desk |
| **Verifikasi Sukses** | `confirmed` | `verified` | Pantau status persiapan | Menugaskan tim perakit bunga |
| **Proses Perakitan** | `processing` | `verified` | Menunggu pengiriman | Mengunggah foto hasil rangkaian |
| **Papan Siap / Terpasang** | `ready` / `completed` | `verified` | Terima papan / Acara selesai | Ambil dudukan sewa (jika diantar) |
| **Penolakan Bukti** | `pendingPayment` | `rejected` | Perbaiki & upload ulang bukti | Input alasan penolakan via modal |

---

## 6. Payment & Verification Architecture

Sesuai aturan bisnis terbaru GEMINIFLO:
1. **Metode Pembayaran**:
   - Transfer Bank: **BCA** (`1234567890` a.n. `Geminiflo_`) & **Mandiri** (`0987654321` a.n. `Geminiflo_`).
   - E-Wallet: **GoPay** (`082134567890` a.n. `Geminiflo_`).
   - *QRIS ditiadakan dari sistem.*
2. **Alur Konfirmasi Langsung ke WhatsApp**:
   - Laman Bukti Pembayaran (`/payment/:bookingId/proof`) merangkum seluruh parameter pesanan:
     - Kode Booking
     - Nama Produk Papan Bunga
     - Tanggal Acara
     - Opsi Pengiriman: *Antar-Jemput Toko & Instalasi (Include)* vs *Pick-up / Ambil Sendiri di Toko*
     - Total Pembayaran
     - Rekening Tujuan
   - Tombol primer **"Kirim & Konfirmasi via WhatsApp"** mengaktifkan status `waitingVerification` dan meluncurkan tautan deep-link `https://wa.me/6281234567890?text=...`.
3. **Web-Safe Media Handling**:
   - Gambar struk transfer diproses menggunakan *in-memory bytes* (`Uint8List`) melalui `XFile.readAsBytes()` dan dirender dengan `Image.memory`. Pendekatan ini 100% aman dari crash filesystem `dart:io` pada Flutter Web maupun desktop.

---

## 7. Role-Based Access Control (RBAC) & Router Architecture

Sistem navigasi dikendalikan oleh **`GoRouter`** dengan *top-level redirect guard* otomatis:

```dart
redirect: (context, state) {
  final authState = ref.read(authStateProvider);
  final isAuthenticated = authState.isAuthenticated;
  final isAdmin = authState.user?.role == 'admin';
  final location = state.uri.path;

  // Unauthenticated users are redirected to login
  if (!isAuthenticated && !isPublicRoute(location)) return RouteNames.login;

  // Authenticated non-admin attempting to access admin workspace
  if (isAuthenticated && !isAdmin && location.startsWith('/admin')) {
    return RouteNames.home;
  }

  // Admin logging in directly routes to Admin Dashboard
  if (isAuthenticated && isPublicRoute(location)) {
    return isAdmin ? RouteNames.adminDashboard : RouteNames.home;
  }

  return null;
}
```

---

## 8. Web Responsiveness & Multiplatform Compatibility

1. **Responsive Viewport Containment**:
   - Antarmuka utama dirancang *mobile-first* (375px–430px optimal viewport) dengan *layout center-aligned* pada layar web lebar agar tetap menjaga estetika smartphone mewah.
2. **Platform Guarding**:
   - Menghindari pemanggilan pustaka native platform secara langsung tanpa isolasi (`dart:io` tidak diimpor di lapisan presentasi yang berjalan di Web).
3. **Locale Initialization**:
   - Dukungan format tanggal Bahasa Indonesia (`id_ID`) diinisialisasi secara asinkron di `main.dart` via `initializeDateFormatting('id_ID', null)` dengan *fallback safe-formatter* (`DateFormatter.formatFull`).

---

## 9. Testing & Quality Assurance Architecture

- **Unit Tests**:
  - `test/features/auth/`: Validasi login dummy, hashing, dan state persistence.
  - `test/features/booking/`: Kalkulasi biaya gratis ongkir/instalasi, validasi bentrok tanggal, dan transisi status sewa.
  - `test/features/payment/`: Verifikasi approval/rejection logic dan mock persistent storage.
- **Widget & Screen Tests**:
  - `test/help_faq_screen_test.dart`: Memastikan FAQ tidak mengalami assertion crash mouse tracker di Flutter Web.
