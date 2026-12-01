import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { execFileSync } from 'child_process';

const rootEnvPath = path.resolve('E:/school/.env');
const apiEnvPath = path.resolve('E:/school/apps/api/.env');

function parseEnv(content) {
  const map = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    let v = trimmed.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    map[k] = v;
  }
  return map;
}

const current = fs.existsSync(rootEnvPath) ? parseEnv(fs.readFileSync(rootEnvPath, 'utf8')) : {};

let rotated = false;
if (!current.SUPER_ADMIN_PASSWORD || current.SUPER_ADMIN_PASSWORD.length < 16 || current.SUPER_ADMIN_PASSWORD.includes('CHANGE_ME') || current.SUPER_ADMIN_PASSWORD.includes('#')) {
  current.SUPER_ADMIN_PASSWORD = 'Snx!' + crypto.randomBytes(16).toString('base64url') + '9A';
  rotated = true;
}

if (!current.JWT_ACCESS_SECRET || current.JWT_ACCESS_SECRET.includes('2026') || current.JWT_ACCESS_SECRET.length < 48) {
  current.JWT_ACCESS_SECRET = crypto.randomBytes(48).toString('hex');
}
if (!current.JWT_REFRESH_SECRET || current.JWT_REFRESH_SECRET.includes('2026') || current.JWT_REFRESH_SECRET.length < 48) {
  current.JWT_REFRESH_SECRET = crypto.randomBytes(48).toString('hex');
}
if (!current.FIELD_ENCRYPTION_KEY || current.FIELD_ENCRYPTION_KEY.length !== 64) {
  current.FIELD_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
}
if (!current.APP_DB_PASSWORD) {
  current.APP_DB_PASSWORD = crypto.randomBytes(20).toString('base64url');
}

// Configure least-privileged app role in PostgreSQL
const psql = 'C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe';
const sqlStatements = `
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'swordnex_app') THEN
    CREATE ROLE swordnex_app WITH LOGIN PASSWORD '${current.APP_DB_PASSWORD}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  ELSE
    ALTER ROLE swordnex_app WITH PASSWORD '${current.APP_DB_PASSWORD}' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;
GRANT CONNECT ON DATABASE swordnex_eduos_v2 TO swordnex_app;
GRANT USAGE ON SCHEMA public TO swordnex_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO swordnex_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO swordnex_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO swordnex_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO swordnex_app;
`;

try {
  execFileSync(psql, ['-h', 'localhost', '-p', '5432', '-U', 'postgres', '-d', 'swordnex_eduos_v2', '-v', 'ON_ERROR_STOP=1'], {
    input: sqlStatements,
    env: { ...process.env, PGPASSWORD: process.env.PGADMIN_PASSWORD || 'postgres' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  console.log('[OK] Least-privileged PostgreSQL role swordnex_app provisioned and granted schema privileges.');
  current.DATABASE_URL = `postgresql://swordnex_app:${current.APP_DB_PASSWORD}@localhost:5432/swordnex_eduos_v2?schema=public`;
  current.DATABASE_MIGRATE_URL = `postgresql://postgres:${process.env.PGADMIN_PASSWORD || 'postgres'}@localhost:5432/swordnex_eduos_v2?schema=public`;
} catch (err) {
  console.error('[WARN] Could not provision swordnex_app role automatically:', err.message);
}

const outLines = [
  `NODE_ENV=${current.NODE_ENV || 'development'}`,
  `PORT=${current.PORT || '4000'}`,
  `DATABASE_URL="${current.DATABASE_URL}"`,
  `DATABASE_MIGRATE_URL="${current.DATABASE_MIGRATE_URL || current.DATABASE_URL}"`,
  `APP_DB_PASSWORD="${current.APP_DB_PASSWORD}"`,
  `JWT_ACCESS_SECRET="${current.JWT_ACCESS_SECRET}"`,
  `JWT_REFRESH_SECRET="${current.JWT_REFRESH_SECRET}"`,
  `JWT_ACCESS_EXPIRES_IN="${current.JWT_ACCESS_EXPIRES_IN || '15m'}"`,
  `JWT_REFRESH_EXPIRES_IN="${current.JWT_REFRESH_EXPIRES_IN || '7d'}"`,
  `FIELD_ENCRYPTION_KEY="${current.FIELD_ENCRYPTION_KEY}"`,
  `CORS_ORIGIN="${current.CORS_ORIGIN || 'http://localhost:5173'}"`,
  `SUPER_ADMIN_EMAIL="${current.SUPER_ADMIN_EMAIL || 'superadmin@swordnex.com'}"`,
  `SUPER_ADMIN_PASSWORD="${current.SUPER_ADMIN_PASSWORD}"`,
  `SUPER_ADMIN_FIRST_NAME=${current.SUPER_ADMIN_FIRST_NAME || 'SwordNex'}`,
  `SUPER_ADMIN_LAST_NAME=${current.SUPER_ADMIN_LAST_NAME || 'SuperAdmin'}`,
];

fs.writeFileSync(rootEnvPath, outLines.join('\n') + '\n', { mode: 0o600 });
fs.writeFileSync(apiEnvPath, outLines.join('\n') + '\n', { mode: 0o600 });

console.log(`[OK] Secrets rotated/updated cleanly (Super Admin password rotated: ${rotated}). Zero secrets printed.`);
