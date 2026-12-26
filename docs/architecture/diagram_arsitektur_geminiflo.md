# Diagram Arsitektur GEMINIFLO

> **Cakupan:** diagram komponen dan deployment mengikuti target koneksi backend pada repository: Flutter + Riverpod, API TypeScript pada Vercel Functions, Supabase PostgreSQL, dan Firebase Authentication. Kode koneksi sudah disiapkan; production belum dialihkan. Panah menunjukkan arah komunikasi utama.

## 1. Diagram Komponen

```mermaid
flowchart LR
  subgraph Aktor
    customer["Pelanggan"]
    admin["Admin Florist"]
  end

  subgraph Client["Aplikasi GEMINIFLO — Flutter / Dart"]
    direction TB
    ui["Antarmuka Flutter\nKatalog · Booking · Pembayaran\nPesanan · Dashboard Admin"]
    state["State & Navigasi\nRiverpod · GoRouter · RBAC"]
    domain["Logika Bisnis\nModel · Repository · Validasi"]
    data["Sumber Data API\nDio · Auth / Catalog / Booking\nPayment / Profile / Admin"]
    local["Penyimpanan Perangkat\nSecure Storage · Preferences"]
    ui --> state --> domain --> data
    state <--> local
  end

  subgraph Cloud["Layanan Cloud"]
    api["REST API GEMINIFLO\nTypeScript · Vercel Functions"]
    auth["Firebase Authentication\nEmail / Google · ID Token"]
    db[("Supabase PostgreSQL\nUsers · Products · Bookings\nPayments · Reviews · Addresses")]
    api -->|SQL via koneksi server| db
    api <-->|Validasi Firebase ID token| auth
  end

  wa["WhatsApp Admin\nKonfirmasi / koordinasi"]
  customer --> ui
  admin --> ui
  data <-->|HTTPS · REST/JSON| api
  ui -->|Login / daftar| auth
  ui -->|Deep link untuk konfirmasi| wa
```

## 2. Diagram Deployment

```mermaid
flowchart TB
  subgraph Perangkat["Perangkat pengguna"]
    mobile["Android / iOS\nAplikasi Flutter"]
    browser["Browser\nAplikasi Flutter Web"]
    secure["Penyimpanan sesi lokal\nSecure Storage / Preferences"]
    mobile <--> secure
  end

  subgraph Hosting["Vercel"]
    web["Web statis\nFlutter Web build"]
    functions["API Functions\nTypeScript · /api"]
    web -. "disajikan ke browser" .-> browser
  end

  subgraph Firebase["Firebase"]
    firebaseAuth["Firebase Authentication\nEmail / Google sign-in"]
  end

  subgraph Database["Supabase Cloud (target)"]
    postgres[("PostgreSQL\nDatabase GEMINIFLO")]
  end

  mobile -->|HTTPS REST| functions
  browser -->|HTTPS REST| functions
  mobile -->|Autentikasi| firebaseAuth
  browser -->|Autentikasi| firebaseAuth
  functions -->|Validasi ID token| firebaseAuth
  functions -->|DATABASE_URL rahasia\nSQL / SSL| postgres
```

## Ringkasan alur

1. Pelanggan atau admin menggunakan aplikasi Flutter di ponsel atau browser.
2. Firebase menangani autentikasi; aplikasi mengirim permintaan data ke REST API GEMINIFLO melalui HTTPS.
3. API berjalan sebagai Vercel Functions, memvalidasi sesi dan membaca/menulis data di PostgreSQL melalui `DATABASE_URL`. Kredensial database berada di konfigurasi lingkungan server.
4. Target penyimpanan data utama adalah Supabase PostgreSQL. Neon tetap tidak berubah sampai migrasi data dan cutover dilakukan secara terencana.
5. Konfirmasi WhatsApp dibuka melalui tautan dari aplikasi untuk koordinasi pelanggan dan admin.

> **Catatan:** bukti pembayaran dikirim ke API dan disimpan pada kolom `proof_url`; diagram tidak mengasumsikan layanan penyimpanan file eksternal karena repository tidak menunjukkan integrasi object storage.
