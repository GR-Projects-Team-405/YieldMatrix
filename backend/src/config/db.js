import 'dotenv/config';
import pg from 'pg';

const connectionUrl = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const loopback = connectionUrl && ['localhost', '127.0.0.1', '[::1]'].includes(connectionUrl.hostname);
const useTls = process.env.NODE_ENV === 'production' || !loopback;
if (connectionUrl) {
  // TLS policy comes from this application, not connection-string overrides.
  for (const option of ['sslmode', 'ssl', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) {
    connectionUrl.searchParams.delete(option);
  }
}
// One shared pool per backend process; no connections are opened until a query is requested.
const pool = new pg.Pool({
  connectionString: connectionUrl?.toString(),
  max: 2,
  ssl: useTls ? { rejectUnauthorized: true } : false,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});
pool.on('error', () => console.error('Unexpected idle database connection error'));
export default pool;
