import pg from 'pg';
import { CONFIG } from './config.mjs';

const { Pool } = pg;

let pool;

// pg lets fields parsed from a connection string override separate options, so a URL without
// a password would wipe out DB_PASSWORD. Build the config from the URL's parts instead.
export function poolConfig(url, password) {
  const u = new URL(url);
  const isLocal = /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
  return {
    host: u.hostname,
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username),
    password: password ?? (u.password ? decodeURIComponent(u.password) : undefined),
    database: decodeURIComponent(u.pathname.slice(1) || 'postgres'),
    ssl: isLocal ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000, // generous: first query after idle can be slow
    idleTimeoutMillis: 10000,
  };
}

// Reused across invocations in the same function/script process.
function getPool() {
  if (!pool) {
    const url = CONFIG.databaseUrl;
    pool = new Pool({ ...poolConfig(url, CONFIG.dbPassword), max: Number(process.env.PG_POOL_MAX || 3) });
  }
  return pool;
}

export function query(text, params) {
  return getPool().query(text, params);
}

export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function logEvent(subscriberId, type, data = {}) {
  await query('insert into events (subscriber_id, type, data) values ($1, $2, $3)', [
    subscriberId || null,
    type,
    JSON.stringify(data),
  ]);
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
