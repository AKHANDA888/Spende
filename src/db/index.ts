import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const useSsl = process.env['SQL_SSL'] === 'true';
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: Number(process.env['SQL_POOL_MAX']) || 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      statement_timeout: 15_000,
      query_timeout: 15_000,
      ssl: useSsl ? { rejectUnauthorized: true } : false,
    });

    global._postgresPool.on('error', (err) => {
      console.error(
        JSON.stringify({
          severity: 'ERROR',
          component: 'postgres_pool',
          code: (err as { code?: string })?.code ?? 'UNKNOWN',
          message: err.message,
        })
      );
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

export async function checkDbReady(timeoutMs = 2000): Promise<boolean> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const check = pool.query('SELECT 1');
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('DB readiness timeout'));
      }, timeoutMs);
    });
    await Promise.race([check, timeout]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function closeDbPool(): Promise<void> {
  if (global._postgresPool) {
    const p = global._postgresPool;
    global._postgresPool = undefined;
    await p.end();
  }
}
