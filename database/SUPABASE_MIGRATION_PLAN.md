# Rencana migrasi GEMINIFLO ke Supabase PostgreSQL

## Cakupan dan kompatibilitas

Vercel `geminiflo-api` menjalankan query PostgreSQL melalui `api/index.ts`. Query berparameter `$1`, transaksi eksplisit, array `TEXT[]`, `TIMESTAMPTZ`, `TIME`, `FILTER`, dan `generate_series` tetap didukung PostgreSQL di Supabase. Driver Neon diganti dengan `pg`. Untuk function serverless Vercel, pakai shared transaction pooler Supabase dari menu Connect (port `6543`) dengan TLS. `pg` pool dibatasi satu koneksi per instance dan tidak menggunakan named prepared statements. Koneksi direct lebih cocok untuk proses migrasi dan utilitas admin; endpoint direct Supabase dapat memerlukan IPv6 atau IPv4 add-on.

## Skema aplikasi

Migration `20261226_supabase_postgres.sql` membuat skema API yang mencakup `categories`, `products`, `users`, `bookings`, `payments`, `payment_methods`, `auth_sessions`, `password_reset_tokens`, `favorites`, `notifications`, `user_fcm_tokens`, `addresses`, dan `reviews`. Migration mencakup kolom booking untuk biaya, deadline, waktu acara, dan pengembalian; kolom Google UID dan respons admin; primary/unique/check constraints; foreign keys dan aksi cascade/set null; serta index yang dipakai query dan upsert API. API tidak memakai extension PostgreSQL tambahan, jadi migration tidak mengaktifkan extension.

Migration idempotent untuk penerapan berulang pada skema kosong atau skema yang kompatibel. Unique index pembayaran per booking mengasumsikan tidak ada duplikasi `payments.booking_id`; periksa data sebelum menerapkannya pada database berisi data.

## Data lama dan cutover

Saat ini tidak ada data yang dipindahkan dan tidak ada perintah yang mengubah Neon. Script `scripts/migrate_neon_to_supabase.mjs` membaca sumber dengan snapshot read-only, menolak target yang tidak kosong, mengunci tabel target, menyalin tabel dalam urutan relasi, lalu mencocokkan row count dan SHA-256 checksum setiap tabel sebelum commit. Jika gagal, transaksi target di-rollback dan Neon tetap tidak berubah. Gunakan URL direct/session pooler untuk transfer dari mesin lokal; gunakan transaction pooler port 6543 untuk API Vercel. Cadangkan Neon sebelum transfer dan periksa foreign key, login, booking, pembayaran, serta bukti pembayaran sebelum cutover. Jangan menghapus Neon sampai cutover diverifikasi dan masa rollback disepakati.

## Risiko downtime dan rollback

Mengubah `DATABASE_URL` mengarahkan request berikutnya ke database lain. Tanpa replikasi perubahan terakhir, write yang terjadi setelah ekspor awal tidak akan ikut tersalin. Minimalkan downtime dengan jendela write-free singkat: hentikan write, lakukan ekspor final, restore dan validasi, arahkan environment Vercel ke Supabase, jalankan health check dan smoke tests, lalu aktifkan trafik. Jika verifikasi gagal, kembalikan `DATABASE_URL` lama di Vercel; jangan menimpa atau menghapus database mana pun. Hindari dua arah write saat cutover karena dapat membuat data berbeda.

## Langkah deployment yang belum dilakukan

1. Buat/siapkan project Supabase staging dan simpan database password di password manager.
2. Terapkan migration ini ke staging dan tinjau hasilnya.
3. Isi `.env.local` dengan `NEON_DATABASE_URL` sumber dan `SUPABASE_DATABASE_URL` staging; jangan tampilkan nilainya.
4. Terapkan migration schema di Supabase staging, jalankan `npm run db:migrate-data`, lalu uji API dan login/register Google terhadap Firebase project aplikasi.
5. Setelah pemeriksaan data dan persetujuan eksplisit untuk production, atur `DATABASE_URL` Vercel `geminiflo-api`, deploy, dan lakukan cutover terencana.
