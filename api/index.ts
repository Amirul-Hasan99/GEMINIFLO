import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Pool } from '@neondatabase/serverless';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { bookingReview, catalogProducts, changeBookingStatus, createBooking, deleteReview, expirePendingBookings, FirebaseTokenError, firebaseLogin, listReviews, markBookingReturned, productAvailability, productAvailabilityCalendar, sendPushNotification, verifiedRegistrationClaims } from './feature-routes.js';

const g = globalThis as typeof globalThis & { geminiPool?: Pool };
const db = () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL belum diatur.');
  return (g.geminiPool ??= new Pool({ connectionString: process.env.DATABASE_URL }));
};
let bookingAvailabilitySchema: Promise<void> | undefined;
const ensureBookingAvailabilitySchema = () => {
  bookingAvailabilitySchema ??= db()
    .query(`ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS payment_deadline TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS event_start_time TIME NOT NULL DEFAULT '08:00',
      ADD COLUMN IF NOT EXISTS event_end_time TIME NOT NULL DEFAULT '17:00'`)
    .then(() => undefined)
    .catch((error) => {
      bookingAvailabilitySchema = undefined;
      throw error;
    });
  return bookingAvailabilitySchema;
};
let fcmTokenSchema: Promise<void> | undefined;
const ensureFcmTokenSchema = () => {
  fcmTokenSchema ??= (async () => {
    await db().query(`CREATE TABLE IF NOT EXISTS user_fcm_tokens (
    token TEXT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform VARCHAR(20) NOT NULL DEFAULT 'android',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await db().query('CREATE INDEX IF NOT EXISTS idx_user_fcm_tokens_user ON user_fcm_tokens(user_id)');
  })().catch((error) => {
    fcmTokenSchema = undefined;
    throw error;
  });
  return fcmTokenSchema;
};
let reviewSchema: Promise<void> | undefined;
const ensureReviewSchema = () => {
  reviewSchema ??= (async () => {
    await db().query(`CREATE TABLE IF NOT EXISTS reviews (
      id VARCHAR(50) PRIMARY KEY,
      booking_id VARCHAR(50) REFERENCES bookings(id) ON DELETE CASCADE,
      product_id VARCHAR(50) REFERENCES products(id) ON DELETE CASCADE,
      user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
      rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT,
      admin_response TEXT,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`);
    await db().query(`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS admin_response TEXT`);
    await db().query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_booking_unique ON reviews(booking_id)`);
  })().catch((error) => {
    reviewSchema = undefined;
    throw error;
  });
  return reviewSchema;
};
let authSessionPolicy: Promise<void> | undefined;
const ensureAuthSessionPolicy = () => {
  authSessionPolicy ??= db().query(`UPDATE auth_sessions
    SET expires_at=created_at+INTERVAL '7 days'
    WHERE expires_at>created_at+INTERVAL '7 days'
      AND created_at+INTERVAL '7 days'<=NOW()`).then(() => undefined).catch((error) => {
    authSessionPolicy = undefined;
    throw error;
  });
  return authSessionPolicy;
};
const token = () => randomBytes(32).toString('base64url');
const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
function passwordHash(password: string, salt: string) {
  const hmac = (data: Uint8Array) => Uint8Array.from(createHmac('sha256', password).update(data as any).digest());
  const first = new Uint8Array(Buffer.byteLength(salt) + 4);
  first.set(Buffer.from(salt), 0);
  first.set([0, 0, 0, 1], Buffer.byteLength(salt));
  let block = hmac(first);
  const derived = Uint8Array.from(block);
  for (let round = 1; round < 60000; round++) {
    block = hmac(block);
    for (let i = 0; i < derived.length; i++) derived[i] ^= block[i];
  }
  return Buffer.from(derived).toString('base64url');
}
const id = (prefix: string) => `${prefix}-${token().slice(0, 20)}`;
const json = (res: VercelResponse, status: number, body: unknown) => res.status(status).json(body);
const ok = (res: VercelResponse, data: unknown, status = 200, message?: string) =>
  json(res, status, { success: true, ...(message ? { message } : {}), data });
const fail = (res: VercelResponse, status: number, message: string) =>
  json(res, status, { success: false, message, data: null });
const body = (req: VercelRequest) => (req.body && typeof req.body === 'object' ? req.body as Record<string, any> : {});
const val = (obj: Record<string, any>, key: string, fallback = '') => String(obj[key] ?? fallback).trim();
const date = (v: unknown) => { const d = new Date(String(v ?? '')); if (Number.isNaN(d.valueOf())) throw new Error('Format tanggal tidak valid.'); return d; };
const userJson = (u: any) => ({ id: u.id, name: u.name, username: u.username, email: u.email, phone: u.phone, role: u.role, avatar: u.avatar_url ?? u.avatar });
const productFields = `id,sku,category_id,category_name,name,description,price,dimension,stock,stock_available,image_urls,is_available,is_active,is_featured,availability_status`;
const productJson = (p: any) => ({ ...p, price: Number(p.price), image_urls: p.image_urls ?? [] });
const bookingJson = (b: any) => ({ id: b.id, bookingCode: b.booking_code, customerId: b.user_id, user_id: b.user_id, productId: b.product_id, productName: b.product_name, productImageUrl: b.product_image_url, startDate: b.start_date, endDate: b.end_date, eventStartTime: b.event_start_time ?? '08:00', eventEndTime: b.event_end_time ?? '17:00', customerName: b.customer_name, customerPhone: b.customer_phone, customerEmail: b.customer_email, customerUsername: b.customer_username, eventAddress: b.event_address, eventMessage: b.event_message, notes: b.notes, withDelivery: b.with_delivery, withInstallation: b.with_installation, subtotal: Number(b.subtotal ?? b.total_amount), deliveryFee: Number(b.delivery_fee ?? 0), installationFee: Number(b.installation_fee ?? 0), total: Number(b.total_amount), totalAmount: Number(b.total_amount), bookingStatus: b.booking_status, status: b.booking_status, paymentDeadline: b.payment_deadline, returnedAt: b.returned_at, createdAt: b.created_at });
const bookingSelect = `SELECT b.*,u.username AS customer_username,u.email AS customer_email,p.image_urls[1] AS product_image_url FROM bookings b JOIN users u ON u.id=b.user_id LEFT JOIN products p ON p.id=b.product_id`;
const paymentSelect = `SELECT p.*,b.booking_code,b.total_amount,b.payment_deadline,b.customer_name,b.product_name,u.email AS customer_email FROM payments p JOIN bookings b ON b.id=p.booking_id JOIN users u ON u.id=p.user_id`;
const paymentJson = (p: any) => ({ id: p.id, bookingId: p.booking_id, bookingCode: p.booking_code, amount: Number(p.amount), status: p.status === 'pending' ? 'waiting_verification' : p.status, proofImageUrl: p.proof_url, paidAt: p.created_at, verifiedAt: p.verified_at, rejectionReason: p.rejection_reason, deadline: p.payment_deadline, paymentMethod: p.payment_method, customerEmail: p.customer_email, customerName: p.customer_name, productName: p.product_name });
async function auth(req: VercelRequest) {
  const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '';
  if (!bearer) return null;
  const { rows } = await db().query(`SELECT u.id,u.name,u.username,u.email,u.phone,u.role,u.avatar_url FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>NOW()`, [hashToken(bearer)]);
  return rows[0] ? { ...userJson(rows[0]), _token: bearer } : null;
}
async function admin(req: VercelRequest, res: VercelResponse) {
  const u = await auth(req);
  if (!u) { fail(res, 401, 'Sesi masuk tidak valid. Silakan masuk kembali.'); return null; }
  if (u.role !== 'admin' || u.email !== 'geminiflo@admin.com') { fail(res, 403, 'Akses khusus admin.'); return null; }
  return u;
}
async function createSession(res: VercelResponse, u: any, status = 200) {
  const session = token();
  await db().query(`INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '7 days')`, [hashToken(session), u.id]);
  return ok(res, { user: userJson(u), token: session }, status, 'Berhasil masuk.');
}
async function notify(userId: string, title: string, message: string, type: string, bookingId?: string, bookingCode?: string) {
  await db().query(`INSERT INTO notifications(id,user_id,title,message,type,booking_id,booking_code) VALUES($1,$2,$3,$4,$5,$6,$7)`, [id('NTF'), userId, title, message, type, bookingId ?? null, bookingCode ?? null]);
  await sendPushNotification(db(), userId, title, message, bookingId, bookingCode);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = req.headers.origin;
  const allowedOrigins = new Set([
    'https://geminiflo-web.vercel.app',
    'https://geminiflo-web-herewithsans-project.vercel.app',
    'http://localhost:7357',
    'http://127.0.0.1:7357',
  ]);
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const rewrittenPath = req.query.__path;
  const pathText = Array.isArray(rewrittenPath)
    ? rewrittenPath.join('/')
    : typeof rewrittenPath === 'string'
      ? rewrittenPath
      : (req.url ?? '').split('?')[0].replace(/^\/api\/?/, '');
  const path = pathText.split('/').filter(Boolean).map(decodeURIComponent);
  const [root, a, b, c] = path;
  const method = req.method ?? 'GET';
  try {
    const sql = db();
    await ensureBookingAvailabilitySchema();
    await ensureFcmTokenSchema();
    await ensureAuthSessionPolicy();
    await expirePendingBookings(sql);
    if (root === 'health') return json(res, 200, { status: 'ok' });
    if (root === 'google-login') return await firebaseLogin(req, res, sql);
    if (root === 'products' && b === 'availability-calendar' && method === 'GET') return await productAvailabilityCalendar(req, res, sql, a ?? '');
    if (root === 'products' && b === 'availability' && method === 'GET') return await productAvailability(req, res, sql, a ?? '');
    if (root === 'products' && b === 'reviews' && method === 'GET') { await ensureReviewSchema(); return await listReviews(req, res, sql, a); }
    if (root === 'products' && method === 'GET' && !b) return await catalogProducts(req, res, sql, false, a);
    if (root === 'admin' && a === 'products' && method === 'GET') { const au = await admin(req, res); if (!au) return; return await catalogProducts(req, res, sql, true, b); }
    if (root === 'admin' && a === 'reviews' && method === 'GET') { const au = await admin(req, res); if (!au) return; await ensureReviewSchema(); return await listReviews(req, res, sql); }
    if (root === 'admin' && a === 'reviews' && b && method === 'DELETE') { const au = await admin(req, res); if (!au) return; await ensureReviewSchema(); const deleted = await deleteReview(sql, b); return deleted ? ok(res, null, 200, 'Ulasan dihapus dan rating produk diperbarui.') : fail(res, 404, 'Ulasan tidak ditemukan.'); }
    if (root === 'admin' && a === 'bookings' && b && c === 'return' && method === 'POST') { const au = await admin(req, res); if (!au) return; return await markBookingReturned(res, sql, b); }
    if (root === 'admin' && a === 'bookings' && b && c === 'status' && method === 'PUT') { const au = await admin(req, res); if (!au) return; const status = val(body(req), 'status'); if (!['pending_payment','confirmed','processing','ready','completed','cancelled','expired'].includes(status)) return fail(res, 400, 'Status booking tidak valid.'); const changed = await changeBookingStatus(sql, b, status); return changed ? ok(res, { booking: bookingJson((await sql.query(`${bookingSelect} WHERE b.id=$1`, [b])).rows[0]) }) : fail(res, 404, 'Booking tidak ditemukan.'); }
    if (root === 'bookings' && b === 'review' && (method === 'POST' || method === 'GET')) { const u = await auth(req); if (!u) return fail(res, 401, 'Sesi masuk tidak valid.'); await ensureReviewSchema(); return await bookingReview(req, res, sql, a ?? '', u); }
    if (root === 'bookings' && a && b === 'complete' && method === 'POST') {
      const u = await auth(req);
      if (!u) return fail(res, 401, 'Sesi masuk tidak valid.');
      if (u.role !== 'user') return fail(res, 403, 'Hanya pembooking yang dapat menyelesaikan booking.');
      const { rows } = await sql.query(`UPDATE bookings SET booking_status='completed',returned_at=NOW() WHERE id=$1 AND user_id=$2 AND booking_status IN ('confirmed','processing','ready') AND returned_at IS NULL RETURNING id,booking_code,user_id`, [a, u.id]);
      if (!rows[0]) return fail(res, 409, 'Booking belum dapat diselesaikan atau sudah pernah selesai.');
      const booking = rows[0];
      const adminUser = (await sql.query(`SELECT id FROM users WHERE role='admin' AND LOWER(email)='geminiflo@admin.com' LIMIT 1`)).rows[0];
      if (adminUser) await notify(adminUser.id, 'Pembooking Menyelesaikan Booking', `Pelanggan menyatakan booking ${booking.booking_code} selesai. Papan bunga ditandai tersedia kembali.`, 'orderStatusChanged', booking.id, booking.booking_code);
      await notify(booking.user_id, 'Booking Selesai', `Booking ${booking.booking_code} berhasil diselesaikan. Terima kasih telah menggunakan Geminiflo.`, 'orderStatusChanged', booking.id, booking.booking_code);
      return ok(res, null, 200, 'Booking selesai dan ketersediaan produk diperbarui.');
    }
    if (root === 'bookings' && method === 'POST' && !a) { const u = await auth(req); if (!u) return fail(res, 401, 'Sesi masuk tidak valid.'); return await createBooking(req, res, sql, u); }
    if (root === 'register' && method === 'POST') {
      const d = body(req), name = val(d, 'name'), username = val(d, 'username').toLowerCase(), email = val(d, 'email').toLowerCase(), phone = val(d, 'phone'), password = val(d, 'password');
      if (!name || !phone || !/^[a-z0-9][a-z0-9._]{2,29}$/.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6 || password !== val(d, 'password_confirmation')) return fail(res, 400, 'Data registrasi tidak valid.');
      if (email === 'geminiflo@admin.com') return fail(res, 409, 'Email admin hanya digunakan untuk akun admin.');
      const verificationToken = val(d, 'firebase_id_token');
      if (!verificationToken) return fail(res, 401, 'Verifikasi email wajib diselesaikan sebelum membuat akun.');
      let claims;
      try {
        claims = await verifiedRegistrationClaims(verificationToken, email);
      } catch (error) {
        if (error instanceof FirebaseTokenError) return fail(res, 401, error.message);
        throw error;
      }
      const matches = await sql.query(`SELECT id,name,username,email,phone,role,avatar_url FROM users WHERE LOWER(email)=$1 OR LOWER(username)=$2 LIMIT 2`, [email, username]);
      const emailMatch = matches.rows.find((user: any) => user.email.toLowerCase() === email);
      const usernameMatch = matches.rows.find((user: any) => user.username.toLowerCase() === username && user.id !== emailMatch?.id);
      if (usernameMatch) return fail(res, 409, 'Username sudah digunakan. Pilih username lain.');
      if (emailMatch?.role === 'admin') return fail(res, 409, 'Email admin hanya digunakan untuk akun admin.');
      const salt = token();
      const hashedPassword = passwordHash(password, salt);
      if (emailMatch) {
        const { rows } = await sql.query(`UPDATE users SET name=$1,username=$2,phone=$3,avatar_url=COALESCE($4,avatar_url),password_salt=$5,password_hash=$6 WHERE id=$7 AND role='user' RETURNING id,name,username,email,phone,role,avatar_url`, [name,username,phone,d.avatar ?? null,salt,hashedPassword,emailMatch.id]);
        if (!rows[0]) return fail(res, 409, 'Akun ini tidak dapat diperbarui melalui pendaftaran pelanggan.');
        return createSession(res, rows[0]);
      }
      const { rows } = await sql.query(`INSERT INTO users(id,name,username,email,phone,role,avatar_url,password_salt,password_hash) VALUES($1,$2,$3,$4,$5,'user',$6,$7,$8) RETURNING id,name,username,email,phone,role,avatar_url`, [id('USR'),name,username,email,phone,d.avatar ?? null,salt,hashedPassword]);
      return createSession(res, rows[0], 201);
    }
    if (root === 'login' && method === 'POST') {
      const d=body(req), identifier=val(d,'email').toLowerCase(), password=val(d,'password');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier) || !password) return fail(res,400,'Masukkan email dan kata sandi yang valid.');
      const {rows}=await sql.query(`SELECT id,name,username,email,phone,role,avatar_url,password_salt,password_hash FROM users WHERE LOWER(email)=$1 LIMIT 1`,[identifier]);
      const u=rows[0],actual=Buffer.from(passwordHash(password,u?.password_salt??'')),expected=Buffer.from(u?.password_hash??''); if (!u || !u.password_salt || actual.length!==expected.length || !timingSafeEqual(actual as any,expected as any)) return fail(res,401,'Email atau kata sandi salah.');
      if (u.role === 'admin' && u.email.toLowerCase() !== 'geminiflo@admin.com') return fail(res,403,'Akun admin hanya dapat masuk menggunakan email admin resmi.');
      return createSession(res,u);
    }
    if (root === 'logout' && method === 'POST') { const u=await auth(req); if (u) await sql.query(`DELETE FROM auth_sessions WHERE token_hash=$1`,[hashToken(u._token)]); return ok(res,null); }
    if (root === 'forgot-password' && method === 'POST') {
      const email=val(body(req),'email').toLowerCase();
      if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) return fail(res,503,'Layanan email belum dikonfigurasi.');
      const {rows}=await sql.query(`SELECT id,email FROM users WHERE LOWER(email)=$1`,[email]);
      if(rows[0]) { const raw=token(); await sql.query(`INSERT INTO password_reset_tokens(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '30 minutes')`,[hashToken(raw),rows[0].id]); const link=`${process.env.APP_RESET_URL ?? 'geminiflo://reset-password'}?email=${encodeURIComponent(email)}&token=${encodeURIComponent(raw)}`; const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MAIL_FROM,to:[email],subject:'Reset kata sandi GEMINIFLO',html:`<p>Gunakan tautan berikut untuk mengatur ulang kata sandi (berlaku 30 menit):</p><p><a href="${link}">Atur ulang kata sandi</a></p>`})}); if(!sent.ok) throw new Error('Email reset tidak dapat dikirim.'); }
      return ok(res,{message:'Jika email terdaftar, tautan reset telah dikirim.'});
    }
    if (root === 'reset-password' && method === 'POST') { const d=body(req),email=val(d,'email').toLowerCase(),password=val(d,'password'),raw=val(d,'token'); if(password.length<8||password!==val(d,'password_confirmation')) return fail(res,400,'Kata sandi minimal 8 karakter dan konfirmasi harus sama.'); const {rows}=await sql.query(`SELECT t.user_id FROM password_reset_tokens t JOIN users u ON u.id=t.user_id WHERE LOWER(u.email)=$1 AND t.token_hash=$2 AND t.expires_at>NOW()`,[email,hashToken(raw)]); if(!rows[0]) return fail(res,400,'Tautan reset tidak valid atau kedaluwarsa.'); const salt=token(); await sql.query(`UPDATE users SET password_salt=$1,password_hash=$2 WHERE id=$3`,[salt,passwordHash(password,salt),rows[0].user_id]); await sql.query(`DELETE FROM password_reset_tokens WHERE user_id=$1`,[rows[0].user_id]); await sql.query(`DELETE FROM auth_sessions WHERE user_id=$1`,[rows[0].user_id]); return ok(res,null); }

    if (root === 'categories' && method === 'GET') { const {rows}=await sql.query(`SELECT c.id,c.name,c.icon,COUNT(p.id)::int AS product_count FROM categories c LEFT JOIN products p ON p.category_id=c.id AND p.is_active GROUP BY c.id ORDER BY c.id`); return json(res,200,{categories:rows}); }
    if (root === 'products' || (root==='admin' && a==='products')) {
      const isAdminPath=root==='admin'; if(method!=='GET' || isAdminPath){ if(!await admin(req,res)) return; }
      const productId=isAdminPath?a==='products'?b:undefined:a;
      if(method==='GET' && !productId) {const args:any[]=[];let where='is_active=true AND is_available=true'; if(req.query.category_id){args.push(req.query.category_id);where+=` AND category_id=$${args.length}`;} if(req.query.search){args.push(`%${req.query.search}%`);where+=` AND (name ILIKE $${args.length} OR sku ILIKE $${args.length} OR category_name ILIKE $${args.length})`;} const order=req.query.sort_by==='price_asc'?'price ASC':req.query.sort_by==='price_desc'?'price DESC':'created_at DESC,id ASC';const {rows}=await sql.query(`SELECT ${productFields} FROM products WHERE ${where} ORDER BY ${order}`,args); return json(res,200,{products:rows.map(productJson)}); }
      if(method==='GET' && productId){const {rows}=await sql.query(`SELECT ${productFields} FROM products WHERE id=$1 AND is_active=true`,[productId]);return rows[0]?json(res,200,{product:productJson(rows[0])}):fail(res,404,'Produk tidak ditemukan.');}
      if(method==='POST'||method==='PUT'){const d=body(req);const pid=method==='PUT'?productId:val(d,'id',id('PRD'));const vals=[pid,val(d,'sku'),val(d,'category_id'),val(d,'category_name'),val(d,'name'),val(d,'description'),Number(d.price),val(d,'dimension','Sesuai model foto'),Number(d.stock??1),Number(d.stock_available??1),d.image_urls??[],d.is_active!==false,d.is_featured===true,val(d,'availability_status','available')]; if(!vals[4]||!vals[1]||!Number.isFinite(vals[6])||vals[6]<=0)return fail(res,400,'Data produk tidak valid.');const query=method==='POST'?`INSERT INTO products(id,sku,category_id,category_name,name,description,price,dimension,stock,stock_available,image_urls,is_available,is_active,is_featured,availability_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14) RETURNING ${productFields}`:`UPDATE products SET sku=$2,category_id=$3,category_name=$4,name=$5,description=$6,price=$7,dimension=$8,stock=$9,stock_available=$10,image_urls=$11,is_available=$12,is_active=$12,is_featured=$13,availability_status=$14 WHERE id=$1 RETURNING ${productFields}`;const {rows}=await sql.query(query,vals);return rows[0]?json(res,method==='POST'?201:200,{product:productJson(rows[0])}):fail(res,404,'Produk tidak ditemukan.');}
      if(method==='DELETE'&&productId){const x=await sql.query(`DELETE FROM products WHERE id=$1`,[productId]);return x.rowCount?json(res,200,{deleted:true}):fail(res,404,'Produk tidak ditemukan.');}
      return fail(res,405,'Metode produk tidak didukung.');
    }

    const u=await auth(req);
    if (root === 'bookings' && a && method === 'DELETE') {
      if (!u) return fail(res, 401, 'Sesi masuk tidak valid.');
      const deleted = await deleteBookingAndHistory(sql, a, u);
      return deleted ? ok(res, null) : fail(res, 404, 'Booking tidak ditemukan.');
    }
    if (root==='account' && method==='DELETE') {
      if (!u) return fail(res,401,'Sesi masuk tidak valid. Silakan masuk kembali.');
      if (u.role !== 'user') return fail(res,403,'Penghapusan mandiri hanya tersedia untuk akun pelanggan.');
      if (val(body(req),'confirmation') !== 'DELETE_MY_ACCOUNT') return fail(res,400,'Konfirmasi penghapusan akun tidak valid.');
      const client = await sql.connect();
      try {
        await client.query('BEGIN');
        const removedReviews = await client.query(`DELETE FROM reviews WHERE user_id=$1 OR booking_id IN (SELECT id FROM bookings WHERE user_id=$1) RETURNING product_id`,[u.id]);
        const affectedProducts = [...new Set(removedReviews.rows.map((review: any) => review.product_id).filter(Boolean))];
        for (const productId of affectedProducts) {
          await client.query(`UPDATE products SET rating=COALESCE((SELECT AVG(rating)::numeric(3,2) FROM reviews WHERE product_id=$1),5),review_count=(SELECT COUNT(*)::int FROM reviews WHERE product_id=$1) WHERE id=$1`,[productId]);
        }
        await client.query(`DELETE FROM payments WHERE user_id=$1 OR booking_id IN (SELECT id FROM bookings WHERE user_id=$1)`,[u.id]);
        await client.query(`DELETE FROM notifications WHERE user_id=$1`,[u.id]);
        await client.query(`DELETE FROM favorites WHERE user_id=$1`,[u.id]);
        await client.query(`DELETE FROM addresses WHERE user_id=$1`,[u.id]);
        await client.query(`DELETE FROM password_reset_tokens WHERE user_id=$1`,[u.id]);
        await client.query(`DELETE FROM bookings WHERE user_id=$1`,[u.id]);
        await client.query(`DELETE FROM auth_sessions WHERE user_id=$1`,[u.id]);
        await client.query(`DELETE FROM users WHERE id=$1 AND role='user'`,[u.id]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      return ok(res,null,200,'Akun dan seluruh data Geminiflo berhasil dihapus.');
    }
    if (root==='profile') { if(!u)return fail(res,401,'Sesi masuk tidak valid.'); if(a==='change-password'&&method==='POST'){const d=body(req),cur=val(d,'current_password'),next=val(d,'password');const {rows}=await sql.query(`SELECT password_salt,password_hash FROM users WHERE id=$1`,[u.id]);if(next.length<8||next!==val(d,'password_confirmation'))return fail(res,400,'Kata sandi baru minimal 8 karakter dan konfirmasinya harus sama.');const actual=Buffer.from(passwordHash(cur,rows[0].password_salt)),expected=Buffer.from(rows[0].password_hash);if(actual.length!==expected.length||!timingSafeEqual(actual as any,expected as any))return fail(res,401,'Kata sandi lama tidak sesuai.');const salt=token();await sql.query(`UPDATE users SET password_salt=$1,password_hash=$2 WHERE id=$3`,[salt,passwordHash(next,salt),u.id]);await sql.query(`DELETE FROM auth_sessions WHERE user_id=$1 AND token_hash<>$2`,[u.id,hashToken(u._token)]);return ok(res,null);} if(method==='GET')return ok(res,userJson(u));if(method==='PUT'){const d=body(req);const {rows}=await sql.query(`UPDATE users SET name=$1,phone=$2,avatar_url=COALESCE($3,avatar_url) WHERE id=$4 RETURNING id,name,username,email,phone,role,avatar_url`,[d.name??u.name,d.phone??u.phone,d.avatar??null,u.id]);return ok(res,userJson(rows[0]),200,'Profil diperbarui.');}return fail(res,405,'Metode profil tidak didukung.'); }

    if (root==='addresses') { if(!u)return fail(res,401,'Sesi masuk tidak valid.'); if(method==='GET'&&!a){const {rows}=await sql.query(`SELECT * FROM addresses WHERE user_id=$1 ORDER BY is_primary DESC,created_at DESC`,[u.id]);return ok(res,{addresses:rows.map(addressJson)});}if(method==='PUT'&&b==='primary'&&a){const {rows}=await sql.query(`UPDATE addresses SET is_primary=(id=$1) WHERE user_id=$2 RETURNING id,is_primary`,[a,u.id]);return rows.length?ok(res,null):fail(res,404,'Alamat tidak ditemukan.');} if(method==='POST'||method==='PUT'){const d=body(req),aid=a??val(d,'id',id('ADR'));const values=[aid,u.id,val(d,'label','Rumah'),val(d,'recipient_name',u.name),val(d,'phone',u.phone),val(d,'address_line'),val(d,'city'),val(d,'postal_code')||null,d.is_primary===true];if(!values[4]||!values[5])return fail(res,400,'Telepon dan alamat wajib diisi.');if(values[8])await sql.query(`UPDATE addresses SET is_primary=false WHERE user_id=$1`,[u.id]);const q=method==='POST'?`INSERT INTO addresses(id,user_id,label,recipient_name,phone,address_line,city,postal_code,is_primary) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`:`UPDATE addresses SET label=$3,recipient_name=$4,phone=$5,address_line=$6,city=$7,postal_code=$8,is_primary=$9 WHERE id=$1 AND user_id=$2 RETURNING *`;const {rows}=await sql.query(q,values);return rows[0]?ok(res,addressJson(rows[0]),method==='POST'?201:200):fail(res,404,'Alamat tidak ditemukan.');} if(method==='DELETE'&&a){const x=await sql.query(`DELETE FROM addresses WHERE id=$1 AND user_id=$2`,[a,u.id]);return x.rowCount?ok(res,null):fail(res,404,'Alamat tidak ditemukan.');}return fail(res,405,'Metode alamat tidak didukung.'); }

    if (root==='favorites') {if(!u)return fail(res,401,'Sesi masuk tidak valid.');if(method==='GET'&&!a){const {rows}=await sql.query(`SELECT ${productFields} FROM products p JOIN favorites f ON f.product_id=p.id WHERE f.user_id=$1 ORDER BY f.created_at DESC`,[u.id]);return json(res,200,{products:rows.map(productJson)});}if(method==='POST'&&a){const x=await sql.query(`DELETE FROM favorites WHERE user_id=$1 AND product_id=$2`,[u.id,a]);if(!x.rowCount)await sql.query(`INSERT INTO favorites(user_id,product_id) VALUES($1,$2) ON CONFLICT DO NOTHING`,[u.id,a]);return ok(res,{is_favorite:!x.rowCount});}return fail(res,405,'Metode favorit tidak didukung.');}

    if (root==='devices'&&a==='fcm-token') {if(!u)return fail(res,401,'Sesi masuk tidak valid.');if(method==='POST'){const tokenValue=val(body(req),'token');if(tokenValue.length<80||tokenValue.length>4096)return fail(res,400,'Token perangkat tidak valid.');await sql.query(`INSERT INTO user_fcm_tokens(token,user_id,platform,updated_at) VALUES($1,$2,$3,NOW()) ON CONFLICT(token) DO UPDATE SET user_id=EXCLUDED.user_id,platform=EXCLUDED.platform,updated_at=NOW()`,[tokenValue,u.id,val(body(req),'platform','android')]);return ok(res,null,200,'Perangkat terdaftar untuk notifikasi.');}if(method==='DELETE'){const tokenValue=val(body(req),'token');await sql.query(`DELETE FROM user_fcm_tokens WHERE token=$1 AND user_id=$2`,[tokenValue,u.id]);return ok(res,null);}return fail(res,405,'Metode perangkat tidak didukung.');}
    if (root==='devices'&&a==='fcm-token') {if(!u)return fail(res,401,'Sesi masuk tidak valid.');if(method==='POST'){const tokenValue=val(body(req),'token');if(tokenValue.length<80||tokenValue.length>4096)return fail(res,400,'Token perangkat tidak valid.');await sql.query(`INSERT INTO user_fcm_tokens(token,user_id,platform,updated_at) VALUES($1,$2,$3,NOW()) ON CONFLICT(token) DO UPDATE SET user_id=EXCLUDED.user_id,platform=EXCLUDED.platform,updated_at=NOW()`,[tokenValue,u.id,val(body(req),'platform','android')]);return ok(res,null,200,'Perangkat terdaftar untuk notifikasi.');}if(method==='DELETE'){const tokenValue=val(body(req),'token');await sql.query(`DELETE FROM user_fcm_tokens WHERE token=$1 AND user_id=$2`,[tokenValue,u.id]);return ok(res,null);}return fail(res,405,'Metode perangkat tidak didukung.');}
    if (root==='notifications') {if(!u)return fail(res,401,'Sesi masuk tidak valid.');if(method==='GET'&&!a){const {rows}=await sql.query(`SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC`,[u.id]);return ok(res,{notifications:rows.map(notificationJson)});}if(method==='POST'&&!a){const d=body(req);const {rows}=await sql.query(`INSERT INTO notifications(id,user_id,title,message,type,booking_id,booking_code) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[id('NTF'),u.id,val(d,'title'),val(d,'message'),val(d,'type'),d.booking_id??null,d.booking_code??null]);await sendPushNotification(sql,u.id,val(d,'title'),val(d,'message'),d.booking_id,d.booking_code);return ok(res,{id:rows[0].id},201);}if(a==='read-all'&&method==='PUT'){await sql.query(`UPDATE notifications SET is_read=true WHERE user_id=$1`,[u.id]);return ok(res,null);}if(a==='clear'&&method==='DELETE'){await sql.query(`DELETE FROM notifications WHERE user_id=$1`,[u.id]);return ok(res,null);}if(method==='PUT'&&a){await sql.query(`UPDATE notifications SET is_read=true WHERE id=$1 AND user_id=$2`,[a,u.id]);return ok(res,null);}return fail(res,405,'Metode notifikasi tidak didukung.');}

    if (root==='bookings'&&b==='cancel'&&method==='POST') {if(!u)return fail(res,401,'Sesi masuk tidak valid.');const x=await sql.query(`UPDATE bookings SET booking_status='cancelled' WHERE id=$1 AND user_id=$2 AND booking_status IN ('pending_payment','pending') RETURNING id,booking_code`,[a,u.id]);if(!x.rows[0])return fail(res,409,'Booking tidak dapat dibatalkan.');await notify(u.id,'Booking dibatalkan',`Booking ${x.rows[0].booking_code} telah dibatalkan.`,'orderCancelled',x.rows[0].id,x.rows[0].booking_code);return ok(res,null);}
    if (root==='bookings') {if(!u)return fail(res,401,'Sesi masuk tidak valid.');if(method==='POST'&&!a)return await createBooking(req,res,sql,u);if(b==='payment'&&(method==='GET'||method==='POST'))return await bookingPayment(res,sql,a,u,method,body(req));if(b==='cancel'&&method==='POST'){const x=await sql.query(`UPDATE bookings SET booking_status='cancelled' WHERE id=$1 AND user_id=$2 AND booking_status IN ('pending_payment','pending') RETURNING id`,[a,u.id]);return x.rowCount?ok(res,null):fail(res,409,'Booking tidak dapat dibatalkan.');}if(method==='GET'&&!a){const {rows}=await sql.query(`${bookingSelect} ${u.role==='admin'?'':'WHERE b.user_id=$1'} ORDER BY b.created_at DESC`,u.role==='admin'?[]:[u.id]);return ok(res,{bookings:rows.map(bookingJson)});}if(a&&method==='GET'){const {rows}=await sql.query(`${bookingSelect} WHERE b.id=$1 ${u.role==='admin'?'':'AND b.user_id=$2'}`,[a,...(u.role==='admin'?[]:[u.id])]);return rows[0]?ok(res,{booking:bookingJson(rows[0])}):fail(res,404,'Booking tidak ditemukan.');}if(a&&method==='PUT'){const {rows}=await sql.query(`SELECT * FROM bookings WHERE id=$1 AND ($2='admin' OR user_id=$3)`,[a,u.role,u.id]);if(!rows[0])return fail(res,404,'Booking tidak ditemukan.');if(u.role!=='admin'&&rows[0].booking_status!=='pending_payment')return fail(res,409,'Booking yang sudah diproses tidak dapat diubah.');const d=body(req),old=rows[0],pid=d.product_id??old.product_id,product=(await sql.query(`SELECT name,price FROM products WHERE id=$1 AND is_active`,[pid])).rows[0];const eventStartTime=String(d.event_start_time??old.event_start_time??'08:00').trim(),eventEndTime=String(d.event_end_time??old.event_end_time??'17:00').trim();if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(eventStartTime)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(eventEndTime)||eventEndTime<=eventStartTime)return fail(res,400,'Jam acara tidak valid.');if(!product)return fail(res,404,'Produk tidak ditemukan.');const start=date(d.start_date??old.start_date),end=date(d.end_date??old.end_date);if(end<=start)return fail(res,400,'Tanggal selesai harus setelah tanggal mulai.');const slot=await sql.query(`SELECT GREATEST(0,LEAST(COALESCE(p.stock,p.stock_available,1),COALESCE(p.stock_available,p.stock,1))-COUNT(b.id)::int) AS available FROM products p LEFT JOIN bookings b ON b.product_id=p.id AND b.returned_at IS NULL AND b.start_date<$3 AND b.end_date>$2 AND b.id<>$4 AND (b.booking_status IN ('confirmed','processing','ready','completed') OR (b.booking_status='pending_payment' AND b.payment_deadline>NOW())) WHERE p.id=$1 AND p.is_active AND p.is_available GROUP BY p.id`,[pid,start,end,a]);if(!slot.rows[0]||Number(slot.rows[0].available)<=0)return fail(res,409,'Papan bunga sudah dipesan pada tanggal tersebut.');const {rows:up}=await sql.query(`UPDATE bookings SET product_id=$2,product_name=$3,start_date=$4,end_date=$5,event_start_time=$6,event_end_time=$7,customer_name=$8,customer_phone=$9,event_address=$10,event_message=$11,notes=$12,with_delivery=$13,with_installation=$14,subtotal=$15,total_amount=$15 WHERE id=$1 RETURNING *`,[a,pid,product.name,start,end,eventStartTime,eventEndTime,d.customer_name??old.customer_name,d.customer_phone??old.customer_phone,d.event_address??old.event_address,d.event_message??old.event_message,d.notes??old.notes,d.with_delivery??old.with_delivery,d.with_installation??old.with_installation,Number(product.price)]);return ok(res,{booking:bookingJson(up[0])});}if(a&&method==='DELETE'){const x=await sql.query(`DELETE FROM bookings WHERE id=$1 AND ($2='admin' OR user_id=$3)`,[a,u.role,u.id]);return x.rowCount?ok(res,null):fail(res,404,'Booking tidak ditemukan.');}return fail(res,405,'Metode booking tidak didukung.');}

    if (root==='payment-methods'&&method==='GET') {const {rows}=await sql.query(`SELECT * FROM payment_methods WHERE is_active=true ORDER BY created_at`);return json(res,200,{methods:rows.map(paymentMethodJson)});}
    if(root==='payments'&&a&&b==='proof'&&method==='POST'){if(!u)return fail(res,401,'Sesi masuk tidak valid.');const proof=val(body(req),'proof');if(!proof.startsWith('data:image/')||proof.length>8*1024*1024)return fail(res,400,'Bukti harus berupa gambar maksimal 6 MB.');const {rows}=await sql.query(`UPDATE payments SET proof_url=$1,status='pending',created_at=NOW() WHERE (id=$2 OR booking_id=$2) AND user_id=$3 AND status IN ('unpaid','pending','rejected') RETURNING booking_id`,[proof,a,u.id]);if(!rows[0])return fail(res,404,'Pembayaran tidak ditemukan atau sudah diverifikasi.');await sql.query(`UPDATE bookings SET booking_status='pending_payment' WHERE id=$1`,[rows[0].booking_id]);const p=(await sql.query(`${paymentSelect} WHERE p.booking_id=$1`,[rows[0].booking_id])).rows[0];return ok(res,{payment:paymentJson(p)});}

    if (root==='admin') {const au=await admin(req,res);if(!au)return;
      if (a === 'bookings' && b && method === 'DELETE') {
        const deleted = await deleteBookingAndHistory(sql, b, au);
        return deleted ? ok(res, null) : fail(res, 404, 'Booking tidak ditemukan.');
      }
      if(a==='bookings'){if(method==='GET'&&!b){const {rows}=await sql.query(`${bookingSelect} ORDER BY b.created_at DESC`);return ok(res,{bookings:rows.map(bookingJson)});}if(b&&c==='status'&&method==='PUT'){const d=body(req),{rows}=await sql.query(`UPDATE bookings SET booking_status=$1 WHERE id=$2 RETURNING *`,[val(d,'status'),b]);return rows[0]?ok(res,{booking:bookingJson(rows[0])}):fail(res,404,'Booking tidak ditemukan.');}if(b&&method==='DELETE'){const x=await sql.query(`DELETE FROM bookings WHERE id=$1`,[b]);return x.rowCount?ok(res,null):fail(res,404,'Booking tidak ditemukan.');}if(b&&method==='PUT'){const d=body(req);const status=val(d,'status',val(d,'booking_status'));const {rows}=await sql.query(`UPDATE bookings SET booking_status=$1 WHERE id=$2 RETURNING *`,[status,b]);if(!rows[0])return fail(res,404,'Booking tidak ditemukan.');return ok(res,{booking:bookingJson(rows[0])});}}
      if(a==='customers'){if(method==='GET'&&!b){const {rows}=await sql.query(`SELECT u.id,u.name,u.email,u.phone,u.created_at,COUNT(DISTINCT b.id)::int AS total_bookings,COALESCE(SUM(b.total_amount) FILTER(WHERE b.booking_status<>'cancelled'),0) AS total_spent FROM users u LEFT JOIN bookings b ON b.user_id=u.id WHERE u.role='user' GROUP BY u.id ORDER BY u.created_at DESC`);return ok(res,{customers:rows.map(x=>({id:x.id,name:x.name,email:x.email,phone:x.phone,totalBookings:x.total_bookings,totalSpent:Number(x.total_spent),joinDate:x.created_at}))});}if(method==='DELETE'&&b){const x=await sql.query(`DELETE FROM users WHERE id=$1 AND role='user'`,[b]);return x.rowCount?ok(res,null):fail(res,404,'Pelanggan tidak ditemukan.');}}
      if(a==='payments'){if(method==='GET'&&!b){const {rows}=await sql.query(`${paymentSelect} WHERE p.proof_url IS NOT NULL ORDER BY p.created_at DESC`);return ok(res,{payments:rows.map(paymentJson)});}if(method==='GET'&&b){const {rows}=await sql.query(`${paymentSelect} WHERE p.id=$1 OR p.booking_id=$1`,[b]);return rows[0]?ok(res,{payment:paymentJson(rows[0])}):fail(res,404,'Transaksi tidak ditemukan.');}if(method==='DELETE'&&b){await sql.query(`DELETE FROM payments WHERE id=$1 OR booking_id=$1`,[b]);return ok(res,null);}if(method==='PUT'&&b===''){return fail(res,405,'Metode pembayaran tidak didukung.');}if(method==='PUT'&&c==='verify'){const d=body(req),approve=d.approve!==false,status=approve?'verified':'rejected';const {rows}=await sql.query(`UPDATE payments SET status=$1,rejection_reason=$2,verified_at=CASE WHEN $3 THEN NOW() ELSE NULL END WHERE id=$4 RETURNING booking_id,user_id`,[status,d.reason??null,approve,b]);if(!rows[0])return fail(res,404,'Transaksi tidak ditemukan.');await sql.query(`UPDATE bookings SET booking_status=$1 WHERE id=$2`,[approve?'confirmed':'pending_payment',rows[0].booking_id]);const booking=(await sql.query(`SELECT booking_code FROM bookings WHERE id=$1`,[rows[0].booking_id])).rows[0];await notify(rows[0].user_id,approve?'Pembayaran Dikonfirmasi':'Pembayaran Ditolak',approve?`Pembayaran booking ${booking.booking_code} telah diverifikasi.`:`Bukti pembayaran booking ${booking.booking_code} ditolak. ${d.reason??''}`,approve?'paymentVerified':'paymentRejected',rows[0].booking_id,booking.booking_code);return ok(res,null);}}
      if(a==='payment-methods'){if(method==='GET'&&!b){const {rows}=await sql.query(`SELECT * FROM payment_methods ORDER BY created_at`);return ok(res,{methods:rows.map(paymentMethodJson)});}if(method==='POST'||method==='PUT'){const d=body(req),mid=b??val(d,'id',id('PMT'));const vals=[mid,val(d,'type'),val(d,'name'),d.account_number??null,d.account_name??null,d.bank_code??null,d.logo_url??null,d.is_active!==false];const q=method==='POST'?`INSERT INTO payment_methods(id,type,name,account_number,account_name,bank_code,logo_url,is_active) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`:`UPDATE payment_methods SET type=$2,name=$3,account_number=$4,account_name=$5,bank_code=$6,logo_url=$7,is_active=$8 WHERE id=$1 RETURNING *`;const {rows}=await sql.query(q,vals);return rows[0]?ok(res,paymentMethodJson(rows[0])):fail(res,404,'Metode pembayaran tidak ditemukan.');}if(method==='DELETE'&&b){await sql.query(`DELETE FROM payment_methods WHERE id=$1`,[b]);return ok(res,null);}}
      if(a==='dashboard'&&method==='GET'){const [{rows:stats},{rows:chart}]=await Promise.all([sql.query(`SELECT COUNT(*)::int bookings,COUNT(*) FILTER(WHERE booking_status='pending_payment')::int pending,COUNT(*) FILTER(WHERE booking_status='confirmed')::int confirmed,COALESCE(SUM(total_amount) FILTER(WHERE booking_status IN ('confirmed','completed')),0) revenue FROM bookings`),sql.query(`SELECT TO_CHAR(date_trunc('month',created_at),'Mon') month,COUNT(*)::int total FROM bookings WHERE created_at>=NOW()-INTERVAL '6 months' GROUP BY 1 ORDER BY MIN(date_trunc('month',created_at))`)]);return ok(res,{...stats[0],revenue:Number(stats[0].revenue),chart});}
      return fail(res,404,'Rute admin tidak ditemukan.');
    }
    return fail(res,404,'Rute tidak ditemukan.');
  } catch (e: any) {
    console.error('API request failed:', e?.message ?? e);
    const detail = e instanceof Error ? e.message : '';
    if (e instanceof FirebaseTokenError) return fail(res, 401, detail);
    if (e?.code === '23505') return fail(res, 409, 'Data tersebut sudah digunakan.');
    if (e?.code === '23503') return fail(res, 400, 'Data terkait tidak ditemukan atau masih digunakan.');
    if (/Format|wajib|tidak valid|minimal|Tanggal|Metode pembayaran tidak tersedia|Produk tidak tersedia|Produk tidak ditemukan|Booking tidak ditemukan|Transaksi tidak ditemukan|Pelanggan tidak ditemukan|Alamat tidak ditemukan/i.test(detail)) {
      return fail(res, 400, detail);
    }
    return fail(res, 500, 'Terjadi kendala saat memproses permintaan. Silakan coba kembali.');
  }
}

async function deleteBookingAndHistory(sql: Pool, bookingId: string, user: any): Promise<boolean> {
  const client = await sql.connect();
  try {
    await client.query('BEGIN');
    const booking = await client.query(
      `SELECT product_id FROM bookings WHERE id=$1 AND ($2='admin' OR user_id=$3) FOR UPDATE`,
      [bookingId, user.role, user.id],
    );
    if (!booking.rows[0]) {
      await client.query('ROLLBACK');
      return false;
    }

    const removedReviews = await client.query(
      `DELETE FROM reviews WHERE booking_id=$1 RETURNING product_id`,
      [bookingId],
    );
    await client.query(`DELETE FROM payments WHERE booking_id=$1`, [bookingId]);
    await client.query(`UPDATE notifications SET booking_id=NULL WHERE booking_id=$1`, [bookingId]);
    await client.query(`DELETE FROM bookings WHERE id=$1`, [bookingId]);

    const productIds = [...new Set(removedReviews.rows
      .map((review: any) => review.product_id)
      .filter(Boolean))];
    for (const productId of productIds) {
      await client.query(
        `UPDATE products SET rating=COALESCE((SELECT AVG(rating)::numeric(3,2) FROM reviews WHERE product_id=$1),5),review_count=(SELECT COUNT(*)::int FROM reviews WHERE product_id=$1) WHERE id=$1`,
        [productId],
      );
    }

    await client.query('COMMIT');
    return true;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* transaction may already be closed */ }
    throw error;
  } finally {
    client.release();
  }
}

function addressJson(a:any){return {id:a.id,label:a.label,recipientName:a.recipient_name,phone:a.phone,addressLine:a.address_line,city:a.city,postalCode:a.postal_code,isPrimary:a.is_primary};}
function notificationJson(n:any){return {id:n.id,title:n.title,message:n.message,type:n.type,bookingId:n.booking_id,bookingCode:n.booking_code,isRead:n.is_read,createdAt:n.created_at};}
function paymentMethodJson(m:any){return {id:m.id,type:m.type,name:m.name,accountNumber:m.account_number,accountName:m.account_name,bankCode:m.bank_code,logoUrl:m.logo_url,isActive:m.is_active};}
async function bookingPayment(res:VercelResponse,sql:Pool,bid:string|undefined,u:any,method:string,d:any){if(!bid)return fail(res,400,'ID booking wajib diisi.');const {rows}=await sql.query(`SELECT * FROM bookings WHERE id=$1 AND ($2='admin' OR user_id=$3)`,[bid,u.role,u.id]);if(!rows[0])return fail(res,404,'Booking tidak ditemukan.');if(method==='GET'){const {rows:p}=await sql.query(`${paymentSelect} WHERE p.booking_id=$1`,[bid]);if(p[0])return ok(res,{payment:paymentJson(p[0])});const b=rows[0];return ok(res,{payment:{id:bid,bookingId:bid,bookingCode:b.booking_code,amount:Number(b.total_amount),status:'unpaid',deadline:b.payment_deadline,proofImageUrl:null}});}const paymentMethod=val(d,'payment_method');const exists=(await sql.query(`SELECT id FROM payment_methods WHERE id=$1 AND is_active`,[paymentMethod])).rows[0];if(!exists)return fail(res,400,'Metode pembayaran tidak tersedia.');await sql.query(`INSERT INTO payments(id,booking_id,user_id,amount,payment_method,status) VALUES($1,$2,$3,$4,$5,'unpaid') ON CONFLICT(booking_id) DO UPDATE SET payment_method=EXCLUDED.payment_method,amount=EXCLUDED.amount,status='unpaid',proof_url=NULL,rejection_reason=NULL WHERE payments.status IN ('rejected','unpaid')`,[id('PAY'),bid,u.id,rows[0].total_amount,paymentMethod]);const p=(await sql.query(`${paymentSelect} WHERE p.booking_id=$1`,[bid])).rows[0];return p?ok(res,{payment:paymentJson(p)}):fail(res,409,'Pembayaran sedang diproses.');}
