import { Pool } from 'pg';
import { createHmac, randomBytes } from 'node:crypto';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL belum diatur.');

const dummyEmail = (process.env.DUMMY_USER_EMAIL ?? 'pelanggan@geminiflo.com').trim().toLowerCase();
const dummyUsername = (process.env.DUMMY_USER_USERNAME ?? 'pelanggan.geminiflo').trim().toLowerCase();
const dummyName = (process.env.DUMMY_USER_NAME ?? 'Pelanggan Demo GEMINIFLO').trim();
const dummyPhone = (process.env.DUMMY_USER_PHONE ?? '081234567890').trim();
const dummyPassword = process.env.DUMMY_USER_PASSWORD ?? 'GeminifloUser123!';

if (dummyPassword.length < 8) {
  throw new Error('DUMMY_USER_PASSWORD minimal 8 karakter.');
}

const isSupabaseHost = /pooler\.supabase\.com|\.supabase\.co/i.test(connectionString);
const pool = new Pool({
  connectionString,
  max: 1,
  connectionTimeoutMillis: 5000,
  ssl: { rejectUnauthorized: !isSupabaseHost },
});

const hashPassword = (password, salt) => {
  const hmac = (data) => createHmac('sha256', password).update(data).digest();
  let block = hmac(Buffer.concat([Buffer.from(salt), Buffer.from([0, 0, 0, 1])]));
  const derived = Buffer.from(block);
  for (let round = 1; round < 60000; round++) {
    block = hmac(block);
    for (let i = 0; i < derived.length; i++) derived[i] ^= block[i];
  }
  return derived.toString('base64url');
};

try {
  const salt = randomBytes(32).toString('base64url');
  const passwordHashValue = hashPassword(dummyPassword, salt);
  const existing = (await pool.query(
    `SELECT id FROM users WHERE LOWER(email)=$1 LIMIT 1`,
    [dummyEmail],
  )).rows[0];

  if (existing) {
    await pool.query(
      `UPDATE users SET name=$1, username=$2, phone=$3, role='user', password_salt=$4, password_hash=$5 WHERE id=$6`,
      [dummyName, dummyUsername, dummyPhone, salt, passwordHashValue, existing.id],
    );
    await pool.query(`DELETE FROM auth_sessions WHERE user_id=$1`, [existing.id]);
  } else {
    const id = `USR-${randomBytes(32).toString('base64url').slice(0, 20)}`;
    await pool.query(
      `INSERT INTO users(id,name,username,email,phone,role,password_salt,password_hash) VALUES($1,$2,$3,$4,$5,'user',$6,$7)`,
      [id, dummyName, dummyUsername, dummyEmail, dummyPhone, salt, passwordHashValue],
    );
  }
  console.log(`Akun dummy user siap: ${dummyEmail}`);
} finally {
  await pool.end();
}
