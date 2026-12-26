import { Pool } from 'pg';
import { createHash } from 'node:crypto';

// One-way, non-destructive copy into a schema-initialized, empty Supabase DB.
// Source is only queried. Destination writes are atomic and roll back on error.
const tablePlan = [
  ['categories', ['id']],
  ['users', ['id']],
  ['products', ['id']],
  ['payment_methods', ['id']],
  ['bookings', ['id']],
  ['auth_sessions', ['token_hash']],
  ['password_reset_tokens', ['token_hash']],
  ['favorites', ['user_id', 'product_id']],
  ['payments', ['id']],
  ['notifications', ['id']],
  ['user_fcm_tokens', ['token']],
  ['addresses', ['id']],
  ['reviews', ['id']],
];
const batchSize = 10;
const sourceUrl = process.env.NEON_DATABASE_URL;
const targetUrl = process.env.SUPABASE_DATABASE_URL;

if (!sourceUrl || !targetUrl) {
  console.error('Atur NEON_DATABASE_URL dan SUPABASE_DATABASE_URL di .env.local.');
  process.exit(2);
}

try {
  const source = new URL(sourceUrl);
  const target = new URL(targetUrl);
  if (source.host === target.host && source.pathname === target.pathname) {
    console.error('Sumber dan target harus berupa database yang berbeda.');
    process.exit(2);
  }
} catch {
  console.error('Format URL database tidak valid. Periksa konfigurasi lokal tanpa membagikan nilainya.');
  process.exit(2);
}

const poolOptions = (connectionString) => ({
  connectionString,
  max: 1,
  connectionTimeoutMillis: 8000,
  ssl: { rejectUnauthorized: true },
});
const sourcePool = new Pool(poolOptions(sourceUrl));
const targetPool = new Pool(poolOptions(targetUrl));
const quote = (identifier) => `"${identifier.replaceAll('"', '""')}"`;
const appendRowHash = (hash, row, columns) => {
  const values = columns.map((column) => {
    const value = row[column];
    if (Buffer.isBuffer(value)) return { byteaBase64: value.toString('base64') };
    if (value instanceof Date) return { timestampIso: value.toISOString() };
    return value;
  });
  const encoded = JSON.stringify(values);
  hash.update(`${Buffer.byteLength(encoded)}:${encoded}\n`);
};
let sourceClient;
let targetClient;
let sourceTransaction = false;
let targetTransaction = false;

try {
  sourceClient = await sourcePool.connect();
  targetClient = await targetPool.connect();
  await sourceClient.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  sourceTransaction = true;
  await targetClient.query('BEGIN');
  targetTransaction = true;
  await targetClient.query(`LOCK TABLE ${tablePlan.map(([table]) => `public.${quote(table)}`).join(', ')} IN ACCESS EXCLUSIVE MODE`);

  const manifest = [];
  for (const [table, primaryKey] of tablePlan) {
    const columnsFor = async (client) => client.query(
      `SELECT column_name, ordinal_position, is_nullable, column_default, is_generated
       FROM information_schema.columns
       WHERE table_schema='public' AND table_name=$1
       ORDER BY ordinal_position`,
      [table],
    );
    const [sourceColumnsResult, targetColumnsResult] = await Promise.all([
      columnsFor(sourceClient),
      columnsFor(targetClient),
    ]);
    const sourceColumns = sourceColumnsResult.rows;
    const targetColumns = targetColumnsResult.rows;
    if (!sourceColumns.length || !targetColumns.length) {
      throw Object.assign(new Error('A required application table is missing.'), { code: 'SCHEMA_MISSING' });
    }

    const targetCount = await targetClient.query(`SELECT COUNT(*)::text AS count FROM public.${quote(table)}`);
    if (targetCount.rows[0].count !== '0') {
      throw Object.assign(new Error('Target database is not empty.'), { code: 'TARGET_NOT_EMPTY' });
    }

    const sourceColumnNames = new Set(sourceColumns.map((column) => column.column_name));
    const sharedColumns = targetColumns
      .map((column) => column.column_name)
      .filter((column) => sourceColumnNames.has(column));
    for (const column of targetColumns) {
      if (column.is_nullable === 'NO' && column.column_default === null &&
          column.is_generated === 'NEVER' && !sourceColumnNames.has(column.column_name)) {
        throw Object.assign(new Error('A required target column is missing from source.'), { code: 'COLUMN_MISSING' });
      }
    }
    if (primaryKey.some((column) => !sharedColumns.includes(column))) {
      throw Object.assign(new Error('A primary key column is missing from source.'), { code: 'PRIMARY_KEY_MISSING' });
    }
    const sourceCount = await sourceClient.query(`SELECT COUNT(*)::text AS count FROM public.${quote(table)}`);
    manifest.push({ table, primaryKey, columns: sharedColumns, count: sourceCount.rows[0].count });
  }

  for (const item of manifest) {
    const columnSql = item.columns.map(quote).join(', ');
    const orderSql = item.primaryKey.map(quote).join(', ');
    const sourceHash = createHash('sha256');
    for (let offset = 0; ; offset += batchSize) {
      const { rows } = await sourceClient.query(
        `SELECT ${columnSql} FROM public.${quote(item.table)} ORDER BY ${orderSql} LIMIT $1 OFFSET $2`,
        [batchSize, offset],
      );
      if (!rows.length) break;
      for (const row of rows) appendRowHash(sourceHash, row, item.columns);
      const values = [];
      const tuples = rows.map((row, rowIndex) => {
        const placeholders = item.columns.map((column, columnIndex) => {
          values.push(row[column]);
          return `$${rowIndex * item.columns.length + columnIndex + 1}`;
        });
        return `(${placeholders.join(', ')})`;
      });
      await targetClient.query(
        `INSERT INTO public.${quote(item.table)} (${columnSql}) VALUES ${tuples.join(', ')}`,
        values,
      );
    }
    item.sourceHash = sourceHash.digest('hex');
  }

  const counts = [];
  for (const item of manifest) {
    const targetCount = await targetClient.query(`SELECT COUNT(*)::text AS count FROM public.${quote(item.table)}`);
    if (targetCount.rows[0].count !== item.count) {
      throw Object.assign(new Error('Copied row count does not match source.'), { code: 'ROW_COUNT_MISMATCH' });
    }
    const targetHash = createHash('sha256');
    const columnSql = item.columns.map(quote).join(', ');
    const orderSql = item.primaryKey.map(quote).join(', ');
    for (let offset = 0; ; offset += batchSize) {
      const { rows } = await targetClient.query(
        `SELECT ${columnSql} FROM public.${quote(item.table)} ORDER BY ${orderSql} LIMIT $1 OFFSET $2`,
        [batchSize, offset],
      );
      if (!rows.length) break;
      for (const row of rows) appendRowHash(targetHash, row, item.columns);
    }
    if (targetHash.digest('hex') !== item.sourceHash) {
      throw Object.assign(new Error('Copied table checksum does not match source.'), { code: 'CHECKSUM_MISMATCH' });
    }
    counts.push(`${item.table}=${item.count}`);
  }

  await targetClient.query('COMMIT');
  targetTransaction = false;
  console.log(`Transfer staging selesai; jumlah baris cocok: ${counts.join(', ')}.`);
} catch (error) {
  if (targetTransaction) {
    try { await targetClient.query('ROLLBACK'); } catch { /* preserve original safe failure */ }
  }
  const code = typeof error?.code === 'string' && /^[0-9A-Z_]{1,24}$/.test(error.code)
    ? error.code
    : 'DATABASE_ERROR';
  console.error(`Transfer dibatalkan; sumber tidak diubah dan transaksi target di-rollback (kode ${code}).`);
  process.exitCode = 1;
} finally {
  if (sourceTransaction) {
    try { await sourceClient.query('ROLLBACK'); } catch { /* read-only transaction cleanup */ }
  }
  sourceClient?.release();
  targetClient?.release();
  await Promise.all([sourcePool.end(), targetPool.end()]);
}
